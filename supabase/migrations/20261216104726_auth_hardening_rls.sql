-- ============================================================
-- DDNA Dashboard — Auth hardening for document chunks and RAG RPCs
-- Created: 2026-12-16
--
-- Closes the two open surfaces documented in repositorio-documental.md L12:
--   * public read/write policies and table grants on doc_chunks;
--   * anonymous execution of the legacy three-argument search_doc_chunks.
--
-- REQUIRED STAGED ROLLOUT
-- -----------------------
-- Stage 1 — BEFORE APPLYING this migration:
--   Configure SUPABASE_SERVICE_ROLE_KEY in the dashboard server environment,
--   then deploy/restart the dashboard. The chat route uses service_role when
--   that variable is present, but otherwise falls back to the anonymous key.
--   Its FTS and ILIKE paths read doc_chunks directly, so applying Stage 2
--   without this configuration change would interrupt document retrieval.
--   Never expose the service-role value through NEXT_PUBLIC_* variables.
--
-- Stage 2 — Apply this migration only after Stage 1 is running. The current
--   four-argument RPC remains executable by service_role, which is the client
--   used by the application. No direct doc_chunks or RPC grant is given to
--   authenticated users: chunks have no per-user ownership boundary and all
--   document retrieval is intended to pass through the server route.
--
-- Stage 3 — Verify the live database with the queries at the end of this file.
--   This file is deliberately left in the repository without being applied.
-- ============================================================

ALTER TABLE public.doc_chunks ENABLE ROW LEVEL SECURITY;

-- Remove the policies present in the original RAG schema. Repeating these
-- statements is safe, but names alone are insufficient because the live
-- database previously contained a differently named duplicate policy.
DROP POLICY IF EXISTS "Lectura pública doc_chunks" ON public.doc_chunks;
DROP POLICY IF EXISTS "Escritura admin doc_chunks" ON public.doc_chunks;
DROP POLICY IF EXISTS "Actualización admin doc_chunks" ON public.doc_chunks;

-- Discover and remove every remaining policy exposed to PUBLIC, anon, or
-- authenticated instead of assuming the live policy names. Server-side
-- service_role access does not need an RLS policy because it bypasses RLS.
DO $$
DECLARE
  policy_record RECORD;
BEGIN
  FOR policy_record IN
    SELECT p.policyname
    FROM pg_policies AS p
    WHERE p.schemaname = 'public'
      AND p.tablename = 'doc_chunks'
      AND p.roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY %I ON public.doc_chunks', policy_record.policyname);
  END LOOP;
END $$;

-- RLS is necessary but not sufficient: PostgREST roles also need table
-- privileges. Keep only the CRUD privileges used by trusted server routes.
REVOKE ALL ON TABLE public.doc_chunks FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.doc_chunks TO service_role;

-- The legacy overload is absent from a fresh replay of the repository's older
-- migrations but exists in some live databases. Guard the revocation so both
-- paths are repeatable. The application always supplies category_filter and
-- therefore uses the four-argument overload below.
DO $$
BEGIN
  IF to_regprocedure('public.search_doc_chunks(vector,double precision,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT)
      FROM PUBLIC, anon, authenticated, service_role;
  END IF;
END $$;

-- Reassert least privilege for the supported overload without opening it to
-- signed-in browsers. This preserves the existing service-role chat path.
REVOKE ALL ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT, TEXT)
  TO service_role;

-- ============================================================
-- Post-application verification (run separately; not executed here)
-- ============================================================
-- 1. No API-facing policies should remain:
--
-- SELECT policyname, cmd, roles, qual, with_check
-- FROM pg_policies
-- WHERE schemaname = 'public'
--   AND tablename = 'doc_chunks'
--   AND roles && ARRAY['public', 'anon', 'authenticated']::name[];
-- Expected: zero rows.
--
-- 2. Anonymous and authenticated table privileges should be absent:
--
-- SELECT grantee, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE table_schema = 'public'
--   AND table_name = 'doc_chunks'
--   AND grantee IN ('anon', 'authenticated');
-- Expected: zero rows.
--
-- 3. Check both overloads by their exact signatures:
--
-- SELECT p.oid::regprocedure AS function_signature,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
--        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute
-- FROM pg_proc AS p
-- JOIN pg_namespace AS n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'public'
--   AND p.oid IN (
--     to_regprocedure('public.search_doc_chunks(vector,double precision,integer)'),
--     to_regprocedure('public.search_doc_chunks(vector,double precision,integer,text)')
--   );
-- Expected: anon/authenticated false for both; service_role false for the
-- legacy three-argument overload and true for the supported four-argument one.
--
-- 4. Exercise the chat after the server deploy/restart and confirm both vector
--    and text retrieval still return sources with service_role configured.
