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
