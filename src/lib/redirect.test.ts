import { describe, expect, it } from 'vitest';
import { sanitizeRedirectUrl } from './redirect';

describe('sanitizeRedirectUrl', () => {
  it('keeps a local path with a query string', () => {
    expect(sanitizeRedirectUrl('/admin?tab=roles')).toBe('/admin?tab=roles');
  });

  it('rejects protocol-relative and absolute URLs', () => {
    expect(sanitizeRedirectUrl('//evil.example')).toBe('/');
    expect(sanitizeRedirectUrl('https://evil.example')).toBe('/');
    expect(sanitizeRedirectUrl(null)).toBe('/');
  });

  it('rejects backslashes that browsers normalize into slashes', () => {
    expect(sanitizeRedirectUrl('/\\evil.example')).toBe('/');
    expect(sanitizeRedirectUrl('/%5cevil.example')).toBe('/');
    expect(sanitizeRedirectUrl('/%5CEVIL.example')).toBe('/');
  });
});
