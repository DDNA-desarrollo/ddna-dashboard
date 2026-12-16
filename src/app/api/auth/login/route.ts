// POST /api/auth/login — server-side password sign-in.
//
// The browser used to call Supabase Auth directly, which left no place to
// enforce a server-side brute-force limit. This handler owns the sign-in,
// rate-limits by client IP and mirrors the rotated @supabase/ssr session
// cookies into the response so every subsequent server guard sees them.

import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/agent/rate-limit';

export const runtime = 'nodejs';

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const MAX_ATTEMPTS_PER_WINDOW = 10;
const WINDOW_MS = 5 * 60_000;

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Email y contraseña son obligatorios.' },
      { status: 400 }
    );
  }

  // Forwarding headers are only trustworthy when the edge is known to replace
  // them. Without an explicit opt-in, key by normalized account email so a
  // spoofed X-Forwarded-For cannot multiply the attempt budget. GoTrue's own
  // protections still cover distributed attempts against many accounts.
  const trustProxyHeaders = process.env.AUTH_TRUST_PROXY_HEADERS === 'true';
  const account = parsed.data.email.toLowerCase();
  const rateKey = trustProxyHeaders
    ? `login:ip:${clientIp(request)}:account:${account}`
    : `login:account:${account}`;
  const rate = checkRateLimit(rateKey, MAX_ATTEMPTS_PER_WINDOW, WINDOW_MS);
  if (!rate.allowed) {
    const retryAfter = Math.ceil(rate.retryAfterMs / 1000);
    return NextResponse.json(
      { error: `Demasiados intentos. Intentá de nuevo en ${retryAfter} segundos.` },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    );
  }

  const response = NextResponse.json({ ok: true });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes('invalid login credentials')) {
      return NextResponse.json(
        { error: 'Credenciales inválidas. Verificá tu email y contraseña.' },
        { status: 401 }
      );
    }
    if (message.includes('email not confirmed')) {
      return NextResponse.json(
        { error: 'Email no confirmado. Revisá tu bandeja de entrada.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return response;
}
