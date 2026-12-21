# DEPLOYMENT.md: Lab 06 on Render

One Render web service runs Express and serves the built client from the
same origin, so the feed (`/`) and the Man Dan FC tracker
(`/?view=tracker`) share one URL. Production services: MongoDB Atlas
(Change Streams), a managed PostgreSQL (roles and the moderation audit
log, bonus A2), Pusher Channels, Firebase Authentication
(email/password), Cloudflare R2 (evidence images) and Sentry (errors and
Web Vitals). I create every account and type every secret into the
dashboards myself; none of them goes into git.

Secret values are marked **(secret)**. Firebase web config and the Sentry
DSN are public by design (they ship inside every web app that uses them),
but they are still set as environment variables, not committed.

## 1. MongoDB Atlas

1. Create a free **M0** cluster (it is a replica set, so Change Streams
   work).
2. Database Access: add a database user with a generated password.
3. Network Access: add `0.0.0.0/0`. Render's free plan has no fixed
   outbound IP; the database user and password are what protect the data.
4. Connect -> Drivers: copy the `mongodb+srv://...` string and put the
   database name `lab6` before the `?`. This is `MONGODB_URI` **(secret)**.

## 1b. PostgreSQL (bonus A2)

1. Create a PostgreSQL 17 database: Render -> New -> Postgres (free plan,
   same region as the web service; a free Render database expires after
   30 days), or Neon (free, does not expire).
2. Copy its connection string (Render: *Internal Database URL*, since the
   web service runs in the same region). This is `DATABASE_URL`
   **(secret)**.
3. Nothing to run by hand: `npm start` applies the migrations
   (`prisma migrate deploy`) before the server starts, which creates the
   tables, the append-only trigger and the three roles.
4. After signing in once on the deployed site, make yourself a moderator
   from a local shell (the URL goes in the shell for this one command,
   never in a file in the repo):
   `DATABASE_URL=<external URL> npm run rbac:grant -- <email> moderator`.

## 2. Pusher Channels

1. Create a Channels app (free Sandbox plan) and pick a cluster close to
   the users (for example `ap1`).
2. App Keys: note `app_id`, `key`, `secret` **(secret)** and `cluster`.

## 3. Firebase Authentication

1. Create a project; note its **project id**.
2. Project settings -> Your apps -> add a **Web** app; note `apiKey`,
   `authDomain`, `appId`.
3. Authentication -> Sign-in method: enable **Email/Password**.
4. Authentication -> Settings -> Authorized domains: add the Render host,
   for example `webdev-lab06.onrender.com` (after step 6.1 gives the name).

No service-account key is needed: `firebase-admin` verifies ID tokens with
the project id and Google's public certificates.

## 4. Cloudflare R2

1. R2 -> Create bucket `lab6-evidence`.
2. Bucket -> Settings -> Public access: enable the `r2.dev` subdomain (or
   connect a custom domain). The public URL, without a trailing slash, is
   `CDN_BASE_URL`, for example `https://pub-<hash>.r2.dev`.
3. Bucket -> Settings -> CORS policy: allow the Render origin to `PUT` and
   `GET` with a `Content-Type` header:

   ```json
   [
     {
       "AllowedOrigins": ["https://<service>.onrender.com"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["Content-Type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

4. R2 -> Manage API tokens -> Create an **Object Read & Write** token
   limited to this bucket. Note the Access Key ID, the Secret Access Key
   **(secret)** and the S3 endpoint
   `https://<account-id>.r2.cloudflarestorage.com`.

`npm run storage:setup` is for the local RustFS only: R2 sets public
access and CORS in the dashboard, as above.

## 5. Sentry

1. Create a project with platform **React**.
2. Settings -> Client Keys (DSN): copy the DSN. This is `VITE_SENTRY_DSN`.
3. Optional: Settings -> Security & Privacy -> Allowed Domains: the Render
   host, so the DSN only accepts events from this site.

Without `VITE_SENTRY_DSN` the client never loads the Sentry SDK and sends
nothing (local runs and CI).

## 6. Render web service

1. New -> Web Service -> connect `Ac-2836/WebDev-Lab06`, branch `main`.
2. Runtime **Node**; Build command
   `npx -y npm@11.5.2 ci --include=dev && npm run build` (the lockfile is
   written by npm 11; npm 10, bundled with Node 22, rejects it, see
   `docs/VERIFICATION.md`); Start command `npm start` (migrations, then the server); Health check path
   `/api/health`; plan Free.
3. Environment variables (Render -> Environment). The `VITE_*` values are
   read at build time, so set them before the first build.

| Variable | Value |
|---|---|
| `NODE_VERSION` | `22` |
| `SERVE_CLIENT` | `true` |
| `CLIENT_ORIGIN` | `https://<service>.onrender.com` |
| `MONGODB_URI` | Atlas string from 1.4 **(secret)** |
| `DATABASE_URL` | PostgreSQL string from 1b.2 **(secret)** |
| `PUSHER_APP_ID` | from 2.2 |
| `PUSHER_KEY` | from 2.2 |
| `PUSHER_SECRET` | from 2.2 **(secret)** |
| `PUSHER_CLUSTER` | from 2.2 |
| `FIREBASE_PROJECT_ID` | from 3.1 |
| `S3_ENDPOINT` | R2 S3 endpoint from 4.4 |
| `S3_REGION` | `auto` |
| `S3_BUCKET` | `lab6-evidence` |
| `S3_ACCESS_KEY_ID` | from 4.4 |
| `S3_SECRET_ACCESS_KEY` | from 4.4 **(secret)** |
| `S3_FORCE_PATH_STYLE` | `true` |
| `CDN_BASE_URL` | public bucket URL from 4.2 |
| `VITE_API_URL` | do not add it: unset means same origin |
| `VITE_PUSHER_KEY` | same as `PUSHER_KEY` |
| `VITE_PUSHER_CLUSTER` | same as `PUSHER_CLUSTER` |
| `VITE_FIREBASE_API_KEY` | from 3.2 |
| `VITE_FIREBASE_AUTH_DOMAIN` | from 3.2 |
| `VITE_FIREBASE_PROJECT_ID` | from 3.1 |
| `VITE_FIREBASE_APP_ID` | from 3.2 |
| `VITE_SENTRY_DSN` | from 5.2 |

Leave the local-only variables unset in production: `PUSHER_HOST`,
`PUSHER_PORT`, `PUSHER_USE_TLS`, `FIREBASE_AUTH_EMULATOR_HOST`,
`VITE_PUSHER_HOST`, `VITE_PUSHER_PORT`, `VITE_FIREBASE_AUTH_EMULATOR_URL`,
`QA_AGENT_MODEL`, `AUDIT_ALLOWED_HOSTS`. `PORT` is provided by Render.

4. Deploy. The log should end with `API listening on ...`; on first start
   the server seeds the three evidence posts and the fictional Man Dan FC
   season.
5. If the service name changed `CLIENT_ORIGIN`, the Firebase authorized
   domain or the R2 CORS origin, fix them and redeploy.

## 7. After deploying

- `https://<service>.onrender.com/api/health` returns `{"status":"ok"}`.
- Record a matchday against Atlas from a local shell to see the live
  tracker update: `MONGODB_URI=<Atlas string> npm run mandan:record -- 0 1`
  (the URI goes in the shell for this one command, never in a file in the
  repo).
- Run the production checklist in `docs/project-rules.md` section 10 and
  record it in `docs/VERIFICATION.md` (task H3.10).
- Free plan: the service sleeps after about 15 minutes without traffic and
  the first request then takes up to about a minute; both Change Streams
  are reopened at every start.

## Local stack (for comparison)

`.env.example` documents the local equivalents: MongoDB replica set,
PostgreSQL 17 (port 5434), soketi and RustFS in Docker, the Firebase Auth Emulator with project
`demo-lab6`, and no Sentry DSN.
