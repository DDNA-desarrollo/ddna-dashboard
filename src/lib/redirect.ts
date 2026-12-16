export function sanitizeRedirectUrl(url: string | null, fallback: string = '/'): string {
  if (!url) return fallback;
  if (!url.startsWith('/') || url.startsWith('//')) return fallback;
  // Browsers normalize backslashes into slashes in URLs, so "/\\evil.example"
  // is an off-site redirect even though it starts with a single slash.
  // Reject literal and percent-encoded backslashes and control characters.
  if (/\\|%5c|[\u0000-\u001f]/i.test(url)) return fallback;
  return url;
}
