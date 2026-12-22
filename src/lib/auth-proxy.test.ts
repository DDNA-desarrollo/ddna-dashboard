import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@supabase/ssr', () => ({ createServerClient: vi.fn() }));
vi.mock('@/lib/auth-settings', () => ({ getAuthSettings: vi.fn() }));

import { createServerClient } from '@supabase/ssr';
import { getAuthSettings } from '@/lib/auth-settings';

const getUser = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/observatorio');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://unit.invalid');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'unit-public-placeholder');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'unit-service-placeholder');
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const rows = url.includes('user_roles')
      ? [{ role_id: 1, roles: { name: 'admin' } }]
      : url.includes('user_permissions')
        ? []
        : [{ route: '/admin', can_view: true, can_edit: true }];
    return new Response(JSON.stringify(rows), { status: 200 });
  }));
  vi.mocked(getAuthSettings).mockResolvedValue({
    enabled: true,
    protected_routes: ['/admin'],
    degraded: false,
  });
  getUser.mockResolvedValue({ data: { user: null } });
  vi.mocked(createServerClient).mockReturnValue({ auth: { getUser } } as ReturnType<typeof createServerClient>);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function adminRequest() {
  return new NextRequest('http://localhost/observatorio/admin?tab=roles', {
    nextConfig: { basePath: '/observatorio' },
  });
}

function requestFor(path: string) {
  return new NextRequest(`http://localhost/observatorio${path}`, {
    nextConfig: { basePath: '/observatorio' },
  });
}

describe('auth proxy behind /observatorio', () => {
  it('blocks QA mutations before any API route or server action', async () => {
    vi.stubEnv('DDNA_QA_READ_ONLY', 'true');
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(new NextRequest('http://localhost/observatorio/api/repositorio/upload', {
      method: 'POST',
      nextConfig: { basePath: '/observatorio' },
    }));
    expect(response.status).toBe(405);
    expect(getAuthSettings).not.toHaveBeenCalled();
  });

  it('allows QA reads and leaves production mutations unchanged', async () => {
    const { authProxy } = await import('./auth-proxy');
    vi.stubEnv('DDNA_QA_READ_ONLY', 'true');
    expect((await authProxy(requestFor('/api/health'))).status).toBe(200);
    vi.stubEnv('DDNA_QA_READ_ONLY', 'false');
    expect((await authProxy(new NextRequest('http://localhost/observatorio/api/repositorio/upload', {
      method: 'POST',
      nextConfig: { basePath: '/observatorio' },
    }))).status).toBe(200);
  });
  it('redirects an unauthenticated protected request to the prefixed login', async () => {
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(adminRequest());
    const location = new URL(response.headers.get('location')!);
    expect(response.status).toBe(307);
    expect(location.origin).toBe('http://localhost');
    expect(location.pathname).toBe('/observatorio/login');
    expect(location.searchParams.get('redirect')).toBe('/admin?tab=roles');
  });

  it('preserves the current server settings and authenticated access', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'unit-user' } } });
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(adminRequest());
    expect(getAuthSettings).toHaveBeenCalledOnce();
    expect(getUser).toHaveBeenCalledOnce();
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('reads QA permissions with the anon key after authenticating the user', async () => {
    vi.stubEnv('DDNA_QA_READ_ONLY', 'true');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    getUser.mockResolvedValue({ data: { user: { id: 'unit-user' } } });
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(adminRequest());
    expect(response.status).toBe(200);
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[0][1]?.headers).toMatchObject({ apikey: 'unit-public-placeholder' });
  });

  it('lets the OAuth callback through to exchange its PKCE code', async () => {
    // Degraded settings protect every route: only the explicit bypass keeps
    // the callback reachable while the code is exchanged.
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: true,
      protected_routes: [],
      degraded: true,
    });
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(requestFor('/auth/callback?code=unit-code'));
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(getUser).not.toHaveBeenCalled();
  });

  it('preserves disabled-auth behavior without contacting the session client', async () => {
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: false,
      protected_routes: ['/admin'],
      degraded: false,
    });
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(adminRequest());
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it('redirects to the public login origin even when the request carries an internal host', async () => {
    vi.stubEnv('APP_ORIGIN', 'https://ddna.com.ar');
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(
      new NextRequest('https://0.0.0.0:3000/observatorio/admin', {
        nextConfig: { basePath: '/observatorio' },
      })
    );
    const location = new URL(response.headers.get('location')!);
    expect(location.origin).toBe('https://ddna.com.ar');
    expect(location.pathname).toBe('/observatorio/login');
  });

  it('preserves root deployments when no base path is configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '');
    vi.resetModules();
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(new NextRequest('http://localhost/admin'));
    expect(new URL(response.headers.get('location')!).pathname).toBe('/login');
  });

  it('treats degraded settings as protecting every route', async () => {
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: true,
      protected_routes: [],
      degraded: true,
    });
    const { authProxy } = await import('./auth-proxy');
    // /informes is NOT in protected_routes: only the degraded flag can protect it
    const response = await authProxy(requestFor('/informes'));
    const location = new URL(response.headers.get('location')!);
    expect(response.status).toBe(307);
    expect(location.pathname).toBe('/observatorio/login');
    expect(location.searchParams.get('redirect')).toBe('/informes');
  });

  it('keeps an authenticated user working while settings are degraded', async () => {
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: true,
      protected_routes: [],
      degraded: true,
    });
    getUser.mockResolvedValue({ data: { user: { id: 'unit-user' } } });
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(requestFor('/informes'));
    expect(getUser).toHaveBeenCalledOnce();
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('answers 503 while degraded when the session client cannot be built', async () => {
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: true,
      protected_routes: [],
      degraded: true,
    });
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(requestFor('/informes'));
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it('denies a governed route when the RBAC read fails', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'unit-user' } } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('PostgREST down')));
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(adminRequest());
    expect(response.status).toBe(403);
    expect(response.headers.get('location')).toBeNull();
  });

  it('keeps a route outside the permission matrix reachable when RBAC fails', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'unit-user' } } });
    vi.mocked(getAuthSettings).mockResolvedValue({
      enabled: true,
      protected_routes: ['/informes'],
      degraded: false,
    });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('PostgREST down')));
    const { authProxy } = await import('./auth-proxy');
    const response = await authProxy(requestFor('/informes'));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });
});
