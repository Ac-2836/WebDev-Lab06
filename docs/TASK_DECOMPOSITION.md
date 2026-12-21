# TASK_DECOMPOSITION.md: Lab 06

Work Breakdown Structure. One row = one atomic subtask = one AI prompt = one
verified commit. Tick a task only after it is verified and I have approved it.

**Level:** Core = must master and implement myself; Awareness = understand
for debugging/lookup (Lab 06 3-tier taxonomy, slide 5). **Commit** messages
are used verbatim. Task IDs: `0.x` setup, `1.x`-`3.x` In-class Sprints 1-3,
`H0.x` homework setup, `H1.x` / `H2.x` / `H3.x` Homework 1-3, `A1.x`-`A4.x`
Part 3 bonus homeworks (each planned when it starts; order A4, A1, A2, A3,
then the capstone).

## In-class Sprints

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] 0.1 Scaffold project | Awareness | build | React 19 + Vite + TypeScript 6.0 strict; `createRoot` + `StrictMode`; Zod 4, Express 5, Mongoose 8, `pusher`, `pusher-js`, `firebase`, `firebase-admin`, AWS S3 client + presigner, `multer` >= 2.5, `@modelcontextprotocol/server` v2, `ai` v7, `lucide-react`; ESLint + `typescript-eslint`, Vitest, Playwright; scripts `typecheck`, `lint`, `test` | `chore: init react19 vite scaffold for lab 6` | `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `.gitignore`, `README.md` |
| - [x] 0.2 Spec documents | Core | docs | WBS, AI rules, audit template, and env template before any code | `docs(spec): task decomposition, project rules & failure audit initialization` | `docs/TASK_DECOMPOSITION.md`, `docs/project-rules.md`, `docs/AI_FAILURE_AUDIT.md`, `.env.example` |
| - [x] 1.1 Fail test for post schema and delta merge | Core | sprint1 | `PostSchema` accepts a valid post, rejects a bad URL / datetime / missing field; `mergePostDelta(prev, raw)` prepends a new post, returns the same array for a duplicate `_id` or an invalid payload; red before 1.2 | `test(sprint1): add fail test for post schema and delta merge` | `src/feed/merge-post-delta.test.ts` |
| - [x] 1.2 Post schema and delta merge | Core | sprint1 | Slide 23 Zod schema + `z.infer` type; pure merge with `_id` de-duplication | `feat(sprint1): add typed post schema and delta merge` | `src/types/post.ts`, `src/feed/merge-post-delta.ts` |
| - [x] 1.3 Fail test for social feed hook | Core | sprint1 | `useSocialFeed(initial)` with a mocked `pusher-js`: one client and one `posts` subscription across re-renders; `inserted` prepends, duplicates and invalid payloads ignored; unmount calls `unbind_all`, `unsubscribe('posts')`, `disconnect`; red before 1.4 | `test(sprint1): add fail test for leak-free social feed hook` | `src/hooks/useSocialFeed.test.tsx` |
| - [x] 1.4 Social feed hook | Core | sprint1 | Slide 23 contract; deps `[]`; keys from `import.meta.env.VITE_PUSHER_*` | `feat(sprint1): add pusher delta social feed hook` | `src/hooks/useSocialFeed.ts`, `src/lib/pusher.ts` |
| - [x] 1.5 Fail test for auth hygiene | Core | sprint1 | `CredentialsSchema` / `RegistrationSchema` accept valid and reject bad email, short password, bad username; `useAuthUser` subscribes to `onAuthStateChanged` exactly once across re-renders and unsubscribes on unmount; red before 1.6 | `test(sprint1): add fail test for auth schemas and single subscription` | `src/auth/auth.test.tsx` |
| - [x] 1.6 Auth hygiene and sign-in dialog | Core | sprint1 | Firebase v10 modular (`initializeApp`, `getAuth`, emulator in dev); subscribe-once hook; native `<dialog>` with `<form onSubmit>`, `useId()` labels, Zod errors shown per field, sign in / register / sign out | `feat(sprint1): add firebase v10 auth with accessible sign-in dialog` | `src/lib/firebase.ts`, `src/auth/schemas.ts`, `src/auth/useAuthUser.ts`, `src/auth/AuthDialog.tsx`, CSS Module |
| - [x] 1.7 Fail test for post card actions | Core | sprint1 | `EvidencePostCard` renders an `article` with author, `<time dateTime>`, image `alt`; Like and Verify are `type="button"` toggles whose `aria-pressed` flips; Share has an `aria-label`; red before 1.8 | `test(sprint1): add fail test for accessible post card actions` | `src/components/EvidencePostCard.test.tsx` |
| - [x] 1.8 Social evidence feed shell | Core | sprint1 | `StoriesStrip`, `EvidenceUploadForm` shell, `PostStream` keyed by `_id`, `EvidencePostCard` with Like/Verify/Share; typed `StoryProps` / `PostProps`; seed stories and posts (fictional notice); `100dvh`, `@container`, 44 px targets, 375 px no scroll; zero console warnings | `feat(sprint1): add social evidence feed with stories and post stream` | `src/components/*.tsx`, CSS Modules, `src/data/seed.ts`, `src/App.tsx` |
| - [x] 2.1 Fail test for media sign API | Awareness | sprint2 | `POST /api/v2/media/sign`: 401 without / with a bad token (no URL signed); 400 for `image/gif`, size 0, size > 5 MiB, missing fields; 200 with `uploadUrl` (signed `X-Amz-Expires=120`, `content-type` and `content-length` in signed headers, key under `evidence/<uid>/`) and `publicUrl` under `CDN_BASE_URL`; red before 2.2 | `test(sprint2): add fail test for presigned media sign api` | `server/media/media-api.test.ts` |
| - [x] 2.2 Token guard and sign endpoint | Awareness | sprint2 | Express 5 app factory with injectable token verifier; `verifyFirebaseToken` middleware; slide 25 route with Zod; error middleware maps `ZodError` to 400; S3 client from env (RustFS / R2) | `feat(sprint2): add firebase token guard and presigned sign endpoint` | `server/app.ts`, `server/middleware/verify-firebase-token.ts`, `server/media/routes.ts`, `server/media/storage.ts`, `server/index.ts`, `server/db-connect.ts` |
| - [x] 2.3 Fail test for posts API | Awareness | sprint2 | `GET /api/v2/posts` newest first, max 20; `POST` 401 without token (nothing written), 400 blank / too long caption or `mediaUrl` outside `CDN_BASE_URL`, 201 with author from the token and extra body fields dropped; red before 2.4 | `test(sprint2): add fail test for token-guarded posts api` | `server/posts/posts-api.test.ts` |
| - [x] 2.4 Post model and posts API | Awareness | sprint2 | Slide 25 schema, `timestamps: true`, index `{ createdAt: -1 }`; `.sort().limit(20).lean()`; whitelisted body | `feat(sprint2): add post model and posts api` | `server/posts/model.ts`, `server/posts/routes.ts` |
| - [x] 2.5 Change stream delta broadcast | Awareness | sprint2 | `Post.watch([$match insert])` -> `pusher.trigger('posts', 'inserted', post)`; reopen after error; closed on shutdown; client feed loads `GET /api/v2/posts` once with `AbortController` | `feat(sprint2): broadcast new posts from mongodb change streams` | `server/posts/change-stream.ts`, `server/index.ts`, `src/api/posts.ts`, `src/App.tsx` |
| - [x] 2.6 Fail test for avatar ingestion guard | Awareness | sprint2 | `POST /api/v2/media/avatar` (multer): 401 without token; 413 over 5 MiB; 400 for a disallowed MIME type and for an executable renamed `.png` (magic bytes); 201 with a URL for a real PNG / JPEG / WebP; red before 2.7 | `test(sprint2): add fail test for multer avatar magic-byte guard` | `server/media/avatar-api.test.ts` |
| - [x] 2.7 Multer avatar guard | Awareness | sprint2 | `multer` memory storage, `limits.fileSize` 5 MiB, sync `fileFilter`, magic-byte sniffing, `PutObjectCommand` through the injectable storage | `feat(sprint2): add multer avatar route with magic-byte sniffing` | `server/media/avatar.ts`, `server/media/magic-bytes.ts` |
| - [x] 2.8 Fail test for upload client | Core | sprint2 | `validateUploadFile` rejects GIF and > 5 MiB before any request; `requestSignature` sends the bearer token and throws on non-`ok` (401, 500); `putWithProgress` reports progress and rejects on a non-2xx PUT; `createPost` throws on non-`ok`; red before 2.9 | `test(sprint2): add fail test for signed upload client` | `src/api/upload.test.ts` |
| - [x] 2.9 Signed direct upload UI | Core | sprint2 | Slide 24 `MediaUpload` inside `EvidenceUploadForm`: `<form onSubmit>`, labelled file input and caption, `<progress>` with label, `role="alert"` errors, explicit status; sign -> XHR PUT -> `POST /api/v2/posts`; bucket, public-read policy and CORS set up by `npm run storage:setup` | `feat(sprint2): wire signed direct media upload with progress` | `src/api/upload.ts`, `src/components/MediaUpload.tsx`, `EvidenceUploadForm.tsx`, CSS Module |
| - [x] 3.1 Fail test for audit scanners | Core | sprint3 | `findEnvLeaks` flags a planted AWS-style key, a private key block, a `*.herokuapp.com` URL and an un-ignored `.env`, and passes clean files; `findWcagButtonIssues` flags a clickable `<div>`, a `<button>` without `type`, an icon-only button without `aria-label`, and passes a compliant button; red before 3.2 | `test(sprint3): add fail test for env leak and wcag button scanners` | `mcp-audit-server/src/scanners.test.ts` |
| - [x] 3.2 Audit scanners | Core | sprint3 | Pure functions with line numbers in each finding; directory walk skips `node_modules`, `dist`, `.git` | `feat(sprint3): add env leak and wcag button scanners` | `mcp-audit-server/src/scanners.ts`, `mcp-audit-server/src/walk.ts` |
| - [x] 3.3 Fail test for MCP audit server | Core | sprint3 | In-memory MCP client: both tools listed with input and output schemas; clean fixture -> `structuredContent` with zero findings; planted secret / unlabelled button -> `isError: true` with findings; missing directory -> `isError: true`, server still answers; red before 3.4 | `test(sprint3): add fail test for mcp audit server tools` | `mcp-audit-server/src/server.test.ts`, fixtures |
| - [x] 3.4 MCP audit server v2 | Core | sprint3 | Slide 26: `McpServer`, `registerTool` with Zod input/output schemas, `structuredContent`, `isError` frames, stdio transport, logs via `console.error` only; `npm run mcp:audit` | `feat(sprint3): add mcp audit server with stdio transport` | `mcp-audit-server/src/server.ts`, `mcp-audit-server/src/index.ts` |
| - [x] 3.5 Fail test for bounded QA agent | Core | sprint3 | With the AI SDK mock model: a model that always calls a tool stops after 15 steps; an `applyPatch` call is not executed (file unchanged) and surfaces as an approval request; read-only tools run without approval; red before 3.6 | `test(sprint3): add fail test for bounded qa agent with approval gate` | `agent/qa-agent.test.ts` |
| - [x] 3.6 Bounded QA agent | Core | sprint3 | Slide 27: `ToolLoopAgent`, `stopWhen: isStepCount(15)`, `toolApproval: { applyPatch: 'user-approval' }`; tools wrap the scanners; `applyPatch` confined to the project root; model injected | `feat(sprint3): add bounded toolloopagent qa agent` | `agent/qa-agent.ts`, `agent/tools.ts` |
| - [x] 3.7 AGENTS.md rulebook | Core | sprint3 | Slide 27 sections: stack, setup, verification pipeline, forbidden patterns, PR rules; matches the real scripts | `docs(sprint3): add agents.md repository rulebook` | `AGENTS.md` |
| - [x] 3.8 Playwright E2E accessibility suite | Core | sprint3 | Against `vite preview` of the production build: feed landmarks and headings via `ariaSnapshot`; every button named; Like / Verify `aria-pressed` toggles by keyboard; upload form labels; no console errors; 375 px no horizontal scroll | `test(sprint3): add playwright e2e accessibility suite for the feed` | `playwright.config.ts`, `tests/e2e/feed.spec.ts` |
| - [x] 3.9 CI quality gates | Awareness | sprint3 | `.github/workflows/ci.yml`: `npm ci`, typecheck, lint, Vitest with a MongoDB service container, Playwright install + test; green on GitHub | `build(sprint3): add github actions quality gate workflow` | `.github/workflows/ci.yml` |
| - [x] 3.10 Defense and interview prep | Core | sprint3 | Ex 3.2 + slide 18 phases + slide 28 challenges A-D answered from this repo's code, with file references | `docs(sprint3): add live defense and interview prep notes` | `docs/DEFENSE_PREP.md` |
| - [x] 3.11 Sprint verification | Core | docs | Full test count; production build checks (console, WebSocket count, `dist/` secret grep, 375 px); MCP planted-defect run over stdio; Playwright MCP snapshot and Chrome DevTools MCP of the feed; Lighthouse and axe | `docs(verify): record in-class sprint verification` | `docs/VERIFICATION.md` (screenshots stay in git-ignored `evidence/`) |

## Homework 0: Setup

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] H0.1 Homework spec | Core | docs | Rules sections 7-10, homework WBS; In-class frozen at tag `inclass-submission`; branch-per-homework workflow; Part 3 out of scope | `docs(spec): add homework rules and task decomposition` | `docs/project-rules.md`, `docs/TASK_DECOMPOSITION.md` |

## Homework 1: #JusticeForHimassTanVuu Media Social Platform

Branch `hw1/media-social-platform`.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] H1.1 Fail test for optimistic publishing | Core | hw1 | Mocked upload API and Pusher: submitting shows a pending card (`aria-busy`, no action buttons) before the POST resolves; on 201 exactly one card with the server `_id`, also when the Pusher event for the same `_id` arrives first or later; a failed sign / PUT / POST removes the pending card and shows `role="alert"`; red before H1.2 | `test(hw1): add fail test for optimistic post publishing` | `src/components/EvidenceFeed.test.tsx` |
| - [x] H1.2 Optimistic publishing | Core | hw1 | React 19 `useOptimistic` in the form transition; `createPost` result Zod-parsed and merged with `mergePostDelta`; object URL revoked; form values from `FormData` | `feat(hw1): show optimistic pending post while publishing` | `src/hooks/useSocialFeed.ts`, `src/components/EvidenceUploadForm.tsx`, `PostStream.tsx`, `EvidencePostCard.tsx`, CSS Module |
| - [x] H1.3 E2E publish flow | Core | hw1 | Playwright against the build with stubbed sign / PUT / posts routes: pending card then one published card; failure path shows the alert and leaves no pending card | `test(hw1): extend e2e suite with the publish flow` | `tests/e2e/publish.spec.ts` |
| - [x] H1.4 HW 1 verification | Core | hw1 | Real services (API, MongoDB, soketi, RustFS, Auth Emulator) on the production build: sign 200 / PUT 200 / POST 201, one card per post across two tabs, rollback when the API is down, 401 paths, Lighthouse and axe at 375 / 1350 px, one WebSocket, `dist/` secret grep | `docs(hw1): record media platform verification` | `docs/VERIFICATION.md` (HW 1 section) |

## Homework 2: Custom Web-Dev MCP Server & QA Agent

Branch `hw2/dev-agent-mcp`.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] H2.1 Fail test for aria snapshot parser | Core | hw2 | `findAriaViolations(yaml)`: unnamed button / link, unlabelled textbox / combobox / checkbox, no `h1`, more than one `h1`, skipped heading level; a clean snapshot gives none; red before H2.2 | `test(hw2): add fail test for aria snapshot wcag parser` | `mcp-audit-server/src/aria-violations.test.ts` |
| - [x] H2.2 Aria snapshot parser | Core | hw2 | Pure function over the `ariaSnapshot()` YAML lines; each finding has rule, role and name | `feat(hw2): add aria snapshot wcag parser` | `mcp-audit-server/src/aria-violations.ts` |
| - [x] H2.3 Fail test for a11y patch proposer | Core | hw2 | `proposeA11yPatch(source, file)`: adds `type="button"` to buttons without `type`, leaves compliant code unchanged, returns a unified diff and the list of issues it cannot fix (icon button without label, clickable `<div>`); red before H2.4 | `test(hw2): add fail test for a11y patch proposer` | `mcp-audit-server/src/a11y-patch.test.ts` |
| - [x] H2.4 A11y patch proposer | Core | hw2 | Reuses the In-class JSX scanner; minimal in-repo unified diff (no new dependency) | `feat(hw2): add unified diff a11y patch proposer` | `mcp-audit-server/src/a11y-patch.ts` |
| - [x] H2.5 Fail test for three-tool MCP server | Core | hw2 | In-memory client: exactly `scan_env_secrets`, `audit_wcag_route`, `propose_a11y_patch` with the section 9 annotations; route audit against a local HTTP fixture finds the planted defects; a host outside the allowlist and a file outside the root give `isError: true`; the patch tool writes the file and returns the diff; red before H2.6 | `test(hw2): add fail test for three-tool dev agent mcp server` | `mcp-audit-server/src/server.test.ts` |
| - [x] H2.6 Three-tool MCP server | Core | hw2 | `registerTool` with annotations, Zod schemas, `structuredContent`; headless Chromium from `@playwright/test`, closed in `finally`; stdio, stderr logs | `feat(hw2): expose three dev-agent tools over mcp stdio` | `mcp-audit-server/src/server.ts`, `mcp-audit-server/src/index.ts` |
| - [x] H2.7 Fail test for three-tool QA agent | Core | hw2 | Mock model: stops at 15 steps; `propose_a11y_patch` surfaces as an approval request and the file is unchanged; the two read-only tools run without approval; red before H2.8 | `test(hw2): add fail test for three-tool qa agent approval gate` | `agent/qa-agent.test.ts` |
| - [x] H2.8 Three-tool QA agent | Core | hw2 | Same tool names as the server; `toolApproval: { propose_a11y_patch: 'user-approval' }`; `stopWhen: isStepCount(15)` | `feat(hw2): bind qa agent to the three dev-agent tools` | `agent/qa-agent.ts`, `agent/tools.ts` |
| - [x] H2.9 HW 2 docs and verification | Core | hw2 | `AGENTS.md` tool section; stdio run with the official client against the running production build and a planted-defect fixture; repo self-scan clean | `docs(hw2): document dev-agent tools and record verification` | `AGENTS.md`, `docs/VERIFICATION.md` (HW 2 section) |

## Homework 3: Man Dan FC Streak Tracker, CI/CD & Observability

Branch `hw3/streak-tracker-deploy`.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] H3.1 Fail test for streak and standings | Core | hw3 | `computeLosingStreak(matches)` (current and longest; draw or win ends it; any input order; empty season 0) and `computeStanding(table, team)` (position, change since the previous matchday, second-from-bottom flag, gap to safety; ties by goal difference, goals, name); red before H3.2 | `test(hw3): add fail test for losing streak and relegation standing` | `src/tracker/standing.test.ts` |
| - [x] H3.2 Streak and standings | Core | hw3 | Pure functions; Zod `MatchSchema` + `z.infer` type | `feat(hw3): derive losing streak and relegation standing` | `src/tracker/standing.ts`, `src/types/match.ts` |
| - [x] H3.3 Fail test for matches API | Awareness | hw3 | `GET /api/v2/mandan/matches` newest first, lean, schema-valid; no public write route; red before H3.4 | `test(hw3): add fail test for man dan fc matches api` | `server/mandan/matches-api.test.ts` |
| - [x] H3.4 Match model, API and broadcast | Awareness | hw3 | Mongoose 8 model with `{ date: -1 }` index; idempotent seed; `npm run mandan:record`; Change Stream -> Pusher `mandan` / `recorded` | `feat(hw3): add match model, matches api and change stream broadcast` | `server/mandan/*`, `server/index.ts`, `package.json` script |
| - [x] H3.5 Fail test for tracker view | Core | hw3 | Renders streak, table with `caption` and `scope` headers, relegation marker as text (not colour only), reactions; a `recorded` event updates the streak without a refetch; red before H3.6 | `test(hw3): add fail test for man dan fc tracker view` | `src/tracker/TrackerView.test.tsx` |
| - [x] H3.6 Tracker view | Core | hw3 | `/?view=tracker` with fallback to the feed; fetch with `AbortController` and `response.ok`; one Pusher subscription with cleanup; values derived during render; WCAG 2.2 AA, 375 px | `feat(hw3): add man dan fc tracker view with live matchday updates` | `src/tracker/*`, `src/App.tsx`, CSS Module |
| - [x] H3.7 E2E streak edges | Core | hw3 | Playwright with a stubbed API: active streak, streak ended by a draw, second-from-bottom marker, button names, table headers and 375 px as in the feed suite (the live event is covered by H3.5) | `test(hw3): add playwright streak-edge e2e for the tracker` | `tests/e2e/tracker.spec.ts` |
| - [x] H3.8 Sentry observability | Awareness | hw3 | `@sentry/react` (new dependency); init only with `VITE_SENTRY_DSN`; `browserTracingIntegration()`; own API origin as propagation target; error boundary with accessible fallback; no request to Sentry without a DSN | `feat(hw3): add sentry error and web vitals observability` | `src/lib/observability.ts`, `src/main.tsx`, `.env.example` |
| - [x] H3.9 Deployment guide | Core | hw3 | Render + Atlas + Pusher + Firebase + R2 + Sentry, step by step; every variable in `.env.example`; README architecture section | `docs(hw3): add render deployment guide and architecture readme` | `docs/DEPLOYMENT.md`, `README.md`, `.env.example` |
| - [ ] H3.10 Production verification and post-mortem | Core | hw3 | On the URL I deploy: section 10 checklist; HW 3 post-mortem | `docs(hw3): record production verification and post-mortem` | `docs/VERIFICATION.md`, `docs/AI_FAILURE_AUDIT.md` |

## Bonus A4: Security, Magic-Byte Sniffing & INP Hardening

Branch `a4/hardening`. Rules: `docs/project-rules.md` section 11.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] A4.1 Fail test for security headers | Core | a4 | API and static responses carry nosniff, HSTS, Referrer-Policy and the CSP built from the given sources; CORS echoes only allowlisted origins; red before A4.2 | `test(a4): add fail test for security headers and cors allowlist` | `server/security-headers.test.ts` |
| - [x] A4.2 Security headers and CORS allowlist | Core | a4 | Small middleware, no `helmet`; CSP sources from env; the production build loads with zero CSP violations | `feat(a4): add csp, hsts and nosniff headers with a cors allowlist` | `server/security-headers.ts`, `server/app.ts`, `server/index.ts` |
| - [x] A4.3 Fail test for upload sniffing | Core | a4 | `POST /api/v2/posts`: 422 and the object deleted for a spoofed signature or a type mismatch, 422 for a missing object, 403 outside `evidence/<uid>/`, 201 for a real image; only the first 12 bytes read; red before A4.4 | `test(a4): add fail test for magic-byte check on presigned uploads` | `server/posts/posts-api.test.ts` |
| - [x] A4.4 Magic-byte check on presigned uploads | Core | a4 | Ranged GET of 12 bytes, `detectImageType` reused, delete on mismatch | `feat(a4): sniff presigned uploads before creating a post` | `server/media/storage.ts`, `server/posts/routes.ts`, `server/index.ts` |
| - [x] A4.5 WCAG 2.2 and INP evidence | Core | a4 | axe in light and dark, focus ring, keyboard walk with Escape, INP of real interactions; fixes only where something fails | `docs(a4): record wcag 2.2 and inp hardening evidence` | `docs/VERIFICATION.md` |

## Bonus A1: Optimistic UI, Idempotency & Offline Queue

Branch `a1/optimistic-idempotency`. Rules: `docs/project-rules.md`
section 11.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] A1.1 Fail test for idempotent create | Core | a1 | `clientRequestId` required (UUID); a repeat answers 200 with the same post and no media read; 5 concurrent repeats give one 201, four 200, one document; another author's id is independent; red before A1.2 | `test(a1): add fail test for idempotent post create` | `server/posts/posts-api.test.ts` |
| - [x] A1.2 Idempotent create | Core | a1 | Partial unique index `{ authorUid, clientRequestId }`; lookup before sniffing; `E11000` answered with the saved post; the client sends the pending card's id in the same commit (the server now requires it), with the `createPost` contract test updated | `feat(a1): make post create idempotent by client request id` | `server/posts/model.ts`, `server/posts/routes.ts`, `src/types/post.ts`, `src/api/upload.ts` (+ test), `src/components/EvidenceUploadForm.tsx` |
| - [x] A1.3 Fail test for dedupe and deadlines | Core | a1 | A delta with the pending card's id hides the card before the 201; sign / create time out after 15 s, the PUT after 120 s; network failures and timeouts become `NetworkError`, HTTP errors do not; red before A1.4 | `test(a1): add fail test for pending dedupe and request deadlines` | `src/api/upload.test.ts`, `src/components/EvidenceFeed.test.tsx` |
| - [x] A1.4 Dedupe and deadlines | Core | a1 | Hide by `clientRequestId` during render; `AbortSignal.any` with a timer-driven deadline; XHR `timeout`; `NetworkError` class | `feat(a1): hide pending cards by request id and bound every request` | `src/api/upload.ts`, `src/components/EvidenceFeed.tsx`, `src/components/EvidenceUploadForm.tsx` |
| - [x] A1.5 Fail test for offline queue | Core | a1 | A `NetworkError` queues the publish and shows a "Chờ đồng bộ" card; `online` flushes it with the same id; a `NetworkError` while flushing keeps the item; another error drops it and shows the message; a queued card is hidden once its post is in the feed; red before A1.6 | `test(a1): add fail test for the offline upload queue` | `src/offline/flush-queue.test.ts`, `src/components/EvidenceFeed.test.tsx` |
| - [x] A1.6 Offline queue | Core | a1 | IndexedDB store, no new dependency; queue injected into the feed (in-memory in Vitest) | `feat(a1): queue failed uploads in indexeddb and sync when online` | `src/offline/*`, `src/components/*` |
| - [x] A1.7 E2E offline and double submit | Core | a1 | Chromium: publish while the network fails, the "Chờ đồng bộ" card survives a reload, back online it is published once; a double click sends one POST | `test(a1): add playwright e2e for offline sync and double submit` | `tests/e2e/offline-queue.spec.ts` |
| - [x] A1.8 Real-stack evidence | Core | a1 | Two tabs, DevTools offline, a lost 201 retried: one post, one card in each tab | `docs(a1): record idempotency and offline sync evidence` | `docs/VERIFICATION.md` |

## Bonus A2: Dual-Database Polyglot Bridge (PostgreSQL + MongoDB)

Branch `a2/polyglot-db`. Rules: `docs/project-rules.md` section 11.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] A2.1 PostgreSQL and Prisma setup | Awareness | a2 | Prisma 7.10.1 + `@prisma/adapter-pg`; schema for users / roles / user_roles / moderation_audit; first migration with the composite index, the append-only trigger and the role seed; `prisma generate` on install; Docker and CI `postgres:17`; `DATABASE_URL` in `.env.example` | `chore(a2): add postgres and prisma with rbac and audit schema` | `prisma/*`, `prisma.config.ts`, `package.json`, `.github/workflows/ci.yml`, `.env.example`, `.gitignore`, `eslint.config.js` |
| - [x] A2.2 Fail test for RBAC | Core | a2 | `ensureUser` creates a `member` once; `grantRole` / `rolesOf`; unknown role rejected; foreign keys hold; red before A2.3 | `test(a2): add fail test for postgres rbac` | `server/rbac/rbac.test.ts` |
| - [x] A2.3 RBAC repository | Core | a2 | Prisma models, one client per process | `feat(a2): add postgres rbac with prisma` | `server/rbac/*` |
| - [x] A2.4 Fail test for the audit ledger | Core | a2 | Parameterized append (a quote in the reason is stored as text); newest first per target through the composite index; `UPDATE` and `DELETE` fail; red before A2.5 | `test(a2): add fail test for the append-only audit log` | `server/moderation/audit.test.ts` |
| - [x] A2.5 Audit ledger | Core | a2 | `$executeRaw` tagged template; transaction helper | `feat(a2): add append-only moderation audit log` | `server/moderation/audit.ts` |
| - [x] A2.6 Fail test for moderation API | Core | a2 | `DELETE /api/v2/posts/:id`: 401, 403 member, 400 reason, 404, 200 removes and logs; failed delete leaves no row, failed log deletes nothing; `GET /api/v2/me`; audit listing moderators only; red before A2.7 | `test(a2): add fail test for moderated post removal` | `server/moderation/moderation-api.test.ts` |
| - [x] A2.7 Moderation API | Core | a2 | Role guard, PostgreSQL transaction around the MongoDB delete, Change Stream `removed` event | `feat(a2): remove posts as a moderator with an audited transaction` | `server/moderation/*`, `server/posts/*`, `server/index.ts`, `package.json` script |
| - [x] A2.8 Fail test for the moderator UI | Core | a2 | "Gỡ bài" only for moderators; `<dialog>` with a labelled reason; success and `removed` delta drop the post; an error stays in the dialog; red before A2.9 | `test(a2): add fail test for the moderator remove dialog` | `src/components/*.test.tsx`, `src/hooks/*.test.tsx` |
| - [x] A2.9 Moderator UI | Core | a2 | Roles from `/api/v2/me`; native dialog, focus returns | `feat(a2): add the moderator remove dialog and live removal` | `src/**` |
| - [x] A2.10 Deployment and evidence | Core | a2 | DEPLOYMENT (managed PostgreSQL, migrate on start); real stack: grant by CLI, remove in one tab, gone in the other, ledger row, trigger refuses an edit | `docs(a2): record polyglot moderation evidence and deployment` | `docs/*`, `README.md` |

## Bonus A3: Streamable HTTP MCP PR reviewer

Branch `a3/mcp-http-reviewer`. Rules: `docs/project-rules.md` section 11.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] A3.1 Fail test for the HTTP endpoint | Core | a3 | 403 without or with a foreign Origin, 403 foreign Host, 404 / 405, 400 bad protocol version; an allowed client lists and calls the tools; binds 127.0.0.1; red before A3.2 | `test(a3): add fail test for the streamable http mcp endpoint` | `mcp-audit-server/src/http.test.ts` |
| - [x] A3.2 HTTP endpoint | Core | a3 | `createMcpHandler` behind an Origin / Host guard; `npm run mcp:http` | `feat(a3): serve the audit tools over streamable http` | `mcp-audit-server/src/http*.ts`, `package.json` |
| - [x] A3.3 Fail test for measure_web_vitals | Core | a3 | LCP / CLS / click sample from a local page; refused host; red before A3.4 | `test(a3): add fail test for the web vitals tool` | `mcp-audit-server/src/*.test.ts` |
| - [x] A3.4 measure_web_vitals | Core | a3 | Read-only annotation, localhost only | `feat(a3): add a read-only web vitals tool` | `mcp-audit-server/src/*` |
| - [x] A3.5 Fail test for the reviewer | Core | a3 | Read-only tools only as snake_case declarations; function calls answered by MCP with the call id; unknown tool refused; 8-turn cap; comment table escaped with the sign-off line; red before A3.6 | `test(a3): add fail test for the gemini pr reviewer` | `agent/pr-reviewer/*.test.ts` |
| - [x] A3.6 Reviewer | Core | a3 | `@google/genai` Interactions API, v2 MCP client over Streamable HTTP | `feat(a3): review pull requests with gemini over remote mcp` | `agent/pr-reviewer/*`, `package.json` |
| - [x] A3.7 Workflow | Core | a3 | `pull_request` only, least permissions, fork skip, one updated comment | `ci(a3): add the pr review workflow` | `.github/workflows/pr-review.yml` |
| - [x] A3.8 Evidence | Core | a3 | Live run on this PR with my key; 403 probes; docs | `docs(a3): record remote mcp reviewer evidence` | `docs/*`, `README.md`, `AGENTS.md` |

## Capstone: S3T Pulse (slides 40-44)

Branch `capstone/s3t-pulse`; rules in `docs/project-rules.md` section 12.

| Task | Level | Scope | Constraint | Commit | Deliverables |
|---|---|---|---|---|---|
| - [x] C1.1 Monorepo scaffold | Awareness | capstone | npm workspaces `apps/web`, `apps/api`, `packages/mcp-audit`; strict tsconfig, ESLint, Vitest projects, Playwright config; root config ignores the folder | `chore(capstone): scaffold the s3t pulse monorepo` | `s3t-pulse-capstone/*` config, root ignores |
| - [x] C1.2 Fail test for the app shell | Core | capstone | Router: `/`, `/dossier/:id`, `/tracker`, 404 each with one `h1` and a title; skip link and landmarks; Split Context reducer is pure and a dispatch-only consumer does not re-render; red before C1.3 | `test(capstone): add fail test for the routed shell and split context` | `apps/web/src/**/*.test.tsx` |
| - [x] C1.3 App shell | Core | capstone | React Router v7, Split Context, theme toggle, 44 px targets | `feat(capstone): add the routed shell with split context state` | `apps/web/src/*` |
| - [x] C2.1 Fail test for the API | Core | capstone | Section 12 contract: reels, dossier, petition (401, 201 / 200, `$inc`, race), reactions (idempotent, media prefix, magic bytes), media sign, matches; red before C2.2 | `test(capstone): add fail test for the pulse api` | `apps/api/src/*.test.ts` |
| - [x] C2.2 API | Core | capstone | Express 5 async routes, Zod, token guard, presigner, seed; Change Streams to Pusher | `feat(capstone): add the pulse api with atomic petitions` | `apps/api/src/*` |
| - [x] C2.3 Fail test for Track A views | Core | capstone | Reel feed and dossier render parsed data; HUD badge and zone delta; petition button signs once and shows the server count; a `petition` delta updates the count; red before C2.4 | `test(capstone): add fail test for reels, hud and dossier` | `apps/web/src/reels/*.test.tsx` |
| - [x] C2.4 Track A views | Core | capstone | 60 fps webm reels, IntersectionObserver play / pause, HUD, dossier route | `feat(capstone): add handcam reels, telemetry hud and dossiers` | `apps/web/src/reels/*`, `public/reels/*` |
| - [x] C2.5 Fail test for Track B views | Core | capstone | Streak counter and table delta from matches; reaction feed merges deltas by `_id`; composer validates text, signs and PUTs media directly, posts once per `clientRequestId`; red before C2.6 | `test(capstone): add fail test for the crisis tracker and fan reactions` | `apps/web/src/tracker/*.test.tsx` |
| - [x] C2.6 Track B views | Core | capstone | Tracker route, reaction feed and composer | `feat(capstone): add the crisis tracker and fan reaction feed` | `apps/web/src/tracker/*` |
| - [x] C3.1 Fail test for WebMCP tools | Core | capstone | Registered only with `navigator.modelContext`; read tools return data; write tools validate input, open the consent dialog through `requestUserInteraction`, send nothing on cancel, send once on confirm; unregistered on unmount; red before C3.2 | `test(capstone): add fail test for consent-gated webmcp tools` | `apps/web/src/agent/*.test.tsx` |
| - [x] C3.2 WebMCP tools | Core | capstone | Four tools, native consent `<dialog>`, `public/llms.txt` | `feat(capstone): register webmcp tools behind a consent dialog` | `apps/web/src/agent/*`, `public/llms.txt` |
| - [x] C3.3 Fail test for the MCP package | Core | capstone | Ported homework tests: four tools and annotations, 15-step stop, approval before the patch write; red by the missing module | `test(capstone): add fail test for the mcp audit package` | `packages/mcp-audit/src/*.test.ts` |
| - [x] C3.4 MCP package and AGENTS.md | Core | capstone | MCP server v2 stdio + ToolLoopAgent ported; capstone `AGENTS.md` with tool schemas and limits | `feat(capstone): add the mcp audit server and qa agent package` | `packages/mcp-audit/*`, `AGENTS.md` |
| - [x] C4.1 Fail test for observability | Core | capstone | No DSN: no Sentry init; with a DSN: init with browser tracing; the error boundary shows a fallback and reports the error; red before C4.2 | `test(capstone): add fail test for sentry error boundary and vitals` | `apps/web/src/lib/*.test.tsx` |
| - [x] C4.2 Observability | Core | capstone | `@sentry/react` init, error boundary, browser tracing | `feat(capstone): report render errors and web vitals to sentry` | `apps/web/src/lib/*`, `main.tsx` |
| - [x] C4.3 E2E suite | Core | capstone | Playwright against the build with stubbed API: axe on every route in light and dark, petition flow, reaction flow, WebMCP consent cancel / confirm, keyboard-only sign-in | `test(capstone): add playwright accessibility and flow suite` | `tests/e2e/*` |
| - [x] C4.4 CI | Core | capstone | `capstone.yml`: typecheck, lint, Vitest with MongoDB, build, Playwright | `ci(capstone): add the capstone pipeline` | `.github/workflows/capstone.yml` |
| - [x] C4.5 Verification and docs | Core | capstone | Real local services on the production build: two-tab petition race, reaction with media, Change Stream deltas, 401s, Lighthouse 3 runs per preset, axe at 375 / 1350 px; README, audit | `docs(capstone): record s3t pulse verification` | `s3t-pulse-capstone/README.md`, `AI_FAILURE_AUDIT.md`, `docs/VERIFICATION.md` |
