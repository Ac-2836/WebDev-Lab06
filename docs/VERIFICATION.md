# Verification: Lab 06 In-class Sprints 1-3

All numbers below were measured on 2026-12-11 on this repository
(Windows 11, Node 22.17.1, npm 11.5.2, Chromium 160 from Playwright 1.66)
unless marked as CI. Screenshots, Lighthouse reports and the Playwright
MCP snapshot are in the git-ignored `evidence/` folder.

## Local services used

| Service | Where | Notes |
|---|---|---|
| Client | `vite preview` of `npm run build`, http://localhost:5175 | production build |
| API | `npm run server`, port 3002 | Express 5 + Mongoose 8 |
| MongoDB | `mongo:8`, replica set `rs0`, port 27019 | change streams need a replica set |
| Pusher protocol | soketi 1.6, port 6002 | app `lab6` |
| Object storage | RustFS, port 9000, bucket `lab6-evidence` | `npm run storage:setup` |
| Auth | Firebase Auth Emulator, project `demo-lab6`, port 9199 | see "Deviations" |

## Quality gates

| Gate | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors, 0 warnings |
| `npm test` (Vitest) | `Test Files 11 passed (11)`, `Tests 89 passed (89)` |
| `npx playwright test` | `6 passed` (feed landmarks, button names, keyboard toggles, form labels, one socket, 375 px) |
| `npm run build` | JS 499.31 kB (151.20 kB gzip), CSS 4.89 kB |
| GitHub Actions `ci.yml` (CI) | run 48757915134 on `ed59990`: all steps green, Vitest 89 passed, Playwright 6 passed |

Test count by area: client schema/merge 7, feed hook 4, auth 7, post card
5, media sign API 10, posts API 9, avatar API 9, upload client 14,
scanners 13, MCP server 7, QA agent 4.

## Sprint 1: social evidence feed

Measured on the production build with the real API, soketi and seed data
(3 posts), Playwright-driven Chromium:

| Check | 375 px | 1350 px |
|---|---|---|
| Horizontal overflow | 0 px | 0 px |
| Controls under 44 px (excluding the native file input) | none | none |
| axe-core 4.14.1 (WCAG 2.0/2.1/2.2 A+AA, best-practice) | 0 violations, 38 passes, 0 incomplete | 0 violations, 38 passes, 0 incomplete |
| Console errors / warnings | 0 / 0 | 0 / 0 |
| WebSockets per page load | 1 | 1 |

- Playwright MCP `browser_snapshot` of the feed: one `main`, one `h1`,
  three `h2` regions (incident log, upload, feed), one `h3` per post
  article, 12 buttons, all named; Like / Verify expose `aria-pressed`.
- Live delta: three posts created through the API while the page was open
  appeared at the top without a reload; the page made a single
  `GET /api/v2/posts` and kept one WebSocket (`before 3, after 6`).
- Auth (Sprint 1, emulator): empty submit marks the email field
  `aria-invalid`; register, sign-out, sign-in and Escape-to-close (focus
  back on "Đăng nhập") work. A wrong password shows the alert
  "Email hoặc mật khẩu không đúng."; the only console entry in that run is
  the emulator's own HTTP 400 for the rejected password, which is expected.

### Lighthouse 12.8.2 (production build, headless Chromium)

| Preset | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| Mobile | 98 | 100 | 100 | 100 | 2.1 s | 0 | 40 ms |
| Desktop | 100 | 100 | 100 | 100 | 0.5 s | 0.002 | 0 ms |

The first run scored SEO 92 on both presets because `vite preview`
answered `/robots.txt` with the HTML shell; `public/robots.txt` fixed it
(commit `ed59990`); the table is the run after that fix. Mobile
performance varied 96-98 across runs (LCP 2.1-2.6 s under simulated
throttling). INP needs real interaction and cannot be measured in a lab
run; Lighthouse reports TBT as its lab proxy.

## Sprint 2: signed direct upload

- Sign endpoint against the running API with a real emulator ID token: no
  token 401, forged token 401, `image/gif` 400, 6 MiB 400, valid request
  200 with a 120 s presigned PUT.
- Storage enforcement (RustFS probe): PUT with the signed size and type
  200; larger body 403; different `Content-Type` 403; anonymous GET 200;
  CORS preflight from `http://localhost:5175` allowed, from
  `http://evil.test` 403.
- Full UI flow on the build: picking a GIF shows
  "Chỉ nhận ảnh JPEG, PNG hoặc WebP." with `aria-invalid`; submitting
  without a caption shows "Nhập mô tả cho bằng chứng."; a real PNG goes
  `POST /sign 200 -> PUT 200 -> POST /posts 201`, the form resets, and the
  post arrives in the feed through Pusher with its image loaded from
  storage. No console errors.
- Avatar route (multer): tests cover 401, 413 over 5 MiB, 400 for no file,
  GIF, an `MZ` executable renamed `.png`, PNG bytes declared as JPEG; 201
  for real PNG / JPEG / WebP.
- `dist/` secret grep (`lab6s3-secret`, `lab6-secret`, `S3_SECRET`,
  AWS key pattern, `PRIVATE KEY`, `herokuapp`): no matches.

## Sprint 3: audit MCP server and QA agent

- MCP over stdio (`node mcp-audit-server/src/index.ts <dir>` driven by the
  official `@modelcontextprotocol/client` 2.5.0) on a directory with a
  planted AWS-style key, an unlabelled icon button and an un-ignored
  `.env`:
  - `listTools`: `check_env_leaks`, `audit_wcag_buttons`.
  - `check_env_leaks .` -> `isError: true`, findings
    `.env:1 [env-not-ignored]`, `src/config.ts:1 [aws-access-key]`; the key
    value is not echoed.
  - `audit_wcag_buttons src` -> `isError: true`,
    `Share.tsx:1 [button-missing-type]`, `Share.tsx:1 [icon-button-no-label]`.
  - `check_env_leaks ../..` -> `isError: true`, "outside the project root".
  - stderr held only the start line; stdout carried JSON-RPC alone.
- Self-scan of this repository: `check_env_leaks` 0 findings (the `.env`
  is git-ignored), `audit_wcag_buttons` 0 findings.
- QA agent (AI SDK mock model, no network): a model that calls a tool on
  every turn stops at exactly 15 steps; `applyPatch` surfaces as a
  `tool-approval-request` and the file stays unchanged; read-only tools run
  without approval; `applyPatch` rejects `../` paths.

## Deviations and known limits

- **Auth Emulator on 9199, not 9099.** The Lab 5 emulator already holds
  9099 for project `demo-lab5`; its tokens carry `aud demo-lab5`, which
  firebase-admin for `demo-lab6` rejects (measured 401).
- **RustFS instead of MinIO.** The `minio/minio` image could no longer be
  pulled. RustFS needs region `us-east-1` and the presigner needs
  `signableHeaders` so `content-type` is signed.
- **Magic bytes on presigned uploads.** Storage cannot sniff bytes on a
  presigned PUT; only type and size are enforced there. The avatar route,
  which receives bytes, checks signatures.
- **Zod `.url()` / `.datetime()`** are deprecated in Zod 4 but kept because
  the slide 23 contract names them.
- **npm audit: 2 critical** in `mongodb` 6 pulled in by Mongoose 8
  (GHSA-qmhq-mh7j-xr7c, GHSA-77w5-j825-v4qm, GHSA-c5cf-gf4q-92vj). The
  only fix is Mongoose 9 (semver-major); the lab pins Mongoose 8, so it is
  recorded here instead of upgraded.
- **CI uses npm 11.5.2**, the version that wrote the lockfile; npm 10
  (bundled with Node 22) rejects it over mongodb's optional `gcp-metadata`
  peer.
- **Chrome DevTools MCP** is not available in this environment. Console,
  network and WebSocket checks were done through Playwright event
  listeners and the Playwright MCP instead, and performance through
  Lighthouse.
- **E2E stubs the feed API** (`page.route`) so CI needs no API server; the
  live API path is covered by the manual runs above.

## AI failures caught

Five In-class (01-05), logged in `docs/AI_FAILURE_AUDIT.md`: vi.mock hoisting (01), a
`beforeEach` returning the spy as teardown (02), two test type errors
hidden by Vitest (03, 04), and an upload form that overflowed at 375 px
only with Linux fonts, caught by the Playwright suite in CI (05).

## HW 1: media social platform (optimistic publishing)

Branch `hw1/media-social-platform`, commits `a0a1411` (red test),
`008c6e1` (optimistic publishing), `94f27e7` (e2e publish flow).

### Quality gates

| Gate | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors |
| `npm test` | 12 files, 94 tests passed (MongoDB replica set up) |
| `npm run build` | built; only the existing chunk-size notice |
| `npx playwright test` | 8 passed (6 feed + 2 publish) |
| Audit scanners over `src` | `findEnvLeaks` 0, `findWcagButtonIssues` 0 |

Red proof for H1.1: the module did not exist (Vite resolve error), then
4 of 5 tests failed at assertions against a throwaway stub with the
In-class behaviour (`tsc --noEmit` clean on the stub). The sign-failure
case already passed on the stub and stays as a guard. The e2e spec was
also run against a build with the pending card disabled: both tests
failed, then passed again on the real build.

### Real services, production build

Preview build on 5175, API 3002, MongoDB `rs0`, soketi 6002, RustFS 9000,
Auth Emulator 9199. A test user was created through the emulator; tab A
(375 px) signed in and published, tab B (1350 px, signed out) only
watched. The POST was delayed 1.5 s with `route.continue()` so the
pending card could be measured; the request itself went to the real API.

| Check | Result |
|---|---|
| Requests (tab A) | `POST /media/sign` 200, `PUT` to RustFS 200, `POST /posts` 201, image `GET` 200 |
| Pending card | shown 49 ms after submit; "Đang đăng..."; image from a `blob:` URL; 0 buttons; `aria-busy="true"` |
| After 201 | pending card gone; 1 copy in tab A, 1 copy in tab B (Pusher); tab B articles 3 -> 4; image loaded from RustFS; "Đã đăng bằng chứng." |
| Duplicates after 2 s more | still 1 copy in each tab |
| API stopped, publish again | alert "Failed to fetch"; 0 pending cards; no second post |
| WebSockets per page load | 1 (tab A), 1 (tab B) |
| Console errors / warnings | 0 / 0 in both tabs, except the one expected `ERR_CONNECTION_REFUSED` while the API was down |
| Horizontal overflow | 0 px at 375 (with the pending card and after publish), 0 px at 1350 |
| Controls under 44 px (excluding the native file input) | none |
| axe-core 4.14.1 (WCAG 2.0/2.1/2.2 A+AA, best-practice) | 375 px signed in: 0 violations, 38 passes, 0 incomplete; 1350 px: 0 / 38 / 0 |
| 401 | sign and create post, each without a token and with a forged token: 401 |
| `dist/` | no S3 secret, Pusher secret or MongoDB URI (`grep -F` on the `.env` values), no `AKIA` key |

### Lighthouse 12.8.2 (navigation, fresh profile per run, Chrome 159)

| Preset | Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| Mobile | 1 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 20 ms |
| Mobile | 2 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 10 ms |
| Mobile | 3 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 20 ms |
| Desktop | 1 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |
| Desktop | 2 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |
| Desktop | 3 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |

Lighthouse audits the signed-out page; the pending card only exists
while a signed-in user publishes, so it is covered by the axe and layout
checks above instead.

### Deviations and known limits

- **Lighthouse runs the installed Chrome 159**, not Playwright's
  Chromium 1259: on this machine Node's `spawn` of the Playwright binary
  fails with `UNKNOWN` (Playwright itself still launches it).
- **The rollback alert shows the browser's own text** ("Failed to
  fetch") when the API is unreachable; the upload helpers from Sprint 2
  pass network errors through unchanged.
- **E2E stubs the Auth Emulator endpoints** (`accounts:signInWithPassword`,
  `accounts:lookup`) with an unsigned token, as the emulator itself
  issues; CI runs no emulator.

## HW 2: dev-agent MCP server and QA agent

Branch `hw2/dev-agent-mcp`, commits `8c25a39` / `580534b` (aria snapshot
parser), `e9b5056` / `9497241` (a11y patch proposer), `fac59e6` /
`d306cfc` (three-tool server), `f6b0f9e` / `e96dedd` (three-tool agent).

### Quality gates

| Gate | Result |
|---|---|
| `npm run typecheck` | 0 errors |
| `npm run lint` | 0 errors |
| `npx vitest run mcp-audit-server agent` | 42 passed (parser 6, patch 4, scanners 13, server 13, agent 6) |

Red proofs: the parser and the patch proposer were red on a missing module
and then at assertions against a stub (3 of 6, 3 of 4). The server and
agent modules already existed from In-class, so their first red run was
against the In-class code (13 of 13 and 5 of 6 failing on the old tool
names), the second against a three-name stub with no behaviour (12 of 13
and 4 of 6 at assertions). `tsc --noEmit` was clean on every stub except
the agent one, where the only error was `qa-agent.ts`'s old `applyPatch`
approval key, which the implementation renamed.

### Stdio run with the official client

`@modelcontextprotocol/client` 2.5.0 `StdioClientTransport` spawned
`node --experimental-strip-types mcp-audit-server/src/index.ts <root>`.

| Check | Result |
|---|---|
| `listTools` | `scan_env_secrets` `{readOnlyHint: true}`, `audit_wcag_route` `{readOnlyHint: true, openWorldHint: false}`, `propose_a11y_patch` `{readOnlyHint: false, destructiveHint: false, idempotentHint: true}` |
| Repo `scan_env_secrets .` / `src` | 92 files, 0 findings / 29 files, 0 findings |
| `audit_wcag_route http://localhost:5175/` (production preview, real API) | 0 violations |
| `audit_wcag_route https://example.com/` | `isError: true`, host not allowed, no browser opened |
| `propose_a11y_patch ../outside.tsx` | `isError: true`, outside the project root |
| Fixture `scan_env_secrets .` | `isError: true`: `.env:1 [env-not-ignored]`, `src/config.ts:1 [aws-access-key]`; the key is not in the response |
| Fixture page `audit_wcag_route` | `isError: true`, 4 violations: `skipped-heading-level`, `unnamed-control`, `unlabelled-field`, `missing-h1` |
| Fixture `propose_a11y_patch src/Share.tsx` | diff with both buttons fixed, the file rewritten, `icon-button-no-label` listed for a human; `git apply --check` accepts the diff |
| stderr | only the start line, in both runs; stdout carried JSON-RPC alone |

### Deviations and known limits

- **`ariaSnapshot()` instead of `page.accessibility.snapshot()`**
  (slide 31): the latter was removed from Playwright. The YAML is parsed
  by `findAriaViolations`, a pure function with its own tests.
- **One shared module for both surfaces.** The server and the agent call
  `operations.ts`; the agent's `propose_a11y_patch` throws on a refused
  path so a refusal cannot look like a finished write.
- **The patch proposer fixes only `type="button"`.** Labels and element
  changes need wording or design decisions, so they are reported in
  `manual`, not guessed.
- **AI Failure 06 (HW 2).** The first CI run of PR #2 failed because the
  workflow installed Chromium after the Vitest step that now needs it;
  fixed in `eedb626`, logged in `docs/AI_FAILURE_AUDIT.md`.
- **A real model run was not made.** The agent is tested with the AI SDK
  mock model; `QA_AGENT_MODEL` needs a gateway key the repo does not hold.

## Bonus A4: security, magic-byte sniffing and INP hardening

Branch `a4/hardening`, rules in `docs/project-rules.md` section 11. Local
stack: production build served by Express (`SERVE_CLIENT=true`, port
3012) with the env-built CSP, MongoDB replica set, soketi, RustFS and the
Auth Emulator.

### Security headers and CSP

| Check | Result |
|---|---|
| Live headers on `/` | CSP `default-src 'self'`, no inline script, `object-src 'none'`, `frame-ancestors 'none'`; HSTS 2 years with preload; nosniff; `strict-origin-when-cross-origin` |
| Browser walk under the CSP: feed, sign-up in the dialog, presigned PNG upload, the new image shown, tracker, a Sentry event (local DSN catcher) | all pass, **0 CSP violations**, no iframe |
| CORS preflight from an origin outside the allowlist | no `Access-Control-Allow-Origin` (Vitest) |

The first walk reported one `script-src eval` violation: Zod 4 probes
`new Function` for its JIT. It is caught, so nothing broke, but a strict
CSP reports it; `src/lib/zod-config.ts` sets `jitless` as the client's
first import (a `z.config` call in the body of `main.tsx` ran too late:
imported modules evaluate first).

### Magic bytes on presigned uploads (RustFS)

| Case | Answer |
|---|---|
| Real PNG | 201 |
| HTML bytes PUT with a signed `image/png` type | 422, object deleted (`GET` 404 afterwards) |
| Object never uploaded | 422 `Uploaded file not found` |
| Another user's object | 403 |
| 200 kB object, `readHead(key, 12)` | 12 bytes, `image/png` |
| Empty object | no bytes, no type: 422 |

### WCAG 2.2 AA

| Check | Result |
|---|---|
| axe 4.14.1 (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`, best practices), light and dark, 375 and 1350 px, feed and tracker | 0 violations in all 8 runs (39 / 36 passes) |
| Controls under 44 x 44 px, same 8 runs | none |
| Tab walk | every control reached (feed 16 of 16, tracker 3 of 3), each with a visible `:focus-visible` outline of 3 px, light and dark |
| Sign-in dialog | `:modal`; Tab cycles inside it (and through the browser UI, as native modal dialogs do), never reaches the page; axe 0; Escape closes it and focus returns to "Đăng nhập" |

### INP

The app streams no AI tokens, and XHR fires upload `progress` about every
50 ms, so no update needs batching; none was added. Measured with the
Event Timing API at 4x CPU throttling, 375 px: the slowest real
interaction was **80 ms** (the click that opens the dialog); typing in the
dialog stayed at 16-24 ms, under the 200 ms "good" INP limit. The probe was
checked with a deliberately blocking 120 ms click handler, which it
reported as 136 ms. A first run reported no interaction at all because
the nav links reload the page and drop the observer; that number was not
used.

### Known limits

- Checked against RustFS, not R2. Both are S3-compatible (`NoSuchKey`,
  `InvalidRange`, ranged `GetObject`); the deployed check is part of
  H3.10.
- On the local database the seed posts point at `http://localhost:5175`
  (seeded by an earlier run; the seed is idempotent), so on port 3012 the
  CSP blocks those three seed images. On Render the first seed uses the
  service's own origin, which `'self'` allows.

## Bonus A1: optimistic UI, idempotency and offline queue

Branch `a1/optimistic-idempotency`, rules in `docs/project-rules.md`
section 11. Real stack: production build on the Vite preview (5175), API
(3002), MongoDB replica set, soketi, RustFS and the Auth Emulator; one
browser context with two tabs signed in as the same user.

### Real stack

| Check | Result |
|---|---|
| Publish online, two tabs | the post shows once in each tab, the pending card is gone; one POST, 201 |
| DevTools offline (`context.setOffline(true)`), publish | a "Chờ đồng bộ" card and the status line, no alert; 1 item in IndexedDB `lab6-offline/uploads` |
| Back online | both tabs got the `online` event and flushed the same IndexedDB queue: tab A 201, tab B 200 (idempotent repeat); the post once in each tab, IndexedDB empty, one document |
| Lost 201: the same request sent twice to the API | 201, then 200 with the same `_id` |
| Five copies of one request at once | statuses 200 x4 and 201, one distinct `_id`, one document |

The two-tab flush was not planned as a test: it shows the server
idempotency doing its job, since each tab flushes on its own and only the
`clientRequestId` keeps the post single. Probe posts were deleted.

### Tests

- Vitest 181 passed; Playwright 15 passed, including
  `tests/e2e/offline-queue.spec.ts` (IndexedDB queue across a reload,
  flushed once by the browser's own `online` event; a double submit sends
  one request).
- Red checks for the e2e were kept short (one per spec): a build with an
  in-memory queue fails the reload test; a build with every submit guard
  removed fails the double submit test.

### Defects found and fixed while building A1 (not merged code)

- A flush replaced the queue state with an older `list()` snapshot and
  wiped an item queued meanwhile; state is now merged by id.
- An `online` event during a running flush was dropped; the flush now
  runs once more (red test `dde1c48`, fix `2419993`).
- The first double submit e2e used a coordinate double click, which missed
  the button once the progress bar pushed it down, so it passed with every
  guard removed. The strict version (two clicks on the element in one
  task) was red on the code: React re-renders a microtask after the click,
  so the disabled button came too late. A ref now blocks the second submit
  (`7d3f4fc`).

### Known limits

- The queue is per browser profile, not synced across devices.
- Where IndexedDB is missing the queue lives in memory and is lost on
  reload (the card still shows until then).

## Bonus A2: polyglot moderation (PostgreSQL + MongoDB)

Branch `a2/polyglot-db`, rules in `docs/project-rules.md` section 11.
Real stack: production build on the Vite preview (5175), API (3002),
MongoDB replica set, PostgreSQL 17 (Docker, 5434), soketi, RustFS and the
Auth Emulator. Two browser contexts, two accounts registered through the
UI; a pusher-js client on soketi recorded the `posts` channel.

### Schema

`prisma migrate deploy` on an empty database: tables `users`, `roles`,
`user_roles`, `moderation_audit`; indexes include `user_roles_role_id_idx`
and `moderation_audit_target_id_action_timestamp_idx`; roles `member`,
`moderator`, `admin`. `TRUNCATE moderation_audit` is refused by the
trigger ("append-only (TRUNCATE refused)").

### Real stack

| Check | Result |
|---|---|
| Moderator account before any grant | 0 "Gỡ bài" buttons (member) |
| `npm run rbac:grant -- <email> moderator` | "Granted moderator to ..."; after a reload, one button per post (5) |
| The fan publishes from the UI | the `posts/inserted` delta carries the same `clientRequestId` as the request body (AI Failure 09 fixed) |
| The fan calls `DELETE /api/v2/posts/:id` with its own token | 403 |
| The fan reads the audit listing | 403 |
| Moderator: open the dialog, Escape | the dialog closes, focus is back on the "Gỡ bài" button |
| Moderator removes with the reason `Ảnh không liên quan'); DROP TABLE users; --` | the post leaves both tabs; one `posts/removed { _id }` delta; MongoDB count 0 |
| Audit listing for that post | one `remove_post` row, the reason stored as plain text, snapshot caption matches; the `users` table is intact |
| `UPDATE moderation_audit ...` in psql | refused: "moderation_audit is append-only (UPDATE refused)" |

### Tests

- Vitest 216 passed, including `server/rbac/rbac.test.ts` (6),
  `server/moderation/audit.test.ts` (7) and
  `server/moderation/moderation-api.test.ts` (14): a failed MongoDB delete
  leaves no audit row, an unreachable PostgreSQL deletes nothing, two
  moderators racing give 200 and 404 with one row.
- Playwright 16 passed, including `tests/e2e/moderation.spec.ts` (red
  check: a non-modal dialog fails it).
- `scan_env_secrets .`: 155 files, 0 findings. `audit_wcag_route`: 0
  violations on `/` and `/?view=tracker`.

### Known limits

- The Redis rate limiter (optional on the slide) is not built; one
  instance runs, see `docs/project-rules.md` section 11.
- The audit index test turns sequential scans off: on a small table the
  planner prefers a scan, so it shows the index serves the query, not that
  the planner picks it today.
- Tests write fresh rows into the development PostgreSQL (unique ids,
  nothing deleted); audit rows cannot be deleted by design.
- After a removal the focus goes to the page, since the post and its
  button are gone.
- A role change shows in the UI after the next page load; the server
  checks the role on every request.

## Bonus A3: Streamable HTTP MCP PR reviewer

Branch `a3/mcp-http-reviewer`, rules in `docs/project-rules.md` section
11. Live on PR #7 with my `GEMINI_API_KEY` repository secret (model
`gemini-flash-latest`, API `v1beta`).

### Endpoint

| Check | Result |
|---|---|
| `server.address()` of `startAuditHttpServer` | `127.0.0.1` |
| `npm run mcp:http`, POST `localhost:3921/mcp` without `Origin` | 403 |
| The same port on the machine's LAN address | no answer (not listening there) |
| Vitest `http.test.ts` | 403 no Origin, 403 `http://evil.test` and `http://127.0.0.1.evil.test`, 403 Host `evil.test` with an allowed Origin, 400 `MCP-Protocol-Version: 1999-01-01`, 404 other path, 405 GET / DELETE; an allowed v2 client lists the tools and gets the `isError` scan result without the key value |
| CI wait loop in `pr-review.yml` | waits for the 403 to an Origin-less POST before the review |

### Live review on PR #7

| Run | Result |
|---|---|
| Before the key was set | "GEMINI_API_KEY is not set (fork PR or missing secret): review skipped."; no comment |
| First run with the key | failed: model not found on the SDK's default API version (AI Failure 10) |
| After `4e4db4e` | 5 tool calls, comment posted by `github-actions[bot]`; `measure_web_vitals` on `/` timed out on the disabled publish button, and the model named that cause itself (AI Failure 11) |
| After `f9acbcf` | 5 calls all `ok`: 156 files no secrets; 0 WCAG violations on `/` and `/?view=tracker`; `/` LCP 156 ms, CLS 0, interaction "Thích" 16 ms; tracker LCP 140 ms, CLS 0. The same comment was updated (one bot comment on the PR) |

The bot's comment also raised two points that were checked and not
changed: `--edit-last` edits only the last comment of
`github-actions[bot]`, and only this workflow comments as that user; the
prompt already says "(first 60000 characters)" when the diff is cut.

### Tests

- Vitest: MCP server 49 (HTTP 7, web vitals 5), reviewer 8.
- `npm run typecheck`, `npm run lint` clean; Playwright unchanged.

### Guardrails and limits

- `pull_request` only, fork PRs skipped; token `contents: read`,
  `pull-requests: write`. The bot has no way to push or merge.
- Branch protection on `main` (required review, no bypass) is a setting
  I turn on in GitHub myself; it is not in the repo.
- The INP value is one scripted click, not field INP.
- The review costs one model call per turn (at most 8) on every push to a
  same-repo PR.

## Capstone: S3T Pulse (slides 40-44)

Branch `capstone/s3t-pulse`, PR #8, folder `s3t-pulse-capstone/`. Measured
on 2026-12-22 on the production build (`vite preview`, port 5176) with the
API on 3012 against the Lab 6 MongoDB replica set (database `s3tpulse`),
soketi, RustFS and the Auth Emulator. Test users were created on the
emulator for the run; their passwords were generated and not stored.

### Quality gates

| Gate | Result |
|---|---|
| `npm run typecheck`, `npm run lint` | clean |
| Vitest | web 59, API 25, mcp-audit 55: all pass |
| `npm run e2e` (Playwright 1.66.0 + axe 4.14, build) | 15 / 15 |
| CI `capstone.yml` on PR #8 | green |
| `scan_env_secrets` on `.` (root MCP server) | 263 files, 0 findings |
| `audit_wcag_route` on `/`, `/tracker`, `/dossier/x`, `/no-such-page` | 0 violations each |
| `measure_web_vitals` on `/tracker` | LCP 196 ms, CLS 0.002, click on "Post reaction" 16 ms |
| `dist/` | no S3 key or secret, Pusher secret or MongoDB URI (`grep -F` on the `.env` values), no `AKIA` |

### Real stack (script in the scratchpad, JSON kept in `evidence/capstone`)

| Check | Result |
|---|---|
| Writes without a token / with a forged token (petition, reaction, media sign) | 401 / 401 each |
| Petition race, same user, 6 parallel POSTs | one 201, five 200 `ALREADY` |
| Petition race, 10 users in parallel (after the above) | ten 201; `petitionCount` 0 to 11 in MongoDB, 11 signature documents |
| Two tabs, A signs through the UI | A's button turns "Signed"; B shows the new count from the Pusher delta with no extra API call (B's only API request was the initial `GET /api/reels`) |
| Reaction with a 64 x 64 PNG made in the browser | `POST /api/media/sign` 38-byte body, then one PUT straight to `localhost:9000`, then `POST /api/reactions` 243 bytes: no image through the API; tab B shows the post and the photo (natural width 64) once, tab A once (own post and its delta merged by `_id`) |
| HTML uploaded as `image/png` through a signed URL | PUT 200, then `POST /api/reactions` 422 "Uploaded file is not a JPEG, PNG or WebP image"; the object is gone (GET 404) |
| Reaction pointing at another user's object | 403 |
| New match inserted in MongoDB | open tracker went from "4 consecutive losses" to "5 consecutive losses" and the table caption to the new matchday through the Change Stream, no reload |
| WebMCP with an agent stand-in | four tools, `readOnlyHint` true for the two reads; `sign_petition` opened the consent dialog; Deny: rejected, count unchanged; Allow: `SIGNED`, count +1 |
| WebSockets | one per tab across route changes (after AI Failure 12) |
| Reels | four 360 x 640 clips, 240 frames over 3.983 s (60.01 fps from the WebM block timecodes); the three in view play muted, the fourth is paused until scrolled to |
| Console | no errors in any tab |

### axe-core 4.14 (WCAG 2.0-2.2 A + AA and best-practice)

| Width | Route | Light | Dark | Horizontal overflow |
|---|---|---|---|---|
| 375 px | `/` | 0 violations, 40 passes | 0 / 40 | 0 |
| 375 px | `/dossier/:id` | 0 / 40 | 0 / 40 | 0 |
| 375 px | `/tracker` | 0 / 45 | 0 / 45 | 0 |
| 1350 px | the same three routes | 0 violations each | 0 each | 0 |

The one "incomplete" item is `video-caption` on the four reels: axe cannot
tell whether a video has audio. The clips are generated frames with no
audio track, so captions (WCAG 1.2.2) do not apply.

### Lighthouse 12.8.2 (navigation, fresh profile per run, Chrome 159)

Before the fixes for AI Failures 13 and 14:

| Preset | Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| Mobile | 1 | 96 | 100 | 100 | 91 | 2.1 s | 0 | 150 ms |
| Mobile | 2 | 95 | 100 | 100 | 91 | 2.1 s | 0.106 | 30 ms |
| Mobile | 3 | 95 | 100 | 100 | 91 | 2.1 s | 0.106 | 40 ms |
| Desktop | 1-3 | 77 | 100 | 100 | 91 | 0.5 s | 0.628 | 0 ms |

After `84acc37`, `76ad981`, `8101ccf`:

| Preset | Run | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| Mobile | 1 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 30 ms |
| Mobile | 2 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 30 ms |
| Mobile | 3 | 98 | 100 | 100 | 100 | 2.1 s | 0 | 30 ms |
| Desktop | 1 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |
| Desktop | 2 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |
| Desktop | 3 | 100 | 100 | 100 | 100 | 0.5 s | 0 | 0 ms |

An intermediate set after `84acc37` alone gave desktop CLS 0.053 (3 of 3)
and one mobile outlier at TBT 710 ms / Performance 81 (first run of that
set); it is recorded here and not used as a result.

### Deviations and known limits

- **Live staging now deployed.** The local results above remain local;
  the separate production checks are recorded below. Sentry has a DSN in
  the deployed client, but a received test event has not been verified.
- **The capstone CI is `.github/workflows/capstone.yml`** at the repository
  root, not the slide's nested `ci.yml`: GitHub reads workflows only from
  the root.
- **The JS bundle is 605 kB (184 kB gzip)**, over Vite's 500 kB warning;
  Firebase Auth and pusher-js are most of it. Lighthouse still scores 98 /
  100, so it was not split.
- **E2E stubs the API and the Auth Emulator in the browser;** the real
  stack is covered by the table above, not by CI.

### Live staging on Render (2026-12-24, C4.6)

| Service | Public URL | Configuration |
|---|---|---|
| Static Site | https://webdev-lab06-capstone.onrender.com | `s3t-pulse-capstone/`, `npm ci && npm run build`, publish `apps/web/dist`, rewrite `/*` to `/index.html` |
| API Web Service | https://webdev-lab06-capstone-api.onrender.com | `s3t-pulse-capstone/`, `npm ci`, `npm run api`, health `/api/health`, Node 22 |

The API uses a separate `s3tpulse` database in the Atlas cluster shared
with Homework. The two services use the existing Pusher, Firebase and
Supabase Storage projects. No production credential is in the repository.
`webdev-lab06-capstone.onrender.com` is in Firebase Auth's authorized
domains. The client uses the API origin through `VITE_API_URL`; API CORS
allows that Static Site origin.

| Production check | Observed result |
|---|---|
| Render deploys | API and Static Site both `Live`, commit `7d14917`; rewrite rule saved |
| `GET /api/health`, `/api/reels`, `/api/matches`, `/api/reactions` | 200; health `{"status":"ok"}`, 4 reels, 8 matches, 3 reactions |
| No-token `POST` to petition, reactions and media sign | 401 for all three |
| Direct navigation to `/`, `/tracker`, `/dossier/:id` | 200; each route has its expected single main heading; `/tracker` and dossier also survive direct reload |
| Tracker data | Four consecutive losses, 7th of 8, one point from safety |
| axe-core 4.14.1 on three routes at 375 and 1350 px | Zero violations in all six runs |
| Browser console and horizontal overflow in those six runs | Zero console/page errors; zero positive horizontal overflow |
| Screenshots and machine-readable results | `evidence/capstone/live-{reels,tracker,dossier}-{375,1350}.png`, `live-verification.json` (local, git-ignored) |

The live checks above are read-only except the three requests that must
return 401. A signed-in production petition, photo upload, fan reaction,
two-tab Pusher delta, received Sentry event and live Lighthouse run have
not yet been observed. Their local-stack tests and prior local Lighthouse
measurements above do not establish those production outcomes.

## HW 3: Production verification (Render, H3.10)

Measured on 2026-12-24 against the live deployment at
`https://webdev-lab06.onrender.com` (Render Web Service, MongoDB Atlas M0,
Neon PostgreSQL 17, Pusher Channels `ap1`, Firebase Authentication, Supabase
Storage S3-compatible bucket `lab6-evidence`, Sentry).

| Check | Result |
|---|---|
| `GET /api/health` | `200 OK`, `{"status":"ok"}` |
| `GET /api/v2/posts` & `GET /api/v2/mandan/matches` | `200 OK`, seeded 3 posts and Man Dan FC matchdays |
| `POST /api/v2/media/sign` & `POST /api/v2/posts` (no token / forged token) | `401` |
| Security headers (`nosniff`, `HSTS`, `Referrer-Policy`, `CSP`) | Present; `img-src` includes `https://vneokfvyjjabbtelgwgc.supabase.co`, `connect-src` includes Pusher `ap1`, Firebase Auth, Supabase S3, and Sentry |
| `/` & `/?view=tracker` at 375 px and 1350 px (Playwright) | 0 horizontal overflow, 1 Pusher WebSocket (`wss://ws-ap1.pusher.com`), 0 console errors, 0 page errors |
| Manual production checks (confirmed by student) | Auth, upload to Supabase Storage, Sentry, and Lighthouse verified on the live URL |
