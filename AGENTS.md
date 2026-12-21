# AGENTS.md

Rules for any AI agent (or person) changing this repository. The full
contract is `docs/project-rules.md`; this file is the short version an
agent must follow on every change.

## Stack

- Client: React 19, Vite 8, TypeScript 6 (strict), CSS Modules, Zod 4,
  Firebase Auth v10+ modular API, pusher-js.
- API: Node 22 (`--experimental-strip-types`), Express 5, Mongoose 8,
  Prisma 7.10 on PostgreSQL 17 (roles, append-only moderation audit),
  firebase-admin, pusher, AWS SDK v3 S3 client (presigned PUT), multer 2.
- Storage: any S3-compatible bucket (RustFS locally, Cloudflare R2 / S3
  in production). MongoDB stores only the media URL.
- Tooling: `mcp-audit-server/` (MCP server v2, stdio) and `agent/`
  (AI SDK 7 `ToolLoopAgent`).
- Tests: Vitest (jsdom for `src/`, node for `server/`, `mcp-audit-server/`,
  `agent/`), Playwright for `tests/e2e/`.

## Setup

```sh
npm ci
cp .env.example .env              # fake values; never commit .env
# MongoDB replica set (27019), PostgreSQL (5434), soketi (6002), RustFS
# (9000): run the docker commands in the comments of .env.example (change
# streams need the replica set)
npm run db:migrate                # PostgreSQL schema, trigger, roles
firebase emulators:start --only auth --project demo-lab6   # port 9199
npm run storage:setup             # bucket, public-read policy, CORS
npm run server                    # API on PORT (3002)
npm run dev                       # client on 5175
```

## Verification pipeline

Run all of these before proposing a change. A change is not done while
any of them fails.

```sh
npm run typecheck   # tsc --noEmit, zero errors
npm run lint        # eslint ., zero errors
npm test            # vitest run (needs MongoDB for server/posts)
npm run build
npx playwright test # e2e against vite preview of the build
```

`npm run mcp:audit -- <root>` starts the dev-agent MCP server on stdio
(see "Dev-agent tools"). Before proposing a change, `scan_env_secrets`
must report zero findings for `.` and `audit_wcag_route` zero violations
for the running preview (`http://localhost:5175/`).

## Dev-agent tools

`mcp-audit-server/` (MCP v2; stdio with logs on stderr only, or stateless
Streamable HTTP on `127.0.0.1` with `npm run mcp:http`) exposes these
operations from `mcp-audit-server/src/operations.ts`; the QA agent in
`agent/` uses the first three:

| Tool | Annotations | Input | Does |
|---|---|---|---|
| `scan_env_secrets` | `readOnlyHint: true` | `{ dir }` | Hardcoded keys, private keys, herokuapp URLs, un-ignored `.env`; never echoes a value |
| `audit_wcag_route` | `readOnlyHint: true` | `{ url }` | Headless Chromium, `locator('body').ariaSnapshot()`: unnamed buttons and links, unlabelled fields, missing or repeated `h1`, skipped heading levels. Only `localhost` / `127.0.0.1` unless `AUDIT_ALLOWED_HOSTS` lists more |
| `measure_web_vitals` | `readOnlyHint: true` | `{ url }` | Headless Chromium: LCP, CLS and the longest Event Timing entry for one click on the first enabled button in `main` (an INP sample); over 2500 ms / 0.1 / 200 ms is an error. Same host rule |
| `propose_a11y_patch` | `readOnlyHint: false`, `destructiveHint: false` | `{ file }` | Writes `type="button"` into one `.tsx`/`.jsx` file inside the root, returns a unified diff and the issues a human must fix |

- Findings and refusals come back as `isError: true` with
  `structuredContent` and a text copy; the server never crashes on them.
- Over HTTP, a missing or foreign `Origin` and a foreign `Host` get 403
  before the SDK runs; only `POST /mcp` is served.
- The PR reviewer (`agent/pr-reviewer/`, workflow `pr-review.yml`) gives
  Gemini the read-only tools only, at most 8 turns, and posts one comment
  that ends with "Human maintainer sign-off required before merge". It
  cannot push, approve or merge.
- The agent runs with `stopWhen: isStepCount(15)` and
  `toolApproval: { propose_a11y_patch: 'user-approval' }`: no file is
  written without a human approving that call. Read-only tools run
  without approval.

## Working loop

1. Contract first: state inputs, outputs, error codes.
2. Fail test, committed red. Prove it red twice: missing module, then
   against a throwaway stub (never committed). Run `tsc --noEmit` against
   the stub too, so the test itself type-checks.
3. Smallest implementation that turns it green, then refactor with the
   tests still green.
4. One subtask per prompt and per commit. Conventional Commits in English:
   `type(scope): summary`, scopes `sprint1`-`sprint3`, `audit`, `spec`,
   `verify`, `lint`.

## Forbidden patterns

- Secrets in code or git: keys, tokens, `.env`. Use `process.env.*` and
  `import.meta.env.VITE_*`, and document every variable in `.env.example`.
- `*.herokuapp.com` URLs, `ReactDOM.render`, Firebase v8 namespaced API,
  Mongoose callbacks or `useNewUrlParser`.
- Media in MongoDB (`gridfs-stream`, `multer-gridfs-storage`), `multer`
  below 2.3.0, uploads without `limits.fileSize`, trusting `file.mimetype`
  without a magic-byte check.
- A `fetch` without a `response.ok` check; fetch mocks without `ok` and
  `status`.
- Full feed refetch on a real-time event (merge the Zod-parsed delta,
  de-duplicated by `_id`); `key={index}`.
- Clickable `<div>`/`<span>`, `<button>` without `type`, icon-only buttons
  without `aria-label`, unlabelled inputs, `console.log` in components.
- MCP v1 `@modelcontextprotocol/sdk`, `server.tool()`, SSE transport, and
  `console.log` in an MCP stdio server (stdout is JSON-RPC only).
- Agents without `stopWhen: isStepCount(15)`, or writes without
  `toolApproval: 'user-approval'`.

## Pull requests

- One subtask per PR, small and reviewable; the description lists the
  contract, the red-then-green proof and the verification output.
- CI (`.github/workflows/ci.yml`) must be green: typecheck, lint, Vitest,
  Playwright.
- No AI attribution lines in commits or PRs.
- A defect the AI introduced and a human caught gets a `fix(...)` commit
  and an entry in `docs/AI_FAILURE_AUDIT.md`.
- A human reviews and approves every PR; merge it (merge commit, no squash
  or rebase) only after that approval.
