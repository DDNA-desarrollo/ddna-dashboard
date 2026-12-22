/**
 * Resolve the public origin for auth redirects.
 *
 * Next.js builds `request.url` from the incoming Host header. Behind some
 * proxy/container paths that header can be an internal bind address such as
 * `0.0.0.0:3000`, which produces an invalid browser redirect after OAuth.
 * Prefer an explicit public URL, then a sanitized forwarded/public host, and
 * finally the known production origin.
 */

const PUBLIC_FALLBACK_ORIGIN = 'https://ddna.com.ar';
const VALID_HOST = /^[a-z0-9.-]+(?::\d+)?$/i;
const LOCALHOST = /^localhost(?::|$)/i;
const INTERNAL_HOST = /^(0\.0\.0\.0|127\.0\.0\.1)(?::|$)/i;

export function appOrigin(request: { headers: Headers; url?: string }): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const requestUrlHost = request.url ? new URL(request.url).host : null;
  const host = forwardedHost || request.headers.get('host')?.trim() || requestUrlHost;
  const isDevelopment = process.env.NODE_ENV !== 'production';
  const isLocalDevHost = isDevelopment && !!host && LOCALHOST.test(host);

  if (
    host &&
    VALID_HOST.test(host) &&
    !INTERNAL_HOST.test(host) &&
    (isLocalDevHost || !LOCALHOST.test(host))
  ) {
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const scheme = isLocalDevHost && proto !== 'https' ? 'http' : 'https';
    return `${scheme}://${host}`;
  }

  return PUBLIC_FALLBACK_ORIGIN;
}
