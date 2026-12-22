import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// dashboardPath() freezes NEXT_PUBLIC_BASE_PATH at import time.
vi.hoisted(() => { process.env.NEXT_PUBLIC_BASE_PATH = '/observatorio'; });

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  exchangeCodeForSession: vi.fn(),
}));

vi.mock('@supabase/ssr', () => ({ createServerClient: mocks.createServerClient }));

import { GET } from './route';

function callbackRequest(query = '?code=unit-code') {
  return new NextRequest(`http://localhost/observatorio/auth/callback${query}`, {
    nextConfig: { basePath: '/observatorio' },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/observatorio');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://unit.invalid');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'unit-public-placeholder');
  mocks.exchangeCodeForSession.mockResolvedValue({ error: null });
  mocks.createServerClient.mockImplementation((_url: string, _key: string, options: {
    cookies: { setAll: (items: Array<{ name: string; value: string }>) => void };
  }) => ({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        options.cookies.setAll([{ name: 'sb-access-token', value: `session-${code}` }]);
        return mocks.exchangeCodeForSession(code);
      },
    },
  }));
});

describe('GET /auth/callback', () => {
  it('exchanges the PKCE code, writes session cookies and redirects under the base path', async () => {
    const response = await GET(callbackRequest());
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get('location')!).pathname).toBe('/observatorio/');
    expect(response.headers.getSetCookie().join(' ')).toContain('sb-access-token=session-unit-code');
    expect(mocks.exchangeCodeForSession).toHaveBeenCalledWith('unit-code');
  });

  it('honours a safe next path and rejects an off-site one', async () => {
    const safe = await GET(callbackRequest('?code=c&next=%2Fadmin%3Ftab%3Droles'));
    const safeUrl = new URL(safe.headers.get('location')!);
    expect(safeUrl.pathname).toBe('/observatorio/admin');
    expect(safeUrl.searchParams.get('tab')).toBe('roles');

    const unsafe = await GET(callbackRequest('?code=c&next=%2F%5Cevil.example'));
    expect(new URL(unsafe.headers.get('location')!).pathname).toBe('/observatorio/');
  });

  it('redirects to login with a generic error when the exchange fails', async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: { message: 'bad code' } });
    const response = await GET(callbackRequest());
    const location = new URL(response.headers.get('location')!);
    expect(location.pathname).toBe('/observatorio/login');
    expect(location.searchParams.get('error')).toBe('google');
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('builds the success redirect on the public origin even when the request carries an internal host', async () => {
    vi.stubEnv('APP_ORIGIN', 'https://ddna.com.ar');
    const internal = new NextRequest('https://0.0.0.0:3000/observatorio/auth/callback?code=unit-code&next=%2Fadmin', {
      nextConfig: { basePath: '/observatorio' },
    });
    const response = await GET(internal);
    const location = new URL(response.headers.get('location')!);
    expect(location.origin).toBe('https://ddna.com.ar');
    expect(location.pathname).toBe('/observatorio/admin');
  });

  it('returns to QA when the same image has the QA origin configured', async () => {
    vi.stubEnv('APP_ORIGIN', 'https://qa.ddna.com.ar');
    const internal = new NextRequest('https://0.0.0.0:3000/observatorio/auth/callback?code=unit-code', {
      nextConfig: { basePath: '/observatorio' },
    });
    const response = await GET(internal);
    expect(new URL(response.headers.get('location')!).origin).toBe('https://qa.ddna.com.ar');
  });

  it('redirects to login when no code is present', async () => {
    const response = await GET(callbackRequest('?error=access_denied'));
    expect(new URL(response.headers.get('location')!).pathname).toBe('/observatorio/login');
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
