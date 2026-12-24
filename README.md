# WebDev Lab 06

Lab 6 - Media Social Architecture, AI Agents for Web Dev & 2026 Career
Readiness (Web Application Development, UIT S3T).

Student: Nguyễn Trần Khải Hưng (24520614), class MSIS207.R12.CTTT.

The Himass / TanVuu case and Man Dan FC data used in this repo are a
fictional training scenario.

## Views

| URL | View |
|---|---|
| `/` | #JusticeForHimassTanVuu evidence feed: stories, WCAG post cards, signed upload with progress and an optimistic pending card, live Pusher deltas |
| `/?view=tracker` | Man Dan FC tracker: losing streak, standing with the second-from-bottom marker and gap to safety, league table, fan reactions, live matchday updates |

## Architecture

```text
Browser (React 19, Vite build)
  |  GET /api/v2/posts, /api/v2/mandan/matches     (same origin in production)
  |  POST /api/v2/media/sign, /api/v2/posts        (Firebase ID token)
  |  GET /api/v2/me, DELETE /api/v2/posts/:id       (moderators, A2)
  |  PUT image  ------------------------------->  S3-compatible bucket
  |                                                (RustFS local, Cloudflare R2)
  |  WebSocket  <---- Pusher channels `posts`, `mandan`
  |  errors + Web Vitals  ----> Sentry (only when VITE_SENTRY_DSN is set)
  v
Express 5 API (server/)
  - verifies Firebase ID tokens with firebase-admin (project id only)
  - signs 120 s presigned PUT URLs; MongoDB stores only the media URL
  - Mongoose 8 models Post and Match; Change Streams on both
    -> one Pusher delta per insert, and per post removal
       (server/realtime/watch-inserts.ts)
  - Prisma 7 on PostgreSQL: users, roles, user_roles and the append-only
    moderation_audit log; a removal commits the audit row and the MongoDB
    delete together (server/moderation/)
  - serves dist/ when SERVE_CLIENT=true
MongoDB replica set (local Docker, Atlas in production)
PostgreSQL 17 (local Docker on 5434, Render Postgres or Neon in production)
```

- Client state: the feed and the tracker fetch once, then merge
  Zod-parsed Pusher deltas by `_id`; streak and standing are derived during
  render (`src/tracker/standing.ts`).
- Dev tooling: `mcp-audit-server/` (MCP v2 over stdio or stateless
  Streamable HTTP on 127.0.0.1: `scan_env_secrets`, `audit_wcag_route`,
  `measure_web_vitals`, `propose_a11y_patch`), `agent/` (AI SDK
  `ToolLoopAgent`, 15 steps, approval before any write) and
  `agent/pr-reviewer/` (Gemini Interactions API over the remote MCP server;
  workflow `pr-review.yml` posts a read-only review table on every
  same-repo PR). See `AGENTS.md`.

## Stack

React 19 + TypeScript strict + Zod + Vite, Express 5 + Mongoose 8, Prisma 7
+ PostgreSQL, Pusher
protocol, Firebase v10+ modular auth, S3-compatible presigned uploads,
Sentry (`@sentry/react`, lazy-loaded), MCP server v2
(`@modelcontextprotocol/server`), AI SDK `ToolLoopAgent`.

## Run locally

```bash
npm ci
cp .env.example .env    # placeholder values; never commit .env
# start MongoDB (replica set), PostgreSQL, soketi and RustFS with the
# docker commands in .env.example, then:
npm run db:migrate      # PostgreSQL tables, audit trigger, roles
firebase emulators:start --only auth --project demo-lab6
npm run storage:setup   # bucket, public-read policy, CORS (RustFS)
npm run server          # API on 3002, seeds posts and the Man Dan season
npm run dev             # client on 5175
npm run mandan:record -- 0 1   # record the next matchday (live update)
npm run rbac:grant -- <email> moderator   # after that user signed in once
```

## Checks

```bash
npm run typecheck
npm run lint
npm test                # Vitest (needs the MongoDB replica set)
npm run build
npx playwright test     # e2e against vite preview of the build
```

Deployment: `docs/DEPLOYMENT.md`. Rules, task decomposition, verification
and the AI failure audit are in `docs/`.

## Capstone: S3T Pulse

`s3t-pulse-capstone/` is the slides 40-44 capstone, a separate npm
workspace monorepo (`apps/web`, `apps/api`, `packages/mcp-audit`) with
its own lockfile, checks and CI (`.github/workflows/capstone.yml`). See
`s3t-pulse-capstone/README.md`; the root lint and Vitest skip that folder.

Live capstone: https://webdev-lab06-capstone.onrender.com (web) and
https://webdev-lab06-capstone-api.onrender.com/api/health (API health).
