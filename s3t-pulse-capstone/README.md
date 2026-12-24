# S3T Pulse (Lab 6 capstone)

A civic and media hub for a fictional training case, built for slides 40-44 of
Lab 6:

- **Track A, #JusticeForHimassTanVuu:** handcam POV reels (60 fps WebM) with a
  recoil telemetry HUD, an evidence dossier per reel, and a petition that
  counts one signature per user, atomically, with live counts for everyone.
- **Track B, Man Dan FC crisis tracker:** losing streak, league position and
  gap to safety from the match list, plus a fan reaction feed with an optional
  photo uploaded straight to object storage.
- **Agents:** four WebMCP tools in the page (writes need the user's consent in a
  dialog) and the dev-agent MCP server and QA agent in `packages/mcp-audit`.

Every person, team, score and piece of evidence here is invented
("hư cấu"); none of it is a real record.

## Layout

| Path | What |
|---|---|
| `apps/web` | React 19 + Vite 8, React Router 7, Split Context state, CSS Modules, Zod 4, Firebase Auth (emulator), pusher-js, lazy Sentry |
| `apps/api` | Express 5, Mongoose 8, Change Streams to Pusher (soketi), S3 presigned PUT (RustFS / R2 / S3), firebase-admin token guard |
| `packages/mcp-audit` | MCP server v2 (stdio and Streamable HTTP on 127.0.0.1) and the AI SDK `ToolLoopAgent` QA agent, ported from the homework |
| `tests/e2e` | Playwright + axe against the production build |
| `tools/make-reels.py` | Generates the four synthetic 60 fps reels |
| `AGENTS.md` | Rules for agents: tools, schemas, limits, forbidden patterns |
| `AI_FAILURE_AUDIT.md` | Capstone entries 12-14 |

## Contracts

The full contract is section 12 of `../docs/project-rules.md`. In short:

| Endpoint | Auth | Answers |
|---|---|---|
| `GET /api/reels`, `GET /api/reels/:id` | none | reels with dossier and `petitionCount`; 404 unknown, 400 bad id |
| `POST /api/reels/:id/petition` | Bearer | 201 `SIGNED` with the new count, 200 `ALREADY` on a repeat (unique `{reelId, uid}`, then `$inc`), 401 without a valid token |
| `GET /api/matches` | none | matches with the table after each matchday |
| `GET /api/reactions` | none | newest 30 |
| `POST /api/media/sign` | Bearer | 120 s presigned PUT for `reactions/<uid>/<uuid>.<ext>`; 400 (Zod) for other types or over 5 MB |
| `POST /api/reactions` | Bearer | 201, or 200 for a repeated `clientRequestId`; 403 for media outside the user's prefix; 422 when the object's magic bytes are not JPEG / PNG / WebP (the object is deleted) |

Realtime on channel `pulse`: `petition {reelId, petitionCount}`, `reaction`
(no `authorUid`), `match`. Clients merge deltas by `_id` and never refetch.

| WebMCP tool | `readOnlyHint` | Consent |
|---|---|---|
| `list_reels` | true | no |
| `get_crisis_status` | true | no |
| `sign_petition` | false | dialog "Allow the AI agent to act?" through `requestUserInteraction` |
| `post_fan_reaction` | false | same dialog |

## Run locally

Uses the Lab 6 containers (MongoDB replica set on 27019, soketi on 6002,
RustFS on 9000) and the Firebase Auth Emulator on 9199; see the root
`.env.example` for their docker commands.

```sh
npm ci
cp .env.example .env            # placeholder values only
npm run api                     # API on 3012, seeds empty collections
npm run build && npm run preview  # web on 5176
```

Bucket CORS must allow `http://localhost:5176`: from the repository root,
`CLIENT_ORIGIN=http://localhost:5175,http://localhost:5176 npm run storage:setup`.

## Checks

```sh
npm run typecheck
npm run lint
npm test        # Vitest: web 59, API 25, mcp-audit 55 (API needs MongoDB)
npm run build
npm run e2e     # 15 Playwright + axe cases on the build
```

CI: `../.github/workflows/capstone.yml` runs all five with MongoDB and soketi
services. Measured results are in `../docs/VERIFICATION.md`, section
"Capstone: S3T Pulse".

## Live staging

- Web: https://webdev-lab06-capstone.onrender.com
- API health: https://webdev-lab06-capstone-api.onrender.com/api/health
- The web is a Render Static Site. Its `/*` rewrite serves `/index.html`
  for direct `/tracker` and `/dossier/:id` navigation. The API is a
  separate Render Web Service using the `s3tpulse` Atlas database.
- Public route, API, accessibility and console checks are documented in
  `../docs/VERIFICATION.md`. Signed-in production mutations and receipt
  of a Sentry event remain to be verified; local tests cover those flows.
