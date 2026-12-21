# AGENTS.md: S3T Pulse capstone

Rules for any AI agent (or person) changing `s3t-pulse-capstone/`. The
full contract is section 12 of `../docs/project-rules.md`; this file is the
short version, with the schemas and limits of every agent tool.

## Stack

- `apps/web`: React 19 (`createRoot`), React Router v7, TypeScript strict,
  Zod 4, Split Context over one `useReducer`, Firebase Auth v10+ modular,
  pusher-js, `@sentry/react`, CSS Modules.
- `apps/api`: Node 22 (`--experimental-strip-types`), Express 5, Mongoose 8,
  firebase-admin, pusher, AWS SDK v3 presigner (S3 / R2 / RustFS).
- `packages/mcp-audit`: MCP server v2 (`@modelcontextprotocol/server`,
  stdio or stateless Streamable HTTP) and the AI SDK 7 `ToolLoopAgent`.
- `tests/e2e`: Playwright with `@axe-core/playwright`.

## Setup

```sh
npm ci
cp .env.example .env     # fake local values; never commit .env
# MongoDB replica set 27019, soketi 6002, RustFS 9000, Auth Emulator 9199:
# the Lab 6 containers (docker commands in ../.env.example)
npm run api              # API on 3012 (seeds reels, matches, reactions)
npm run dev              # web on 5176
```

## Verification pipeline

A change is not done while any of these fails:

```sh
npm run typecheck   # tsc --noEmit, zero errors, no `any`
npm run lint        # eslint ., zero errors
npm test            # Vitest: web (jsdom), api (MongoDB), mcp-audit (node)
npm run build
npm run e2e         # Playwright + axe against vite preview of the build
```

## Browser agent tools (WebMCP, `apps/web/src/agent/`)

Registered only when `navigator.modelContext` exists; unregistered on
unmount. Input is parsed by strict Zod objects (unknown fields refused);
`inputSchema` is their JSON Schema.

| Tool | `readOnlyHint` | Input | Does |
|---|---|---|---|
| `list_reels` | `true` | `{ player?: 'himass' \| 'tanvuu' }` | Reels with id, title, zone, fps badge, petition count |
| `get_crisis_status` | `true` | `{}` | Man Dan FC losing streak, position, gap to safety, last result |
| `sign_petition` | `false` | `{ reelId: 24 hex }` | Signs the petition as the signed-in user |
| `post_fan_reaction` | `false` | `{ text: 1-280 chars }` | Posts a fan reaction as the signed-in user |

- A write tool needs a signed-in user, then calls
  `client.requestUserInteraction()`; its callback opens a native `<dialog>`
  that shows the exact action. Only "Allow" sends the request; "Deny" or
  Escape returns an error and sends nothing.
- The agent never sees or enters credentials; signing in is the user's step.
- `apps/web/public/llms.txt` describes the routes, tools and this policy.

## Developer QA tools (MCP server v2, `packages/mcp-audit/`)

`npm run mcp:audit -- <root>` (stdio, logs on stderr only) or
`npm run mcp:http` (POST `/mcp` on 127.0.0.1, 403 for a missing or foreign
`Origin` or `Host`).

| Tool | Annotations | Input | Does |
|---|---|---|---|
| `scan_env_secrets` | `readOnlyHint: true` | `{ dir }` | Hardcoded keys, private keys, herokuapp URLs, un-ignored `.env`; never echoes a value |
| `audit_wcag_route` | `readOnlyHint: true` | `{ url }` | Headless Chromium aria snapshot: unnamed controls, unlabelled fields, `h1` and heading-level problems; localhost only unless `AUDIT_ALLOWED_HOSTS` |
| `measure_web_vitals` | `readOnlyHint: true` | `{ url }` | LCP, CLS and one click's Event Timing; over 2500 ms / 0.1 / 200 ms is an error; same host rule |
| `propose_a11y_patch` | `readOnlyHint: false`, `destructiveHint: false` | `{ file }` | Adds `type="button"` in one `.tsx`/`.jsx` file inside the root; returns the diff and what a human must fix |

- The QA agent (`packages/mcp-audit/src/agent/`) runs with
  `stopWhen: isStepCount(15)` and
  `toolApproval: { propose_a11y_patch: 'user-approval' }`: no file is
  written without a human approving that call.
- Findings and refusals are `isError: true` results; the server never
  crashes on them.

## Forbidden patterns

- Secrets in code or git; `*.herokuapp.com`; `gridfs-stream`; media bytes
  through the API (uploads are presigned PUTs); trusting a client MIME
  type without the magic-byte check.
- A `fetch` without a `response.ok` check; API data in state without Zod.
- A list refetch on a realtime event (merge by `_id`); `key={index}`.
- Clickable `<div>`, `<button>` without `type`, unlabelled inputs, targets
  under 44 x 44 px, `console.log` in components.
- A WebMCP write without consent; MCP v1 SDK or `server.tool()`; an agent
  without `stopWhen: isStepCount(15)` or a write without approval.

## Working loop

Contract first, failing test committed red (proved red twice for new
logic), smallest green implementation, one subtask per commit,
Conventional Commits with scope `capstone`. AI defects a human or a check
caught go to `AI_FAILURE_AUDIT.md` with a `fix(capstone)` commit.
