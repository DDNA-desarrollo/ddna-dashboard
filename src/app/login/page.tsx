'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { dashboardPath } from '@/lib/app-path';
import { AUTH_SESSION_EVENT } from '@/components/auth-provider';
import { getBrowserClient } from '@/lib/supabase';
import { sanitizeRedirectUrl } from '@/lib/redirect';
import { Shield, AlertCircle, Loader2 } from 'lucide-react';

// ─── Form (uses useSearchParams → must be wrapped in Suspense) ───────────────

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = sanitizeRedirectUrl(searchParams.get('redirect'));
  const oauthError =
    searchParams.get('error') === 'google'
      ? 'No se pudo completar el ingreso con Google. Intentá de nuevo.'
      : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const visibleError = error || oauthError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // The server route owns the sign-in: it rate-limits by IP and writes the
      // rotated Supabase session cookies into the response.
      const response = await fetch(dashboardPath('/api/auth/login'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'error' in payload
            ? (payload as { error: unknown }).error
            : null;
        setError(typeof message === 'string' ? message : 'Error de conexión. Intentá de nuevo.');
        setLoading(false);
        return;
      }

      // The browser Supabase client does not observe cookies written by the
      // server route, so tell AuthProvider to re-read the session explicitly.
      window.dispatchEvent(new Event(AUTH_SESSION_EVENT));
      router.refresh();
      setLoading(false);
      router.push(redirect);
    } catch {
      setError('Error de conexión. Intentá de nuevo.');
      setLoading(false);
    }
  };

  async function handleGoogle() {
    setError('');
    setOauthLoading(true);
    try {
      // The browser client stores the PKCE verifier in cookies; the server
      // callback exchanges the code and writes the resulting session cookies.
      const callbackUrl = new URL(
        `${window.location.origin}${dashboardPath('/auth/callback')}`
      );
      if (redirect !== '/') callbackUrl.searchParams.set('next', redirect);

      const { error: oauthError } = await getBrowserClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callbackUrl.toString() },
      });
      if (oauthError) {
        setError(oauthError.message);
        setOauthLoading(false);
      }
    } catch {
      setError('Error de conexión. Intentá de nuevo.');
      setOauthLoading(false);
    }
  }

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-5">
      {visibleError && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>{visibleError}</span>
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-accent text-gray-600 mb-1.5">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="admin@ddna.org"
          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-navy focus:border-transparent outline-none transition-all text-navy placeholder-gray-400"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-accent text-gray-600 mb-1.5">
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-navy focus:border-transparent outline-none transition-all text-navy placeholder-gray-400"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-3 bg-navy hover:bg-[#050506] text-white font-accent font-semibold rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Ingresando...
          </>
        ) : (
          'Iniciar sesión'
        )}
      </button>
    </form>

    <div className="flex items-center gap-3 my-6">
      <span className="h-px flex-1 bg-gray-200" />
      <span className="text-xs text-gray-400">o</span>
      <span className="h-px flex-1 bg-gray-200" />
    </div>

    <button
      type="button"
      onClick={handleGoogle}
      disabled={oauthLoading || loading}
      className="w-full py-3 border border-gray-300 bg-white text-navy font-accent font-semibold rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
    >
      {oauthLoading && <Loader2 className="w-5 h-5 animate-spin" />}
      Ingresar con Google
    </button>
    </>
  );
}

// ─── Skeleton (shown during Suspense fallback) ───────────────────────────────

function LoginSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-[72px] bg-gray-100 rounded-xl animate-pulse" />
      <div className="space-y-1.5">
        <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
        <div className="h-12 bg-gray-100 rounded-xl animate-pulse" />
      </div>
      <div className="space-y-1.5">
        <div className="h-4 w-20 bg-gray-100 rounded animate-pulse" />
        <div className="h-12 bg-gray-100 rounded-xl animate-pulse" />
      </div>
      <div className="h-12 bg-gray-100 rounded-xl animate-pulse" />
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F0EC] px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-lg border border-gray-200 p-8">
          {/* Brand header */}
          <div className="text-center mb-8">
            <div className="mx-auto w-14 h-14 bg-navy rounded-2xl flex items-center justify-center mb-4">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <h1 className="font-display text-2xl text-navy">DDNA Dashboard</h1>
            <p className="font-body text-sm text-gray-500 mt-1">
              Ingresá con tus credenciales para acceder
            </p>
          </div>

          <Suspense fallback={<LoginSkeleton />}>
            <LoginForm />
          </Suspense>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Defensoría de los Derechos de Niñas, Niños y Adolescentes
          <br />
          Provincia de Córdoba
        </p>
      </div>
    </div>
  );
}
