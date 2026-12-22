// GET /auth/callback — PKCE callback for Google (and future OAuth providers).
//
// @supabase/ssr stores the PKCE verifier in cookies when signInWithOAuth starts;
// this route exchanges the code on the server and mirrors the rotated session
// cookies into the redirect response, so every later server guard sees them.

import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { dashboardPath } from '@/lib/app-path';
import { appOrigin } from '@/lib/app-origin';
import { sanitizeRedirectUrl } from '@/lib/redirect';

export const runtime = 'nodejs';

function loginErrorResponse(request: NextRequest): NextResponse {
  const url = new URL(dashboardPath('/login'), appOrigin(request));
  url.searchParams.set('error', 'google');
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const next = sanitizeRedirectUrl(searchParams.get('next'), '/');

  if (!code) return loginErrorResponse(request);

  const response = NextResponse.redirect(new URL(dashboardPath(next), appOrigin(request)));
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

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return loginErrorResponse(request);

  return response;
}
