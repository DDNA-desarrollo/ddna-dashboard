import { afterEach, describe, expect, it, vi } from 'vitest';
import { appOrigin } from './app-origin';

function requestWith(headers: Record<string, string>) {
  return { headers: new Headers(headers) };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('appOrigin', () => {
  it('never uses an internal container host as the public origin', () => {
    expect(appOrigin(requestWith({ host: '0.0.0.0:3000' }))).toBe('https://ddna.com.ar');
    expect(appOrigin(requestWith({ host: '127.0.0.1:3000' }))).toBe('https://ddna.com.ar');
  });

  it('uses the public forwarded host when present', () => {
    expect(
      appOrigin(requestWith({
        host: '0.0.0.0:3000',
        'x-forwarded-host': 'ddna.com.ar',
        'x-forwarded-proto': 'http',
      }))
    ).toBe('https://ddna.com.ar');
  });

  it('allows a configured public app URL to win', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://qa.ddna.com.ar/');
    expect(appOrigin(requestWith({ host: '0.0.0.0:3000' }))).toBe('https://qa.ddna.com.ar');
  });
});
