// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// This is a static structural check: no local Postgres instance is available,
// so the migration is intentionally not executed by this test.
const migrationsDirectory = resolve(process.cwd(), 'supabase/migrations');
const migrationFiles = readdirSync(migrationsDirectory).filter(file =>
  /^\d+_auth_hardening_rls\.sql$/.test(file)
);
const migrationPath =
  migrationFiles.length === 1 ? join(migrationsDirectory, migrationFiles[0]) : null;

function readMigration(): string {
  if (!migrationPath) {
    throw new Error('Expected exactly one auth_hardening_rls migration file.');
  }
  return readFileSync(migrationPath, 'utf8');
}

function compact(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function readExecutableSql(): string {
  return compact(readMigration().replace(/--.*$/gm, ''));
}

describe('auth hardening RLS migration', () => {
  it('adds exactly one consistently named migration', () => {
    expect(migrationFiles).toHaveLength(1);
  });

  it('drops known public policies and discovers remaining API-facing policies', () => {
    const sql = compact(readMigration());

    expect(sql).toContain(
      'DROP POLICY IF EXISTS "Lectura pública doc_chunks" ON public.doc_chunks;'
    );
    expect(sql).toContain(
      'DROP POLICY IF EXISTS "Escritura admin doc_chunks" ON public.doc_chunks;'
    );
    expect(sql).toContain(
      'DROP POLICY IF EXISTS "Actualización admin doc_chunks" ON public.doc_chunks;'
    );
    expect(sql).toContain('FROM pg_policies');
    expect(sql).toContain("ARRAY['public', 'anon', 'authenticated']::name[]");
  });

  it('restricts doc_chunks table access to the server service role', () => {
    const sql = readExecutableSql();

    expect(sql).toContain(
      'REVOKE ALL ON TABLE public.doc_chunks FROM PUBLIC, anon, authenticated;'
    );
    expect(sql).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.doc_chunks TO service_role;'
    );
  });

  it('closes the legacy three-argument RPC without breaking the four-argument server RPC', () => {
    const sql = readExecutableSql();

    expect(sql).toContain(
      "to_regprocedure('public.search_doc_chunks(vector,double precision,integer)')"
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT) FROM PUBLIC, anon, authenticated, service_role;'
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT, TEXT) FROM PUBLIC, anon, authenticated;'
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.search_doc_chunks(vector, FLOAT, INT, TEXT) TO service_role;'
    );
  });

  it('documents the required server configuration before application', () => {
    const sql = readMigration();

    expect(sql).toContain('BEFORE APPLYING');
    expect(sql).toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(sql).toMatch(/deploy\/restart|restart\/deploy/i);
  });

  it('uses repeatable hardening statements without adding permissive access', () => {
    const sql = readExecutableSql();

    expect(sql).toContain('ALTER TABLE public.doc_chunks ENABLE ROW LEVEL SECURITY;');
    expect(sql).not.toMatch(/CREATE\s+POLICY/i);
    expect(sql).not.toMatch(/GRANT\s+[^;]*\b(?:anon|authenticated)\b/i);
    expect(sql).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(sql).not.toMatch(/auth\.role\s*\(/i);
    expect(sql).not.toMatch(/user_metadata/i);
  });
});
