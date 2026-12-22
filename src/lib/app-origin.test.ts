import { afterEach, describe, expect, it, vi } from 'vitest';
import { appOrigin } from './app-origin';

afterEach(() => vi.unstubAllEnvs());

const request = (host: string) => ({ headers: new Headers({ host }) });

describe('appOrigin', () => {
  it.each([
    ['https://ddna.com.ar', 'https://ddna.com.ar'],
    ['https://qa.ddna.com.ar', 'https://qa.ddna.com.ar'],
  ])('uses configured origin %s for its callback', (origin, expected) => {
    vi.stubEnv('APP_ORIGIN', origin);
    expect(appOrigin(request('0.0.0.0:3000'))).toBe(expected);
  });

  it('rejects a forged origin and does not trust forwarded headers', () => {
    vi.stubEnv('APP_ORIGIN', 'https://evil.example');
    expect(() => appOrigin(request('ddna.com.ar'))).toThrow();
  });

  it('requires an explicit origin in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => appOrigin(request('0.0.0.0:3000'))).toThrow();
  });
});
