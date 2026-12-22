/** Public origins served by the same Dashboard image. Never trust an arbitrary Host. */
const PUBLIC_ORIGINS = new Set([
  'https://ddna.com.ar',
  'https://qa.ddna.com.ar',
]);

function configuredOrigin(): string | null {
  const value = process.env.APP_ORIGIN?.trim();
  if (!value) return null;
  const url = new URL(value);
  if (url.origin !== value.replace(/\/+$/, '') || !PUBLIC_ORIGINS.has(url.origin)) {
    throw new Error('APP_ORIGIN must be a configured Dashboard public origin');
  }
  return url.origin;
}

export function appOrigin(request: { headers: Headers; url?: string }): string {
  const configured = configuredOrigin();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_ORIGIN is required in production');
  }

  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const candidates = [forwarded, request.headers.get('host')?.trim()];
  if (request.url) candidates.push(new URL(request.url).host);

  for (const host of candidates) {
    if (host && PUBLIC_ORIGINS.has(`https://${host}`)) return `https://${host}`;
  }

  if (candidates.some(host => /^localhost(?::\d+)?$/.test(host ?? ''))) {
    return 'http://localhost';
  }
  throw new Error('No trusted Dashboard public origin');
}
