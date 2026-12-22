# Feature: login-hardening-google-oauth

## Objective

Make dashboard login robust (session, cookies, middleware, API guards, RLS) and
add Google OAuth as a second sign-in method, without touching deploy/infra.

## Specs

- **S1**: "Me interesaria que empecemos a abordar el tema del login para que sea lo mas robusto posible. Ademas de seguridad. Integrar quizas otras formas de login estaria bueno tambien"
- **S2**: "Integrar quizas otras formas de login estaria bueno tambien" — user answer: **Google OAuth**.
- **S3**: "¿Qué abarca el trabajo de seguridad?" — user answer: **Ambas: código de auth + RLS/policies**.
- **S4**: "¿Cómo manejamos las migraciones SQL que hagan falta?" — user answer: **Dejar en repo y aplicar después**. No SQL is applied to Supabase in this feature.
- **S5**: "¿Aplico también una asignación de modelos a los perfiles de agentes?" — user answer: **No cambiar perfiles todavía**.
- **S6**: Verified live 2026-12-16: `https://ddna.com.ar/observatorio/login` returns HTTP 200. The historical domain/HTTPS blocker for Google is resolved; enabling Google in Supabase + Google Cloud OAuth client are external configuration, not repo work.

## Constraints

- Deploy always requires notifying DevOps first (`DEPLOY_TOPOLOGY.md`); no deploy, push or merge in this feature.
- basePath `/observatorio` is baked at build time; raw hrefs must use `dashboardPath()`.
- Auth surface: `login/page.tsx`, `auth-provider.tsx`, `login-gate.tsx`, `auth-proxy.ts`, `auth-guard.ts`, `api/auth/*`, roles admin/agente/visor (`odd/tasks/acceso-roles.md`).

## Tasks

- **T1** (S1, S3): Audit current auth findings: session-cookie thrash (`odd/tasks/login-loop-fix.md`), RLS recursion fix, API guards, missing login rate limit; deliver risk matrix with path:line.
- **T2** (S1, S3): Harden session/cookies and server-side guards; consistent Supabase client, getUser, refresh, sign-out, config errors. Tests for login, logout, expired session, protected routes, basePath regression.
- **T3** (S2, S6): Google OAuth end-to-end: button on `/login`, signInWithOAuth with dashboardPath redirect, callback exchangeCodeForSession, errors, linked accounts; env vars documented, no secrets in code.
- **T4** (S3, S4): RLS/policies audit including `odd/tasks/repositorio-documental.md:168-176`; write migration(s) in `supabase/migrations/` WITHOUT applying.
- **T5** (S1-S4): Gates: lint, test:run, build, tsc; report external config (Google Cloud + Supabase provider) and deploy pending (DevOps notice).

## Log

- **L1** (2026-12-16): Original request (verbatim): "de lo pendiente hay varias cosas que estan listas. Me interesaria que empecemos a abordar el tema del login para que sea lo mas robusto posible. Ademas de seguridad. Integrar quizas otras formas de login estaria bueno tambien" / "Cuales son los modelos mas baratos y mejores para armar los perfiles de agentes aca en gentle-shell. Necesito que hagamos estas tareas".
- **L2** (2026-12-16): User answers: Google OAuth; security = code + RLS; migrations = leave in repo and apply later; profiles = do not change.
- **L3** (2026-12-16): Live check: `https://ddna.com.ar/observatorio/` and `/login` HTTP 200; 308 redirect from root. Old memory about missing domain/HTTPS is superseded.
- **L4** (2026-12-16, T1 audit, read-only): open risks with evidence:
  1. Cookie-thrash root cause from `odd/tasks/login-loop-fix.md` is ALREADY fixed: `src/lib/auth-guard.ts:28-41` persists rotated cookies; `src/lib/auth-proxy.ts:197-210` mirrors them into the response.
  2. `src/lib/auth-settings.ts:15-33` fails closed (degraded ⇒ every route protected); `src/lib/auth-proxy.ts:166-186` answers 503 when auth config is missing. Good baseline.
  3. RBAC read failure degrades to session-only: `src/lib/auth-proxy.ts:64-102` returns null and `:227-231` then skips the permission check; a governed screen is held only by the client `LoginGate`. Security gap to close in T2 (fail closed for governed routes).
  4. `/login` has NO rate limit (`src/app/login/page.tsx:21-58`) although `src/lib/agent/rate-limit.ts` exists and guards other endpoints. Brute-force surface; T2.
  5. `src/lib/redirect.ts:1-5` accepts any single-slash path (`/\evil.com` included): tighten redirect validation in T2/T3.
  6. `authProxy` bypass list covers `/login`, `/api/`, `/_next` (`src/lib/auth-proxy.ts:142-148`) but NOT an OAuth callback path: T3 must add `/auth/callback` there and to `LoginGate` public routes (`src/components/login-gate.tsx:33`).
  7. `doc_chunks` public read/write and legacy 3-arg `search_doc_chunks` executable by anon (`odd/tasks/repositorio-documental.md:161-166`, L7/L12): T4 migration, not applied.
  8. Login/session state reads use browser `getSession()` at hydration (`src/components/auth-provider.tsx:48-59`) while server guards use `getUser()`; acceptable split, but OAuth callback must establish cookies through the SSR client before any guard reads them.
- **L5** (2026-12-16, T1-T2 committed): `46e4306` — server-side password login with per-IP rate limit (10/5 min) and cookie propagation, fail-closed RBAC reads on governed routes, hardened redirect sanitizer, AuthProvider session-refresh event. Focused tests 19/19, tsc 0, eslint 0 on touched files.
- **L6** (2026-12-16, T3 implemented): Google OAuth PKCE flow: `src/app/login/page.tsx` starts `signInWithOAuth` with `redirectTo = origin + dashboardPath('/auth/callback')`; `src/app/auth/callback/route.ts` exchanges the code and writes rotated cookies; `/auth/callback` bypasses `authProxy` and `LoginGate` even when settings are degraded; failed exchange returns to `/login?error=google` with a user-visible message. `next` is passed through the hardened sanitizer.
  - **External setup still required (NOT in repo)**: create a Google Cloud OAuth 2.0 client, enable the Google provider in the self-hosted Supabase, add `https://ddna.com.ar/observatorio/auth/callback` to Supabase's redirect allowlist and the matching Supabase callback URL to the Google client's authorized URIs. No secret values belong in the repo.
- **L7** (2026-12-16, T4): RLS audit produced `supabase/migrations/20261216104726_auth_hardening_rls.sql` + `src/lib/auth-hardening-rls.test.ts`: closes `doc_chunks` anon/authenticated read/write, revokes the legacy 3-arg `search_doc_chunks`, keeps the 4-arg RPC for `service_role` only, and documents a STAGED rollout (configure `SUPABASE_SERVICE_ROLE_KEY` + redeploy BEFORE applying the SQL). Verified that only `src/app/api/repositorio/chat/route.ts` reads `doc_chunks` directly with an anon fallback; `informe-ejecutivo`/`presentacion` query the `v_informe_contexto` view and are unaffected. Migration NOT applied, per S4. Static test 6/6, tsc 0, eslint 0.
- **L8** (2026-12-16): Slice boundary — work units `46e4306` (T1-T2, 365 insertions) and `63c00d8` (T3, 256 insertions) exceeded the ~400-line review slice across 2 commits; T4 is its own slice. Delivery/publishing (push, PR, deploy) remains a separate user decision; every deploy requires notifying DevOps.
- **L9** (2026-12-16, independent verifier findings): two real defects fixed. (a) `src/app/api/auth/login/route.ts` keyed the limit on an untrusted `X-Forwarded-For`; now the default key is `login:account:<normalized email>` and the IP is included ONLY when `AUTH_TRUST_PROXY_HEADERS=true` is explicitly set (i.e. the edge replaces forwarding headers). Spoofed headers can no longer multiply a targeted account's budget. (b) `src/app/login/page.tsx` dropped the requested destination on Google sign-in; the callback URL now carries `?next=<sanitized redirect>` and the callback already honors it. Existing `src/app/api/auth/access-control.test.ts` was updated from the old fail-open expectation to 403 on RBAC read failure. Focused tests 34/34, tsc 0, eslint 0.
- **L10** (2026-12-16): External Google Console setup was clarified for the user: Google's authorized redirect URI is the SUPABASE callback `https://supabase.ddna.com.ar/auth/v1/callback` (live 303); our app callback `https://ddna.com.ar/observatorio/auth/callback` belongs in Supabase's redirect allowlist, not in Google Console. JavaScript origins can stay empty for the PKCE server flow.
- **L11** (2026-12-16, final gates): `npm run lint` exit 0 (0 errors, 62 pre-existing warnings); `npm run test:run` exit 0 — 73 files / 637 tests passed; `npx tsc --noEmit` exit 0; `npm run build` compiled and completed on retry after Next.js printed a one-time security-upgrade nudge (`next upgrade --agent=security --internal-nudge-id=b1f3b6ef-fbf6-4d2d-a78f-ca2f8cf211b1`). An earlier full run had one chat-route timeout and one old fail-open RBAC assertion; both were resolved (the timeout was a flake — the same test passes alone and in the final suite).
- **L12** (2026-12-16, review evidence): RDD is on; native review could not run (`package-local-binary-missing`, assess unassessable). An independent `gentle-ai-verify` pass found two real defects (spoofable IP rate-limit key, dropped OAuth `next`); both were fixed with RED tests and committed in `9404670`. No push, PR, migration application, or deploy was performed — each remains a separate user/DevOps decision.
- **L13** (2026-12-16, deploy handoff): prepared `deploy/google-oauth-handoff.md`, `deploy/google-oauth.env.example` and `deploy/google-oauth-compose.snippet.yml` with the exact VPS values from the user's grep. Live `API_EXTERNAL_URL=http://localhost:8000/auth/v1` must become `https://supabase.ddna.com.ar/auth/v1`; `SITE_URL=https://monitoreo.ddna.com.ar` (domain does not resolve publicly) must become `https://ddna.com.ar/observatorio`; add the exact app callback to `ADDITIONAL_REDIRECT_URLS`. Compose already has `GOTRUE_SITE_URL`/`GOTRUE_URI_ALLOW_LIST`; only the four Google lines need uncommenting. No secrets were written to the repo.
- **L14** (2026-12-22, topology update): local/main fast-forwarded to DevOps `5db1657`. Production was deployed at `c0b5ec8` on 21/12 (`DEPLOY_TOPOLOGY.md:25-26`), so this feature's code is already live; Google provider config was applied on the VPS and `lucaalaporta@gmail.com` has role `admin`. QA `https://qa.ddna.com.ar/observatorio/` shares the same production Supabase, is read-only and blocks Auth POST (`docs/deployment.md:35-47`), so Google login is validated in production. `main` is now protected: future changes go via PR + `Validate dashboard`; `deploy/google-oauth-handoff.md` and `docs/ai-memory.md` were updated accordingly. RLS migration remains staged and unapplied.
