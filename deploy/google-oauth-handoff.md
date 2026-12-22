# Google OAuth handoff — self-hosted Supabase + dashboard

Updated 2026-12-22 to the live QA/production CI/CD topology. The Google
provider config was applied on the VPS by the operator; no secrets are stored
in this repository.

## 1. Google Cloud Console

- Consent screen: External, test users added while testing, scopes
  `openid`, `userinfo.email`, `userinfo.profile`.
- Web OAuth client:
  - Authorized JavaScript origins: empty (PKCE server flow; not required).
  - Authorized redirect URIs: `https://supabase.ddna.com.ar/auth/v1/callback`.

## 2. Supabase self-hosted config (applied on the VPS)

Live values in `/home/deploy/supabase/docker/.env`:

```env
SUPABASE_PUBLIC_URL=https://supabase.ddna.com.ar
API_EXTERNAL_URL=https://supabase.ddna.com.ar/auth/v1
SITE_URL=https://ddna.com.ar/observatorio
ADDITIONAL_REDIRECT_URLS=https://ddna.com.ar/observatorio/auth/callback,https://qa.ddna.com.ar/observatorio/auth/callback
GOOGLE_ENABLED=true
GOOGLE_CLIENT_ID=<loaded from the Google JSON, not in git>
GOOGLE_SECRET=<loaded from the Google JSON, not in git>
```

`docker-compose.yml` service `auth.environment` has the four
`GOTRUE_EXTERNAL_GOOGLE_*` lines uncommented (lines 180-183), resolving the
callback to `${API_EXTERNAL_URL}/callback`. `GOTRUE_SITE_URL` and
`GOTRUE_URI_ALLOW_LIST` were already at lines 138-139. The auth container was
recreated with `docker compose up -d --force-recreate auth` (a plain restart
does not reload these variables).

Reference snippets: `google-oauth.env.example` and
`google-oauth-compose.snippet.yml`.

Verify without printing the secret:

```bash
cd /home/deploy/supabase/docker
KEY=$(python3 -c 'import re;s=open(".env").read();m=re.search(r"^(?:SUPABASE_ANON_KEY|ANON_KEY)=(.*)$",s,re.M);print(m.group(1).strip().strip(chr(34)).strip(chr(39)) if m else "")')
curl -sS -H "apikey: $KEY" https://supabase.ddna.com.ar/auth/v1/settings | grep -o '"google":[^,}]*'
```

Expected: `"google":true`.

## 3. Dashboard status

Production was deployed at `c0b5ec8fbd55f4e7ededdf62d00939090ed36def` on
2026-12-21 (`DEPLOY_TOPOLOGY.md:25-26`). That revision contains the password
login hardening, Google button, `/auth/callback` and Next.js 16.5.2, so no
separate manual deploy is needed for this feature.

QA lives at `https://qa.ddna.com.ar/observatorio/` in a separate container
(`ddna-dashboard-qa`). **There is no new database**: QA shares the same
production Supabase. QA only has the public anon key, sets
`DDNA_QA_READ_ONLY=true`, and Caddy blocks content mutations. The exact Auth
token endpoint is allowed for session renewal, while both app callback URLs
are allowed by GoTrue. Validate Google login in QA before promoting the same
image to production. The callback origin comes from `APP_ORIGIN` at runtime.

## 4. Roles

`lucaalaporta@gmail.com` already has `admin` in `public.user_roles`. Any other
Google-created user needs a role assignment (otherwise fail-closed RBAC returns
403 on governed screens), via `/admin/usuarios` or:

```sql
INSERT INTO public.user_roles (user_id, role_id)
SELECT u.id, r.id
FROM auth.users u CROSS JOIN public.roles r
WHERE u.email = 'usuario@gmail.com' AND r.name = 'visor'
ON CONFLICT (user_id) DO UPDATE SET role_id = EXCLUDED.role_id;
```

## 5. Current delivery flow (2026-12-22)

`main` is protected; changes enter via PR with review and the required
`Validate dashboard` check (lint, Vitest, tsc, build, Docker build, smoke).
Merge to `main` auto-deploys QA; production promotion is a manual GitHub
dispatch using the exact QA-validated SHA/image ID with prior DevOps notice
(`docs/deployment.md:64-67,94-103`). Do not push directly to `main`, use
`deploy.sh`, or touch Caddy/DNS/ports.

Production acceptance checks: `/observatorio/login` shows the Google button,
password sign-in lands inside the dashboard, Google sign-in with
`lucaalaporta@gmail.com` returns to `/observatorio/` with admin access, and
`/observatorio/api/health` stays healthy.

## 6. Common failures

| Symptom | Likely cause |
|---|---|
| `redirect_uri_mismatch` | Google URI differs from the resolved `${API_EXTERNAL_URL}/callback` |
| `provider is not enabled` | Compose lines still commented or `auth` not force-recreated |
| Redirect to WordPress root | `SITE_URL` is not `https://ddna.com.ar/observatorio` |
| `access_denied` | Google app still in Testing and the email is not a test user |
| 403 after login | Missing `user_roles` row for the Google user |

## 7. Separate pending SQL

`supabase/migrations/20261216104726_auth_hardening_rls.sql` is staged but not
applied; the CI/CD pipeline does not run migrations (`docs/deployment.md:112-114`).
Apply it manually only after `SUPABASE_SERVICE_ROLE_KEY` is configured on the
server and the dashboard with the service-role chat path is deployed.
