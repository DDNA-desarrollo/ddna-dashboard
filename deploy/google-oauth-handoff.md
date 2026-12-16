# Google OAuth handoff — self-hosted Supabase + dashboard

Prepared for the DevOps deploy request. Nothing here was applied to the VPS.
The dashboard branch is **not pushed or deployed**; every deploy still requires
prior notice to DevOps under `DEPLOY_TOPOLOGY.md`.

## 1. Google Cloud Console (already done by the user)

- Consent screen: External, test users added while testing, scopes
  `openid`, `userinfo.email`, `userinfo.profile`.
- Web OAuth client:
  - Authorized JavaScript origins: empty (PKCE flow; not required).
  - Authorized redirect URIs: `https://supabase.ddna.com.ar/auth/v1/callback`.

## 2. Current live config (read-only grep from the VPS)

```text
SUPABASE_PUBLIC_URL=https://supabase.ddna.com.ar
API_EXTERNAL_URL=http://localhost:8000/auth/v1
SITE_URL=https://monitoreo.ddna.com.ar
ADDITIONAL_REDIRECT_URLS=
```

`monitoreo.ddna.com.ar` does not resolve publicly; the live dashboard is
`https://ddna.com.ar/observatorio/` (verified HTTP 200). `API_EXTERNAL_URL`
must be the public HTTPS auth URL, otherwise GoTrue generates a localhost
callback that Google rejects.

## 3. Files to hand off

- `google-oauth.env.example` — exact `.env` values. Keep `SUPABASE_PUBLIC_URL`;
  replace `API_EXTERNAL_URL`, `SITE_URL` and `ADDITIONAL_REDIRECT_URLS`; add the
  four `GOOGLE_*` lines.
- `google-oauth-compose.snippet.yml` — the four already-present commented lines
  in `services.auth.environment` (lines 180-183) to uncomment. Do **not** add
  duplicate `GOTRUE_SITE_URL` / `GOTRUE_URI_ALLOW_LIST` lines: they already
  exist at lines 138-139.

Never commit the client secret or paste it into the chat. Extract the two
values from the Google JSON on the machine that holds it; for example:

```bash
node -e "const fs=require('fs');const j=JSON.parse(fs.readFileSync('/c/Users/Usuario/Downloads/client_secret_272664041700-btjsre8pem5plepf0e67aam0rqkvvnbi.apps.googleusercontent.com.json','utf8'));const c=j.web||j.installed;fs.writeFileSync('google-oauth-values.env','GOOGLE_CLIENT_ID='+c.client_id+'\nGOOGLE_SECRET='+c.client_secret+'\n',{mode:0o600})"
```

Copy that generated file to the VPS over SSH/SCP, keep it out of git, and feed
the values into the stack `.env`. Delete the temporary file afterwards.

## 4. Apply on the VPS (DevOps)

```bash
cd /home/deploy/supabase/docker
cp .env .env.bak
cp docker-compose.yml docker-compose.yml.bak
# edit .env and uncomment the 4 lines in docker-compose.yml per section 3

grep -nE 'GOTRUE_SITE_URL|GOTRUE_URI_ALLOW_LIST|GOTRUE_EXTERNAL_GOOGLE' docker-compose.yml
grep -E '^(API_EXTERNAL_URL|SITE_URL|ADDITIONAL_REDIRECT_URLS|GOOGLE_ENABLED)=' .env

docker compose up -d --force-recreate auth
docker compose ps auth
curl -H "apikey: <anon-key-from-env>" https://supabase.ddna.com.ar/auth/v1/settings
```

Expected: `"external": { ..., "google": true }`. A plain restart is not enough:
GoTrue reads these variables only on container creation.

## 5. Dashboard deploy and first login

- The Google button and `/auth/callback` are in `feature/login-hardening-google-oauth`
  (commits `46e4306`, `63c00d8`, `ea927fa`, `9404670`, `942daf0`), not in the
  image currently running. Notify DevOps, then deploy that revision with
  `NEXT_PUBLIC_BASE_PATH=/observatorio`.
- A Google-created user has no row in `public.user_roles`; with fail-closed RBAC
  it gets 403 on governed screens. Assign `admin`, `agente` or `visor` from
  `/admin/usuarios`, or:

```sql
INSERT INTO public.user_roles (user_id, role_id)
SELECT u.id, r.id
FROM auth.users u CROSS JOIN public.roles r
WHERE u.email = 'usuario@gmail.com' AND r.name = 'visor'
ON CONFLICT (user_id) DO UPDATE SET role_id = EXCLUDED.role_id;
```

## 6. Common failures

| Symptom | Likely cause |
|---|---|
| `redirect_uri_mismatch` | Google URI differs from the resolved `${API_EXTERNAL_URL}/callback` |
| `provider is not enabled` | Compose lines still commented or `auth` not force-recreated |
| Redirect to WordPress root | `SITE_URL` is not `https://ddna.com.ar/observatorio` |
| `access_denied` | Google app still in Testing and the email is not a test user |
| 403 after login | Missing `user_roles` row for the Google user |

## 8. Single work order for DevOps

The dashboard deploy alone is not enough: GoTrue must know about Google first.
Send both steps as one request, in this order:

1. **Supabase auth config** (sections 2-4): change `API_EXTERNAL_URL`,
   `SITE_URL` and `ADDITIONAL_REDIRECT_URLS`, load the two Google values from
   the JSON into `.env`, uncomment the four `GOTRUE_EXTERNAL_GOOGLE_*` lines,
   force-recreate `auth`, and confirm `"google": true` in
   `/auth/v1/settings`.
2. **Dashboard deploy** from the current `main` tip with
   `NEXT_PUBLIC_BASE_PATH=/observatorio`, using the DevOps-owned
   `build-dashboard.py` flow. Do not use `deploy.sh`, do not start
   `ddna-dashboard-app-1`, do not touch ports/DNS/443/Caddy.

Post-deploy acceptance checks:

- `https://ddna.com.ar/observatorio/login` shows the Google button.
- Password sign-in works and lands inside the dashboard, not WordPress.
- A Google test user signs in, returns to `/observatorio/` and has a
  `user_roles` row (otherwise it gets 403).
- `GET /observatorio/api/health` stays healthy.

## 7. Separate pending SQL

`supabase/migrations/20261216104726_auth_hardening_rls.sql` is staged but not
applied. Apply it only after `SUPABASE_SERVICE_ROLE_KEY` is configured on the
server and the dashboard with the service-role chat path is deployed.
