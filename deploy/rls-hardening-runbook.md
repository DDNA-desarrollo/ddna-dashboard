# RLS hardening runbook — staged application

Feature document: `odd/tasks/security-rls-hardening.md`.
Migration: `supabase/migrations/20261216104726_auth_hardening_rls.sql`.
**Status: staged, NOT applied.** The CI/CD pipeline does not run migrations
(`docs/deployment.md:112-114`). There is no MCP/SSH access from the coding
session; a human operator with VPS access executes these steps.

## 0. Mandatory prerequisite

`src/app/api/repositorio/chat/route.ts:53-58` prefers
`SUPABASE_SERVICE_ROLE_KEY` but falls back to the anon key. The migration
revokes anon/authenticated access to `doc_chunks` and to `search_doc_chunks`,
so applying it while the chat still uses anon breaks vector and text retrieval.

Check the running production container without printing the secret:

```bash
docker ps --format '{{.Names}}' | grep observatorio
docker exec <production-dashboard-container> sh -c 'test -n "$SUPABASE_SERVICE_ROLE_KEY" && echo SERVICE_ROLE_PRESENT || echo SERVICE_ROLE_MISSING'
```

If `SERVICE_ROLE_MISSING`, configure the key in the dashboard runtime and
redeploy/restart first. Never put it in `NEXT_PUBLIC_*` or in the repo.

## 1. Read-only live inspection and backup snapshot

```bash
cd /home/deploy/supabase/docker
SNAP=~/rls-before-$(date +%Y%m%d%H%M%S).txt
docker exec -i supabase-db psql -U postgres -d postgres <<'SQL' > "$SNAP"
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;

SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies WHERE schemaname = 'public'
  AND tablename IN ('doc_chunks','repositorio','repositorio_categorias',
    'roles','user_roles','role_permissions','user_permissions','settings',
    'formularios','respuestas_formulario','fuentes_datos','indicadores',
    'datos_indicadores','uploads')
ORDER BY tablename, policyname;

SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('doc_chunks','repositorio','repositorio_categorias',
    'roles','user_roles','role_permissions','user_permissions','settings')
ORDER BY c.relname;

SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC','anon','authenticated','service_role')
  AND table_name IN ('doc_chunks','repositorio','repositorio_categorias',
    'v_informe_contexto','vw_category_freshness')
ORDER BY table_name, grantee, privilege_type;

SELECT p.oid::regprocedure AS signature, p.prosecdef, p.proconfig,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('is_admin','search_doc_chunks','search_doc_chunks_text')
ORDER BY signature::text;

SELECT c.relname, c.relkind, c.reloptions, pg_get_viewdef(c.oid, true) AS definition
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('v_informe_contexto','vw_category_freshness');
SQL
echo "SNAPSHOT=$SNAP"
```

Also take a schema dump:

```bash
docker exec supabase-db pg_dump -U postgres -d postgres --schema-only -Fc -f /tmp/pre-rls-schema.dump
docker cp supabase-db:/tmp/pre-rls-schema.dump ~/pre-rls-schema.dump
```

Note: the live database previously had policy-name drift
(`repositorio_read USING(true)` survived a `DROP POLICY` by another name; see
`odd/tasks/repositorio-documental.md:141-166`). Do not assume that replaying
old migration files restores the exact live state — keep `$SNAP`.

## 2. Apply

From a checkout containing the migration:

```bash
docker exec -i supabase-db psql -U postgres -d postgres \
  < supabase/migrations/20261216104726_auth_hardening_rls.sql
```

The migration is idempotent: drops known policy names, discovers and drops any
remaining `doc_chunks` policy exposed to `PUBLIC`/`anon`/`authenticated`
through `pg_policies`, revokes anon/authenticated table privileges, revokes the
legacy 3-arg `search_doc_chunks`, and keeps the 4-arg overload for
`service_role` only.

## 3. Post-apply verification

Run the four verification queries at the end of the SQL file. Expected:

- zero `doc_chunks` policies for `PUBLIC`/`anon`/`authenticated`;
- zero anon/authenticated table grants on `doc_chunks`;
- `anon_execute=false` and `authenticated_execute=false` for both RPC
  overloads; `service_role_execute=false` for the 3-arg overload and `true`
  for the 4-arg overload;
- chat in production still returns sources with both vector and text
  retrieval.

If `v_informe_contexto` returns no documents after application, inspect its
definition and grants from `$SNAP` before touching anything else.

## 4. Rollback

Rollback is a manual restoration of the exact policies and grants recorded in
`$SNAP` (including any live policy names that differ from the repo). Do not
re-run old migrations as a rollback. After restoring, re-verify chat retrieval.

## 5. Acceptance

Only mark T4 done when: prerequisite confirmed, snapshot saved, migration
applied, post-apply SQL checks clean, and production chat retrieval verified.
