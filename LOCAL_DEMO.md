# Running a local demo

Try the whole app on your own computer, signed in, without Google, R2 or OpenAI keys.

## What you need
- Node 22 and pnpm (`corepack enable`)
- A MySQL 8 server you can reach on `127.0.0.1` (for example the official
  MySQL 8.4 download from dev.mysql.com), with an empty database and a user for it

## Steps
1. `pnpm install --frozen-lockfile`
2. Create `.env` (it is git-ignored) with:
   ```
   NODE_ENV=development
   DATABASE_URL=mysql://<user>:<password>@127.0.0.1:<port>/<database>
   JWT_SECRET=<openssl rand -hex 32>
   ASSET_ENCRYPTION_KEY=<openssl rand -hex 32>
   DEMO_LOGIN=1
   LOCAL_STORAGE_DIR="./.demo-uploads"
   ```
3. Create the tables in the **empty demo database**:
   `set -a; . ./.env; set +a; pnpm exec drizzle-kit migrate`
   (Only ever point this at a new, empty database.)
4. `pnpm dev`, open http://localhost:3000 and press **Sign in**. You are signed in
   as "Demo Parent".

## What works and what doesn't
- Works: creating books, the 3D covers and shelf, encrypted uploads (stored in
  `LOCAL_STORAGE_DIR`), family review links and comments, ordering to the print
  desk, sign out on all devices.
- Not available: Liv and story suggestions (they need `OPENAI_API_KEY`, which
  costs money per request), Google sign-in.

## Safety
- Demo sign-in only answers requests from this computer (127.0.0.1 / ::1).
- With `NODE_ENV=production`, the server refuses to start if `DEMO_LOGIN` or
  `LOCAL_STORAGE_DIR` is set.
