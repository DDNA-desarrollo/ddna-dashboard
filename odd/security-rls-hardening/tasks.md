# Feature: security-rls-hardening

## Objective

Close the remaining RLS exposure on `doc_chunks` and the legacy 3-argument
`search_doc_chunks` RPC safely, after proving the chat server path uses
`service_role`, and pin that prerequisite with tests.

## Specs

- **S1**: "Quiero que sigamos mejorando la app" — user selected "Seguridad y RLS".
- **S2**: "Dale, pero hay una base de datos nueva ?" — answered: no new database; QA and production share the same self-hosted production Supabase (`DEPLOY_TOPOLOGY.md:20`, `docs/deployment.md:5-8`). QA is read-only and blocks Auth POST (`docs/deployment.md:35-47`).
- **S3**: Staged migration `supabase/migrations/20261216104726_auth_hardening_rls.sql` is in the repo and NOT applied. It closes `doc_chunks` anon/authenticated read/write and revokes the legacy 3-arg RPC, keeping the 4-arg RPC for `service_role`.
- **S4**: Prerequisite: `SUPABASE_SERVICE_ROLE_KEY` must be configured in the production dashboard runtime and deployed BEFORE applying the SQL, because `src/app/api/repositorio/chat/route.ts:53-58` falls back to the anon key when that variable is missing.
- **S5**: `main` is protected (2026-12-22): changes enter via PR with review and `Validate dashboard` green; QA auto-deploys on main merge; production promotion is manual with prior DevOps notice. The pipeline does not run migrations (`docs/deployment.md:112-114`).
- **S6**: Live DB state is unknown to this session (no MCP `execute_sql`, no SSH key). Any live application requires read-only inspection and explicit user authorization.

## Tasks

- **T1** (S2-S4, S6): Run read-only live checks (`schema_migrations`, `pg_policies`, `relrowsecurity`, `role_table_grants`, `pg_proc` privileges, `v_informe_contexto` definition) and confirm `SUPABASE_SERVICE_ROLE_KEY` is present in the production dashboard container.
- **T2** (S4): Add RED tests pinning the chat service-role selection and the staged migration prerequisites, so a future fallback to anon cannot silently pass CI.
- **T3** (S2-S5): Prepare an exact staged application + rollback + post-apply verification runbook for DevOps (backup, apply, `pg_policies`/grants checks, vector and text chat retrieval). No live apply in this task.
- **T4** (S3-S4): With explicit user authorization and T1/T2 green, apply the migration on production Supabase and verify chat retrieval and policies.
- **T5** (S5): Gates (lint, test:run, tsc, build) and PR for the code/docs changes.

## Dependencies

- T1 and T2 are independent. T4 waits for T1, T2, T3 and explicit user authorization. T5 waits for T2/T3.

## Log

- **L1** (2026-12-22): Original request (verbatim): "Quiero que sigamos mejorando la app". User selected "Seguridad y RLS".
- **L2** (2026-12-22): Prior user question (verbatim): "Dale, pero hay una base de datos nueva ?" — answered no new DB; QA and production share the production Supabase.
- **L3** (2026-12-22, read-only audit): `20261216104726_auth_hardening_rls.sql` is staged and unapplied. `src/app/api/repositorio/chat/route.ts:53-58` prefers `SUPABASE_SERVICE_ROLE_KEY` but falls back to anon; no repo evidence certifies that variable in the running production container. Legacy `auth.jwt() ->> 'role' = 'admin'` policies in `20260414000000_initial_schema.sql:96-114` remain masked by service-role writes. `v_informe_contexto` definition/grants are not in the repo. Live policy-name drift is documented (`odd/tasks/repositorio-documental.md:141-166`).
- **L4** (2026-12-22, T2-T3): pinned chat service-role selection with two tests in `src/app/api/repositorio/chat/route.test.ts` (service key preferred when configured; anon fallback documented only when absent). This is regression pinning, not a behavior fix — the code already implemented the correct precedence, so no RED was applicable. Added `deploy/rls-hardening-runbook.md` with the readonly live inspection SQL, snapshot/backup, staged apply, post-apply verification and manual rollback. Focused tests 15/15, tsc 0, eslint 0.
- **L5** (2026-12-22, T1 live verification, read-only): operator confirmed `SERVICE_ROLE_PRESENT` on `ddna-observatorio-candidate` and ran the live checks. `public.doc_chunks`: 0 policies exposed to PUBLIC/anon/authenticated, only `service_role` table grants, `relrowsecurity=t`. `search_doc_chunks(vector,double precision,integer,text)`: anon=false, authenticated=false, service_role=true; legacy 3-arg overload: all false. This matches the exact post-apply expectations of `20261216104726_auth_hardening_rls.sql`, so no SQL application is needed. Discrepancy: `supabase_migrations.schema_migrations` has 0 rows matching `20261216%` — the hardening appears to have been applied directly without recording the migration version; decide separately whether to register it. Remaining acceptance: smoke-test production chat vector and text retrieval.
- **L6** (2026-12-22, T5 gates): final gates on `feature/security-rls-hardening`: `npm run lint` 0 errors / 62 warnings, `npm run test:run` 73 files / 641 tests passed, `npx tsc --noEmit` 0, `npm run build` 0. An intermediate lint failure (35k errors) came from the merged `.worktrees/security-upgrade` nested inside the checkout; that worktree was removed without changing `eslint.config.mjs`. Push/PR remains a separate user decision because `main` is protected.
