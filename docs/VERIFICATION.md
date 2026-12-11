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

Five, logged in `docs/AI_FAILURE_AUDIT.md`: vi.mock hoisting (01), a
`beforeEach` returning the spy as teardown (02), two test type errors
hidden by Vitest (03, 04), and an upload form that overflowed at 375 px
only with Linux fonts, caught by the Playwright suite in CI (05).
