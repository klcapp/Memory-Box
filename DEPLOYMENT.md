# Deploying Memorybook Studio (Railway + Cloudflare R2 + Google + OpenAI)

Secrets go **only** into Railway's service **Variables** UI. Never commit a
`.env` file or paste secrets into code, issues or chat. `.env.example` lists
every variable with a one-line description.

The server refuses to start in production if any of these is missing (it names
the variable, never its value): `JWT_SECRET`, `ASSET_ENCRYPTION_KEY`,
`DATABASE_URL`, `PUBLIC_APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
`OPENAI_API_KEY`.

## 1. Railway service and MySQL

1. Create a Railway project, add a service from this GitHub repository, and add
   the **MySQL** database to the project.
2. In the app service's Variables, set `DATABASE_URL` to a reference to the
   MySQL service's connection URL (e.g. `${{MySQL.MYSQL_URL}}`).
3. Build command: `pnpm build`. Start command: `pnpm start` (it sets
   `NODE_ENV=production` itself). Do **not** add `NODE_ENV=production` as a
   Railway variable: the build needs dev dependencies (Vite, esbuild) installed.
4. Railway provides `PORT`; the server listens on exactly that port and trusts
   one proxy hop, so HTTPS and secure cookies work behind Railway's proxy.
5. Generate a public domain (or attach your own) and set `PUBLIC_APP_URL` to it,
   e.g. `https://memorybook.example.com` (no trailing slash).

## 2. Database migrations (once, on the new empty database)

Apply the committed migrations (`drizzle/0000`–`0017`) one time, from a machine
with the repository checked out and `DATABASE_URL` pointing at the new Railway
MySQL database (use Railway's public connection URL, e.g. via `railway run`):

```bash
pnpm drizzle-kit migrate
```

Do **not** use `pnpm db:push` (it runs `drizzle-kit generate` first and can
create new migration files). Run migrations deliberately, never as part of the
start command.

## 3. Cloudflare R2 storage

1. In Cloudflare, create an R2 bucket (private; no public access needed).
2. Create an R2 API token with **Object Read & Write** on that bucket.
3. Set:
   - `S3_ENDPOINT` = `https://<account-id>.r2.cloudflarestorage.com`
   - `S3_REGION` = `auto` (default, may be left unset)
   - `S3_BUCKET` = bucket name
   - `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` = the token's credentials

Uploads are encrypted before they are stored. Downloads go through
`/storage/<key>` (and the legacy alias `/manus-storage/<key>`), which requires a
signed-in session and redirects to a short-lived presigned URL.

## 4. Google sign-in

1. In Google Cloud Console → APIs & Services, configure the OAuth consent
   screen, then create an **OAuth client ID** of type *Web application*.
2. Authorized redirect URI: `<PUBLIC_APP_URL>/api/oauth/callback`
   (for local development also add `http://localhost:3000/api/oauth/callback`).
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. Set `OWNER_EMAIL` to the owner's Google account email; that account becomes
   `admin` on sign-in (verified emails only). `OWNER_OPEN_ID` still works too
   (`google:<sub>` or a legacy Manus openId).

## 5. OpenAI

Create an API key in the OpenAI dashboard (consider a project key with a
monthly budget limit) and set `OPENAI_API_KEY`. `OPENAI_BASE_URL` is optional
and defaults to `https://api.openai.com`. Liv's models (`gpt-5-nano`, and
`gpt-5-mini` for owner-enabled final polish and story suggestions), token
limits and monthly quotas are unchanged.

## 6. Session and encryption secrets

Generate each value separately and paste it into Railway's Variables UI:

```bash
openssl rand -base64 48
```

- `JWT_SECRET` signs session cookies. Changing it signs everyone out.
- `ASSET_ENCRYPTION_KEY` encrypts private uploads. **Never rotate it** once
  files exist: files encrypted with an old key cannot be read with a new one.

### Existing Manus uploads

Uploads made on Manus were encrypted with a key derived from Manus's
`JWT_SECRET`. If those files (and their database rows) are migrated, set
`ASSET_ENCRYPTION_KEY` to the **old Manus `JWT_SECRET` value**; the derivation
is unchanged, so they stay readable. `JWT_SECRET` itself can be a new value.
Note that Manus user accounts are keyed by Manus openIds, while Google sign-in
creates `google:<sub>` accounts, so migrated users would need their rows linked
before they see their old books.

## 7. Test environment and the admin account

No data migration is needed: start from an empty database.

1. In Railway, point the service (or a separate "test" environment) at the
   `test` branch of this repository and set the variables above. Use a
   separate R2 bucket, database and OpenAI key/budget from production.
2. Apply migrations once to the empty test database (section 2).
3. Add `<test PUBLIC_APP_URL>/api/oauth/callback` as an authorized redirect URI
   on the Google OAuth client. While the consent screen is in *Testing* mode,
   add your Google account under **Test users**.
4. Set `OWNER_EMAIL` to the Google account that should be the admin.

There is no seed script and no password: the single admin user is created the
first time that Google account signs in, as `google:<sub>` with role `admin`.
Every other account that signs in is an ordinary user. The server logs a
warning at startup if neither `OWNER_EMAIL` nor `OWNER_OPEN_ID` is set.
Changing `OWNER_EMAIL` later and signing in again grants admin to the new
account; it does not remove admin from the previous one.

## 8. Optional

- Validation QA pages (`/validation/*`) are off in production builds. Set
  `ENABLE_VALIDATION_ROUTES=true` (or `VITE_ENABLE_VALIDATION_ROUTES=true`)
  **at build time** to include them.
- Owner push notifications were a Manus-only service; outside Manus they are
  skipped with a log line. In-app notifications work as before.
- No analytics script is included.
