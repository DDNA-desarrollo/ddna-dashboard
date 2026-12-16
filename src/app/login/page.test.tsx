import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// dashboardPath() freezes NEXT_PUBLIC_BASE_PATH at import time.
vi.hoisted(() => { process.env.NEXT_PUBLIC_BASE_PATH = '/observatorio'; });

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  signInWithOAuth: vi.fn(),
  searchParams: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
  useSearchParams: () => mocks.searchParams,
}));
vi.mock('@/lib/supabase', () => ({
  getBrowserClient: () => ({ auth: { signInWithOAuth: mocks.signInWithOAuth } }),
}));
vi.mock('@/components/auth-provider', () => ({ AUTH_SESSION_EVENT: 'ddna:auth-session-changed' }));

import LoginPage from './page';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.searchParams = new URLSearchParams();
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/observatorio');
  mocks.signInWithOAuth.mockResolvedValue({ error: null });
});

describe('login page', () => {
  it('starts Google OAuth with a callback inside the dashboard base path', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /google/i }));
    expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: expect.stringMatching(/\/observatorio\/auth\/callback$/),
      },
    });
  });

  it('carries the sanitized destination through Google OAuth', () => {
    mocks.searchParams = new URLSearchParams({ redirect: '/admin?tab=roles' });
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /google/i }));

    const redirectTo = mocks.signInWithOAuth.mock.calls[0][0].options.redirectTo as string;
    const callback = new URL(redirectTo);
    expect(callback.pathname).toBe('/observatorio/auth/callback');
    expect(callback.searchParams.get('next')).toBe('/admin?tab=roles');
  });

  it('shows a message when the OAuth callback reports a failure', () => {
    mocks.searchParams = new URLSearchParams('error=google');
    render(<LoginPage />);
    expect(screen.getByText(/no se pudo completar el ingreso con google/i)).toBeTruthy();
  });

  it('shows an error when the OAuth flow cannot start', async () => {
    mocks.signInWithOAuth.mockResolvedValue({ error: { message: 'provider disabled' } });
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: /google/i }));
    expect(await screen.findByText(/provider disabled/i)).toBeTruthy();
  });
});
