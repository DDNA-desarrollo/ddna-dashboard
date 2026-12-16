import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  createServerClient: vi.fn(),
  checkRateLimit: vi.fn(),
  signInWithPassword: vi.fn(),
}));

vi.mock('@supabase/ssr', () => ({ createServerClient: mocks.createServerClient }));
vi.mock('@/lib/agent/rate-limit', () => ({ checkRateLimit: mocks.checkRateLimit }));

import { POST } from './route';

function request(body: unknown, ip = '203.0.113.10') {
  return new NextRequest('http://localhost/observatorio/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/observatorio');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://unit.invalid');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'unit-public-placeholder');
  mocks.checkRateLimit.mockReturnValue({ allowed: true });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
  mocks.createServerClient.mockImplementation((_url: string, _key: string, options: {
    cookies: { setAll: (items: Array<{ name: string; value: string }>) => void };
  }) => ({
    auth: {
      signInWithPassword: async (credentials: unknown) => {
        // Simulate @supabase/ssr rotating the session cookies on sign-in.
        options.cookies.setAll([
          { name: 'sb-access-token', value: 'unit-access-token' },
        ]);
        return mocks.signInWithPassword(credentials);
      },
    },
  }));
});

describe('POST /api/auth/login', () => {
  it('signs in and propagates rotated session cookies', async () => {
    const response = await POST(request({ email: 'analista@ddna.gob.ar', password: 's3cret' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.getSetCookie().join(' ')).toContain('sb-access-token=unit-access-token');
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'analista@ddna.gob.ar',
      password: 's3cret',
    });
  });

  it('rejects a rate-limited IP before contacting Supabase', async () => {
    mocks.checkRateLimit.mockReturnValue({ allowed: false, retryAfterMs: 30_000 });
    const response = await POST(request({ email: 'a@b.co', password: 'x' }, '198.51.100.77'));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('30');
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it('maps invalid credentials to the Spanish user-facing message', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    const response = await POST(request({ email: 'a@b.co', password: 'wrong' }));
    expect(response.status).toBe(401);
    expect((await response.json()).error).toContain('Credenciales inválidas');
  });

  it('validates the payload before calling Supabase', async () => {
    const response = await POST(request({ email: 'not-an-email' }));
    expect(response.status).toBe(400);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});
