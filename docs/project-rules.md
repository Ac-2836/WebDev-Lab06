# project-rules.md

My working contract with AI for Lab 06 (In-class sprints and homeworks, one repo). The AI must read and follow this file in full before starting any task. Sections 1-4 are my standing way of working with AI (copied from the master rules); section 5 holds the Lab 06 global rules; section 6 holds the rules specific to the In-class sprints; sections 7-10 hold the homework rules.

---

## 1. Mandatory Workflow Contract

### Pipeline: who owns which stage

1. **Functional Slicing** (me): break requirements into small, isolated subtasks in `TASK_DECOMPOSITION.md`.
2. **Contract-First** (me): define interfaces, types, or JSDoc before asking AI to generate code.
3. **Atomic Generation** (AI): generate exactly one function or module for exactly one subtask.
4. **Independent Verification** (me): verify the output with tests, debugging tools, and `git diff`.

### Before generating

- Read `project-rules.md` first. Work only on the subtask named in the prompt; never pick up other subtasks.
- If the task is ambiguous or conflicts with these rules, stop and ask. Do not guess.
- Never change a contract I have provided.

### While generating

- Return only the requested function or module. No extra files, features, dependencies, optimizations, or refactors outside the scope.
- Do not modify code from earlier verified subtasks unless I ask.
- Follow the Code Conventions and Banned Patterns below.
- Never invent APIs. If unsure an API exists, say so explicitly.

### After generating

- Never claim the code is "tested" or "verified". Only I decide a subtask is done.
- No commit until verification is complete.
- If the output is wrong, I log it in `AI_FAILURE_AUDIT.md` first. Then the AI fixes only that subtask, based on the failure evidence I provide.

---

## 2. Roles

### AI

- Primary code generator. Follows my rules and assigned tasks strictly, with no overstepping.
- Joins project planning and documentation/specification discussions only when I ask.

### Me

- Author of the technical contracts that control AI behavior.
- Verifier and tester of everything the AI produces.
- Owner of the ideas and direction of the project: I lead, control, and confirm.

---

## 3. Code Conventions (stack-specific, adjust per project)

Current stack: React 19 + Vite + TypeScript (strict) + Zod on the client, Node.js + Express 5 + Mongoose 8 in TypeScript on the server, an MCP server v2 and an AI SDK agent in TypeScript, following the Google JS Style Guide (applied to TypeScript).

| Item | Rule |
|---|---|
| Variables, functions, methods, properties | `camelCase` |
| React components, component files | `PascalCase` (`PersonDetail.jsx`, `PersonDetail.module.css`) |
| Custom hooks | `camelCase` with `use` prefix (`useForumMessages`) |
| Module/global constants | `UPPER_SNAKE_CASE` |
| Other files, directories | `kebab-case` |
| Indentation | 2 spaces, no tabs |
| Line length | 80 characters max |
| Semicolons | Required |
| Strings | Single quotes `'...'`; template literals only for interpolation |
| Variable declarations | `const` by default, `let` only when reassigning |
| Exports | Named exports (`export function App()`) |
| DOM | Render text through JSX `{value}` only; never `dangerouslySetInnerHTML` |

### Banned patterns

| Banned | Use instead |
|---|---|
| `var`, implicit globals | `const`, `let` |
| `keypress`, `e.keyCode` | `keydown`, `e.key` / `e.code` |
| Raw `innerHTML` / `dangerouslySetInnerHTML` | JSX text interpolation |
| Inline HTML handlers (`onclick="..."`), manual `addEventListener` on JSX elements | React event props (`onClick`, `onChange`) |

---

## 4. Git Commit Convention

### Format

```
<type>(<scope>): <description>

[optional body: explain why]
```

### Types

| Type | Use when |
|---|---|
| `feat` | Adding a new feature or function |
| `fix` | Fixing a bug |
| `refactor` | Restructuring code without changing behavior |
| `test` | Adding or changing tests or assertions |
| `docs` | Documentation-only changes |
| `style` | Formatting only, no logic change |
| `perf` | Performance improvement |
| `chore` | Maintenance tasks (config, cleanup) |
| `build` | Build system or dependency changes |
| `revert` | Reverting a previous commit |

### Scope

The module or feature area the change touches (for example `auth`, `api`, `ui`). Keep a consistent set per project. Use `docs` for documentation files.

### Writing rules

- Subject line in imperative mood ("implement", not "implemented" or "implements").
- Lowercase, no trailing period, 72 characters max (aim for under 50).
- One subtask per commit, and only after it is verified.
- Never bundle unrelated changes into one commit.
- If a project or course mandates exact commit messages, use them verbatim.
- Write commits in English.

---

## 5. Lab 06 Global Rules (apply to every Lab 06 exercise)

Source: Lab 06 slides (Media Social Architecture, AI Agents for Web Dev &
2026 Career Readiness), Part 1 (slides 1-22) and Part 2 (slides 23-35).

### Tooling

- React 19 + Vite + TypeScript `strict` (plus `noUncheckedIndexedAccess`).
  Mount with `createRoot` from `react-dom/client` inside `<StrictMode>`.
  `tsc --noEmit` must report zero errors; `any` is not allowed.
- TypeScript 6.0 (`~6.0.3`): `typescript-eslint` does not support
  TypeScript 7 yet.
- Zod v4 validates every network and agent boundary (request bodies,
  Pusher payloads, MCP tool input, form input). Types come from
  `z.infer`, so schema and type never drift.
- Server: Node.js 22 + Express 5 + Mongoose 8 in TypeScript, ES modules.
  Server files run on Node's built-in type stripping
  (`--experimental-strip-types`), so only erasable syntax is used (no
  `enum`, no parameter properties) and relative imports keep the `.ts`
  extension. Express 5 forwards rejected async handlers to the error
  middleware, so handlers carry no `try/catch` + `next(err)` boilerplate.
- Tests: Vitest (jsdom + `@testing-library/react`) for units; server tests
  hit a real MongoDB test database; Playwright (`@playwright/test`) for
  E2E against the production build.
- Lint: ESLint 10 flat config with `typescript-eslint` strict and
  `eslint-plugin-react-hooks`.
- Local services (Docker, no account needed): MongoDB 8 single-node
  replica set `lab6-mongo` on port 27019 (Change Streams need a replica
  set), soketi `lab6-soketi` on port 6002 (Pusher protocol), RustFS
  `lab6-s3` on port 9000 (S3-compatible object storage standing in for
  Cloudflare R2; the `minio/minio` image can no longer be pulled from
  Docker Hub, and quay.io answers 401), Firebase Auth Emulator on `127.0.0.1:9199` with
  project id `demo-lab6`. A real R2 / Pusher / Firebase project only
  changes `.env` values.
- Mandatory artifacts: `docs/project-rules.md`, `docs/TASK_DECOMPOSITION.md`
  (WBS), `docs/AI_FAILURE_AUDIT.md`, `docs/VERIFICATION.md`; root
  `AGENTS.md` (Sprint 3); `.env.example` at the repo root;
  `.github/workflows/ci.yml` (Sprint 3).
- Every subtask follows the contract-first loop: Contract (this file or
  the WBS) -> Fail test (committed red: missing module, then
  assertion-level against a throwaway stub that is never committed) ->
  Implement (minimal code to turn it green) -> Refactor (tests stay
  green).
- Never prompt the AI with a whole Exercise. One subtask per prompt.

### Repository layout

One repo, no workspace tooling. Slide 34 shows an `apps/`/`packages/`
monorepo; the same boundaries are kept as top-level folders instead:

| Folder | Slide 34 equivalent | Holds |
|---|---|---|
| `src/` | `apps/web/src` | React client |
| `server/` | `apps/api/src` | Express API, models, middleware |
| `mcp-audit-server/` | `packages/mcp-audit-server` | MCP server v2 (slide 26 path) |
| `agent/` | `agent/` (slide 27) | `ToolLoopAgent` QA agent |
| `tests/e2e/` | `tests/e2e` | Playwright suites |

`AI_FAILURE_AUDIT.md` stays in `docs/` with the other lab documents.
File names follow section 3 (`kebab-case`, components `PascalCase`,
hooks `useX`), so slide names such as `qaAgent.ts` become `qa-agent.ts`.
Exports stay named (`export function App()`), not default.

### How slide conflicts are resolved

The code contracts in Part 2 win over the Part 1 prose, except where a
contract snippet contradicts its own verification checklist; then the
checklist wins and the reason is written next to the rule. Decisions:

| Conflict | Slides | Decision |
|---|---|---|
| Post index `{ createdAt: 1 }` vs `-1` | 19, 25, 33 | `{ createdAt: -1 }` (matches the `.sort({ createdAt: -1 })` query and "descending" in the rubric) |
| Presign expiry 300 s max vs 120 s | 11, 25 | `expiresIn: 120` (satisfies both) |
| Agent step cap 20 vs 15 | 14 vs 20, 27, 29, 33 | `isStepCount(15)` |
| Feed hook `usePusherDelta` vs `useSocialFeed` | 9, 23 | `useSocialFeed` (contract) |
| Upload component names | 9, 12, 24 | `EvidenceUploadForm` (form shell) containing `MediaUpload` (contract) |
| Upload progress bar vs `fetch` PUT | 12, 24 | `XMLHttpRequest` PUT, because `fetch` reports no upload progress |
| `SignRequestSchema.parse` throws -> Express 500 | 12, 25 | Error middleware maps `ZodError` to 400, as the checklist requires |
| Contract fetches skip `response.ok` | 24, 28 D | Every `fetch` checks `response.ok` (Challenge D) |
| `page.accessibility.snapshot()` | 31 | Removed in Playwright 1.66; use `locator.ariaSnapshot()` (HW 2) |
| Slide 30-32 titled "Homework 4/5/6" | 6, 19-21 | They are the contracts of HW 1-3 |

### Banned legacy APIs

| Banned | Use instead |
|---|---|
| `ReactDOM.render`, Create React App | `createRoot(container).render(...)`, Vite |
| Firebase v8 `firebase.initializeApp()` / `firebase.auth()` | v10+ modular `initializeApp()` / `getAuth(app)` |
| `useEffect([user, username])` around `onAuthStateChanged` | Subscribe once (`[]`) and return the unsubscribe |
| `<center>`, unlabelled inputs, clickable `<div>` | CSS layout, `<label htmlFor={useId()}>`, `<button type="button">` |
| Button-level `onClick` form submits | `<form onSubmit>` with `event.preventDefault()` |
| Node `form-data` in the browser, manual multipart boundaries | Native `FormData` / `File` / `Blob` |
| `key={index}` or missing keys | `key={post._id}` |
| Full `/posts` refetch on every real-time event | Zod-parsed delta merged with `_id` de-duplication |
| `gridfs-stream`, `multer-gridfs-storage`, media in MongoDB | Presigned PUT to object storage; MongoDB stores only the URL |
| `multer` below 2.3.0, no `limits`, trusting `file.mimetype` | `multer >= 2.3.0`, `limits.fileSize` 5 MB, magic-byte check |
| Mongoose callbacks, `useNewUrlParser` / `useUnifiedTopology` | `await mongoose.connect(uri)` |
| `*.herokuapp.com` URLs, hardcoded keys or storage secrets | `process.env.*` / `import.meta.env.VITE_*` + `.env.example` |
| MCP v1 `@modelcontextprotocol/sdk`, `server.tool()`, `SSEServerTransport` | `@modelcontextprotocol/server` v2 `registerTool()`, stdio / Streamable HTTP |
| `console.log` in an MCP stdio server | `console.error` (stderr); stdout carries JSON-RPC only |
| Agent `maxSteps`, unbounded loops, unapproved writes | `stopWhen: isStepCount(15)` + `toolApproval: 'user-approval'` |
| `console.log` inside JSX | No debug output in components |
| Fetch mocks without `ok` / `status` | Mocks state `ok` and `status`; tests cover 401/500 paths |

### Markup and accessibility

- Semantic JSX only; exactly one top-level `<main>`; WCAG 2.2 AA.
- Every input has `<label htmlFor={id}>` with `id` from `useId()`.
- Every action `<button>` has `type="button"`; icon-only buttons have an
  `aria-label`; toggles (Like, Verify) expose `aria-pressed`.
- Modals use native `<dialog>` with a labelled heading.
- Touch targets at least 44x44 px; contrast at least 4.5:1; visible
  focus ring.
- Responsive from 375 px to 1440 px with zero horizontal scroll.
- Images carry meaningful `alt` text and `loading="lazy"` below the fold.
- The Himass / TanVuu case is a fictional training scenario; the UI says
  so.

### State, effects and memory safety

- Components are pure: `UI = f(props, state)`. State updates are
  immutable; derived data is computed during render.
- Async UI uses an explicit status (`'idle' | 'loading' | 'success' |
  'error'`), not boolean flag soup.
- Every subscription, socket, timer, XHR or fetch in `useEffect` returns a
  cleanup. The Pusher feed hook calls `channel.unbind_all()`,
  `pusher.unsubscribe('posts')` and `pusher.disconnect()`.
- Fetches use `AbortController` where a component can unmount mid-request;
  an abort never sets the error state.

### Server and API contract

- The API contract is written before the code; handlers return JSON with
  an explicit status. Request bodies are parsed with Zod (400 on failure)
  and only whitelisted fields are used.
- Every mutation requires a verified Firebase ID token
  (`Authorization: Bearer <token>`), otherwise 401 before any storage or
  database work. Author fields (`authorUid`, `username`) come from the
  token, never from the body.
- CORS allows only the client origin read from the environment.
- Storage secrets (`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) live only in
  the server environment; the client bundle must contain none (checked by
  grepping `dist/`).

### Evaluation (keep the repo defensible at all times)

- Rubric (slide 33): 4 x 25 points. Hard penalty -20 for any committed
  secret, dead Heroku URL, `gridfs-stream` import, or unguarded mutating
  agent tool.
- Live defense (slide 18): closed-book upload security scoping; bounded
  AI debugging of an injected fault; first-principles defense of commits
  and PR diffs. Challenge bank A-D on slide 28.
- AI failure audit (15 %): every broken AI output logged in
  `docs/AI_FAILURE_AUDIT.md` with prompt, faulty output, proven root cause
  and the verified fix commit (slide 18 four-part post-mortem; slide 29
  lists the five expected hallucinations).

---

## 6. In-class Rules: Sprints 1-3 (180-minute session)

The slides mandate no exact commit messages; `TASK_DECOMPOSITION.md` is
the source. Commit scope is the sprint (`sprint1`, `sprint2`, `sprint3`).

### Sprint 1: #JusticeForHimassTanVuu Social Evidence Feed (Ex 0.1, 0.2)

- `PostSchema` (slide 23, Zod v4): `_id`, `authorUid`, `username`,
  `caption`, `mediaUrl` (URL), `createdAt` (ISO datetime);
  `type Post = z.infer<typeof PostSchema>`. `StoryProps` and `PostProps`
  are typed interfaces.
- Delta merge is a pure function: an incoming payload is Zod-parsed
  (invalid payloads are dropped) and prepended unless its `_id` is
  already present (`prev.some(p => p._id === doc._id) ? prev : [doc,
  ...prev]`).
- `useSocialFeed(initialPosts)` opens one Pusher client, subscribes to
  `posts`, binds `inserted` to the delta merge, deps `[]`, cleanup
  `unbind_all` + `unsubscribe('posts')` + `disconnect`. Keys from
  `import.meta.env.VITE_PUSHER_*`.
- Ex 0.1 auth hygiene: Firebase v10 modular SDK in `src/lib/firebase.ts`
  (emulator in dev); `useAuthUser()` subscribes to `onAuthStateChanged`
  once and unsubscribes on unmount, so typing never re-subscribes.
  Sign-in / registration lives in a native `<dialog>` with a `<form
  onSubmit>`, `useId()` labels, and Zod `CredentialsSchema` (email,
  password 6-128 chars) / `RegistrationSchema` (adds a 2-30 char
  username).
- Feed shell: `<StoriesStrip />` (horizontal incident log, keyboard
  scrollable), `<EvidenceUploadForm />` (shell in Sprint 1, wired in
  Sprint 2), `<PostStream />` of `EvidencePostCard`s keyed by `_id`.
  Like, Verify and Share are `<button type="button">` with
  `aria-pressed` (Like, Verify) and `aria-label`.
- Checkpoint: zero console warnings, zero missing-key errors.

### Sprint 2: Signed Direct Media Upload Pipeline (Ex 1.1, 1.2)

- `POST /api/v2/media/sign` (slide 25): token guard, then
  `SignRequestSchema` (`mimeType` in `image/jpeg | image/png |
  image/webp`, `size` integer 1..5 MiB). Key
  `evidence/<uid>/<timestamp>-<uuid>.<ext>`; `PutObjectCommand` binds
  `ContentType` and `ContentLength`; `getSignedUrl(..., { expiresIn: 120
  })`. Answers `{ uploadUrl, publicUrl, expiresIn }`. 401 without a valid
  token, 400 for a bad MIME type or size.
- The S3 client reads `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`,
  credentials and `forcePathStyle` from the environment (RustFS locally,
  R2 in production). `CDN_BASE_URL` builds the public URL.
- `Post` model (slide 25): `authorUid` (indexed), `username`, `caption`,
  `mediaUrl`, all required, `timestamps: true`, index `{ createdAt: -1 }`.
  `GET /api/v2/posts` returns the newest 20 (`.sort({ createdAt: -1
  }).limit(20).lean()`). `POST /api/v2/posts` requires a token, takes only
  `caption` (1-500 chars, trimmed) and `mediaUrl` (must start with
  `CDN_BASE_URL`) from the body, and answers 201 with the post.
- A Change Stream on posts (`$match` insert) triggers `posts` /
  `inserted` with the post as JSON; on stream error it reopens after a
  delay.
- Ex 1.2 ingestion hardening: `POST /api/v2/media/avatar` proxies a small
  avatar through `multer` (>= 2.3.0, memory storage, `limits.fileSize`
  5 MiB, one file). A synchronous `fileFilter` allows only the three
  image MIME types, then the buffer's magic bytes must match (JPEG `FF D8
  FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF....WEBP`); otherwise 400.
  Oversize answers 413. Token guard first (401).
- Client: `MediaUpload` (slide 24) checks MIME and size with Zod before
  asking for a signature, PUTs the `File` with `XMLHttpRequest` (progress
  shown in a labelled `<progress>`), checks every status, then POSTs the
  post. Errors are shown in a `role="alert"` region, never `alert()`.
- Checkpoint: 400 for oversize / wrong MIME, 401 without a token, zero
  storage secrets in `dist/`.
- Known limit: the presigned flow never sends bytes through Express, so
  magic bytes are verified only on the multer avatar route; the bucket
  trusts the signed `Content-Type`. Recorded in VERIFICATION.

### Sprint 3: Web-Dev Audit & QA Agent (Ex 2.1, 2.2, 3.1, 3.2)

- Scanners are pure functions so the MCP layer stays thin:
  `findEnvLeaks(files)` flags hardcoded API keys / secrets / private keys,
  `*.herokuapp.com` URLs, and `.env` files not covered by `.gitignore`;
  `findWcagButtonIssues(source)` flags clickable `<div>`/`<span>`
  (`onClick` on a non-interactive element), `<button>` without `type`,
  and icon-only buttons without `aria-label`.
- MCP server (slide 26) in `mcp-audit-server/src/`:
  `@modelcontextprotocol/server` v2 + `zod` v4, `new McpServer({ name:
  'mcp-audit-server', version: '2.0.0' })`, tools registered with
  `server.registerTool(name, { description, inputSchema, outputSchema },
  handler)`: `check_env_leaks({ dir })` and `audit_wcag_buttons({ dir })`.
  Results go in `structuredContent` (plus a text copy). Found defects and
  expected failures (missing directory, path outside the project) answer
  `isError: true` with content instead of crashing. Stdio transport; all
  logs on stderr.
- QA agent (slide 27) in `agent/qa-agent.ts`: AI SDK `ToolLoopAgent` with
  `stopWhen: isStepCount(15)`, tools `scanSecrets`, `auditWcag` (read-only,
  wrapping the scanners) and `applyPatch` (writes a file), and
  `toolApproval: { applyPatch: 'user-approval' }`. The model is injected
  (env `QA_AGENT_MODEL`); tests use the AI SDK mock model, so no API key
  is needed to verify the bounds.
- Root `AGENTS.md` (slide 27): stack, setup, verification pipeline
  (`npm run typecheck`, `npm run lint`, `npm test`, `npx playwright
  test`), forbidden patterns, PR rules.
- Ex 3.1 CI gates: `.github/workflows/ci.yml` runs typecheck, lint,
  Vitest (with a MongoDB service) and Playwright on push and PR.
- Browser verification: Playwright MCP `browser_snapshot` audit of the
  Sprint 1 feed, plus Chrome DevTools MCP for console, network and
  LCP/INP; results go to VERIFICATION.
- Ex 3.2: `docs/DEFENSE_PREP.md` answers the slide 18 phases and the
  slide 28 challenge bank from this repo's own code.
- Checkpoint: a planted secret and a planted unlabelled button are
  detected with `isError: true`; the agent stops at 15 steps; `applyPatch`
  never runs without approval; local CI scripts all pass.

---

## 7. Homework Common Rules (apply to sections 8-10)

Source: slides 19-21 (specs), 30-32 (code contracts, titled "Homework
4/5/6" but they belong to HW 1-3) and 33 (rubric). Part 3 (bonus
homeworks and the S3T Pulse capstone, slides 36-44) has its own rules in
section 11.

- Same repo as the In-class sprints; the submitted In-class state is frozen
  at tag `inclass-submission`.
- Branch workflow: one branch per homework (`hw1/media-social-platform`,
  `hw2/dev-agent-mcp`, `hw3/streak-tracker-deploy`), each cut from `main`
  after the previous homework is merged. Each homework ends in one pull
  request, merged with a merge commit (no squash, no rebase) so every
  atomic commit stays in `main`. CI must be green and the verification
  task done before the pull request is opened for review. I review and
  approve every pull request; after my approval the AI merges it (merge
  commit) and ticks the homework's WBS rows.
- Commit scope is the homework id (`hw1`, `hw2`, `hw3`). The slides mandate
  no exact homework commit messages; `TASK_DECOMPOSITION.md` is the source.
- Each view has its own URL so it can be submitted and audited on its own:
  the feed is `/`, the HW 3 tracker is `/?view=tracker`; an unknown value
  falls back to the feed.
- Homework code may change In-class modules only when a WBS task says so
  and why.
- New dependencies only when a WBS task names them (HW 3: `@sentry/react`).
  Before using any API from a slide, check that it exists in the installed
  version (`npm view`, the package's own types); slides have named removed
  APIs before (`page.accessibility.snapshot()`).
- The contract-first loop of section 5 applies: logic gets a test committed
  red (missing module, then assertion-level against a throwaway stub, with
  `tsc --noEmit` run against the stub too) before the implementation.
- Every homework logs its own AI defects in `docs/AI_FAILURE_AUDIT.md`,
  continuing the shared numbering and naming the homework in the title,
  e.g. `## AI Failure 06 (HW 1): ...`. HW 3 adds the post-mortem.
- Himass / TanVuu and Man Dan FC data are fictional training cases; the UI
  says so.

### Deployment (HW 3; the same build serves the HW 1 and HW 2 demos)

- One Render web service runs Express and serves the built client from
  `dist/` (`SERVE_CLIENT`, same origin). Production services: MongoDB Atlas
  (replica set, so Change Streams work), Pusher Channels, a real Firebase
  project with the Render domain in its authorized domains, Cloudflare R2
  (bucket CORS for the Render origin, public bucket URL as
  `CDN_BASE_URL`) and Sentry.
- I create every account and enter every secret in the Render dashboard
  myself. Secrets (`MONGODB_URI`, `PUSHER_SECRET`, `S3_SECRET_ACCESS_KEY`)
  live only there; the repo holds `.env.example` with placeholders.
  Firebase web config and the Sentry DSN are public by design and are
  build-time `VITE_*` variables.
- `firebase-admin` verifies ID tokens with the project id only, so no
  service-account key is needed anywhere.
- Express sets `trust proxy` behind Render.

---

## 8. HW 1 Rules: #JusticeForHimassTanVuu Media Social Platform

Source: slide 19 (spec) and slide 30 (code contract).

### Scope

Most of slide 19 is already built by Sprints 1-2 (feed, stories, card
toggles, signed upload with progress, token guard, Pusher delta sync).
HW 1 adds what is missing and verifies the whole platform:

- Optimistic publishing (slide 19 "dynamic optimistic updates"): while a
  post is being published, a pending card is shown at the top of the feed
  at once, built from the local file (`URL.createObjectURL`, revoked when
  the card goes) and the caption. React 19 `useOptimistic` inside the
  form's transition holds it, so it disappears by itself when the action
  ends.
- The `201` body of `POST /api/v2/posts` is Zod-parsed and merged into the
  feed through `mergePostDelta`, the same function as the Pusher event, so
  the post shows exactly once whichever of the two arrives first.
- A failed sign, PUT or POST removes the pending card and shows the error
  in the existing `role="alert"` region; nothing is left half-published.
- The pending card is marked `aria-busy="true"`, labelled as pending, and
  has no Like / Verify / Share buttons (there is nothing to act on yet).
- Form values are read with native `FormData` from the `<form>` element.

### Slide 30 decisions

| Slide 30 says | Decision | Why |
|---|---|---|
| Cloudinary signature, `ttl: 3600` | Keep the S3 presigned PUT (RustFS locally, R2 in production), `expiresIn: 120` | Slide 19 allows R2 / S3 or Cloudinary; no extra account; 120 s is the stricter TTL and still covers a 5 MiB upload |
| `export default router`, `React.FC` | Named exports, typed function components | Section 3 conventions |
| Verify button text "Verify Evidence" | Existing Vietnamese labels with `aria-pressed` | Same contract (toggle state exposed), UI language of the feed |

### Hard constraints

- Stable `_id` keys, `aria-pressed` toggles, 44 px targets, WCAG 2.2 AA,
  375 px with zero horizontal scroll, zero console warnings, one WebSocket
  per page load, no storage secret in `dist/`.

---

## 9. HW 2 Rules: Custom Web-Dev MCP Server & QA Agent

Source: slide 20 (spec) and slide 31 (code contract).

### Scope

The In-class `mcp-audit-server/` (slide 31 calls it `mcp-dev-agent/`)
becomes the three-tool dev-agent server. It exposes exactly these tools;
the In-class `check_env_leaks` is renamed and `audit_wcag_buttons` leaves
the server (its scanner feeds `propose_a11y_patch`):

| Tool | Annotations | Does |
|---|---|---|
| `scan_env_secrets({ dir })` | `readOnlyHint: true` | The In-class secret scanner over `.env`, config and source files; never echoes a value |
| `audit_wcag_route({ url })` | `readOnlyHint: true` | Opens the URL in headless Chromium, takes `locator('body').ariaSnapshot()` and reports unnamed buttons and links, unlabelled form fields, a missing or repeated `h1` and skipped heading levels |
| `propose_a11y_patch({ file })` | `readOnlyHint: false`, `destructiveHint: false` | Fixes what can be fixed mechanically in one JSX/TSX file (`<button>` without `type` gets `type="button"`), writes the file and returns a unified diff; issues that need a human (icon button without a label, clickable `<div>`) are listed, not guessed |

- `page.accessibility.snapshot()` from slide 31 was removed from
  Playwright; `ariaSnapshot()` (YAML) is parsed instead by a pure function.
- `audit_wcag_route` accepts only `http(s)` URLs whose host is `localhost`
  or `127.0.0.1` unless `AUDIT_ALLOWED_HOSTS` lists more, so the tool
  cannot be used to fetch arbitrary sites; the browser is closed in
  `finally`.
- `propose_a11y_patch` only writes inside the project root.
- Every tool keeps the In-class contract: Zod input and output schemas,
  `structuredContent` plus a text copy, `isError: true` for findings and
  expected failures, stdio transport, logs on stderr only.

### Agent safety

- `agent/qa-agent.ts` binds the same three operations under the same
  names, `stopWhen: isStepCount(15)` and
  `toolApproval: { propose_a11y_patch: 'user-approval' }`: no file changes
  without a human approving that call. Read-only tools run without
  approval.
- `AGENTS.md` lists the three tools, their annotations and the approval
  rule.

---

## 10. HW 3 Rules: Man Dan FC Streak Tracker, CI/CD & Observability

Source: slide 21 (spec) and slide 32 (code contract).

### Scope

- Tracker view at `/?view=tracker` (fictional league data): current
  consecutive losing streak and the longest one, the league table with Man
  Dan FC's position, its change since the previous matchday, the
  second-from-bottom (relegation) marker and the points gap to safety, and
  post-match fan reaction stories.
- Data: a `Match` collection (date, opponent, goals, the table after that
  matchday, fan reactions), seeded on start like the posts.
  `GET /api/v2/mandan/matches` returns them newest first. A new match
  document (inserted by `npm run mandan:record`, not by a public route)
  reaches open pages through a Change Stream and Pusher channel `mandan`,
  merged by `_id` like the feed.
- Streak and table values are pure functions computed during render, never
  stored: a draw or a win ends a losing streak; matches are ordered by date
  whatever the input order; an empty season has streak 0; the table is
  sorted by points, goal difference, goals scored, then name.
- Vitest covers the streak edges; Playwright covers them in the browser
  with a stubbed API (slide 32 "streak-edge assertions").

### CI and observability

- `.github/workflows/ci.yml` (from Sprint 3) runs typecheck, lint, Vitest
  and Playwright on every push to `main` and every pull request. Slide 32
  pins Node 20; the repo needs Node 22 (`--experimental-strip-types`), so
  CI stays on 22.
- `src/lib/observability.ts`: `@sentry/react` with
  `browserTracingIntegration()`, initialised only when `VITE_SENTRY_DSN` is
  set (local and CI runs send nothing); `tracePropagationTargets` is the
  app's own API origin, not the slide's example domain. Core Web Vitals
  (LCP, INP, CLS) come from the tracing integration; the app is wrapped in
  an error boundary with an accessible fallback (`CrashBoundary`); its
  errors reach Sentry through React 19 `createRoot` `onCaughtError` /
  `onUncaughtError`, and the SDK loads lazily only with a DSN.

### Production checklist

- Deployed URL (Render, section 7) with the feed and the tracker.
- Lighthouse Accessibility at least 95 on the deployed URL (target 100),
  axe clean, 375 px with no horizontal scroll, one WebSocket per page.
- 401 for missing or forged tokens on the deployed API; signed upload
  works against R2.
- A test error and the Web Vitals of a real page load appear in Sentry.
- No secret in git history; `.env.example` lists every variable; README
  describes the architecture.
- `docs/AI_FAILURE_AUDIT.md` with the HW 3 post-mortem.

---

## 11. Part 3 Rules: Bonus Homeworks and Capstone

Source: slides 36-39 (bonus homeworks A1-A4), 40-44 (S3T Pulse capstone and
rubric). Submitted together with the homework.

### Common rules

- Same repository and the same process as sections 7-10: one branch and one
  pull request per bonus, contract first, red-then-green, I approve, then
  the AI merges with a merge commit and ticks the rows.
- Order: A4 (hardening), A1 (concurrency), A2 (polyglot database), A3
  (remote MCP reviewer), then the capstone. Each one is planned in
  `docs/TASK_DECOMPOSITION.md` only when it starts.
- The capstone lives in `s3t-pulse-capstone/` in this repository (slide 43
  tree), with its own CI job; the homework code at the root stays as
  submitted.
- A slide item that does not apply to this app is not faked: the PR says
  why, with a measurement where one exists.
- Commit scopes: `a1`-`a4`, `capstone`.

### A4: Security, magic-byte sniffing and INP hardening (slide 39)

- **Magic bytes on presigned uploads.** The evidence image goes straight
  to the bucket, so the server checks it when the post is created:
  `POST /api/v2/posts` reads the first 12 bytes of the object (ranged
  GET, never the whole file) and requires a JPEG, PNG or WebP signature
  that matches the stored content type. Otherwise the object is deleted and
  the answer is 422. A missing object is 422; a `mediaUrl` outside the
  poster's own `evidence/<uid>/` prefix is 403. Avatar uploads (multer)
  already sniff the buffer.
- **HTTP headers on every response:** `X-Content-Type-Options: nosniff`,
  `Strict-Transport-Security: max-age=63072000; includeSubDomains;
  preload`, `Referrer-Policy: strict-origin-when-cross-origin`, and a
  Content-Security-Policy with `default-src 'self'`, no inline script,
  `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`.
  `connect-src` and `img-src` are built from the environment (Pusher or
  soketi, Firebase Auth or its emulator, the S3 endpoint, the media CDN,
  the Sentry DSN host), so local and production get the same policy shape.
  No new dependency (no `helmet`) for a few headers.
- **CORS allowlist:** `CLIENT_ORIGIN` may list several origins
  (comma-separated); any other origin gets no
  `Access-Control-Allow-Origin`.
- **INP.** The app streams no AI tokens; the only frequent update is the
  upload progress, which XHR already limits to about one event per 50 ms.
  No batching code is added; INP is measured on real interactions and
  recorded instead.
- **WCAG 2.2 AA:** axe clean in light and dark colour schemes (contrast at
  least 4.5:1), a visible `:focus-visible` ring on every control,
  44 x 44 px targets, and no keyboard trap (Tab reaches every control, the
  dialog closes with Escape and returns focus).

### A1: Optimistic UI, idempotency and offline queue (slide 36)

- **Idempotent create.** Every publish carries a `clientRequestId`
  (`crypto.randomUUID()`, made when the user submits, the same id as the
  pending card). `POST /api/v2/posts` requires it (UUID). The `Post` model
  stores it with a unique index on `{ authorUid, clientRequestId }`
  (partial: seed posts have none). A repeat of the same request answers
  200 with the post already saved, writes nothing and reads no media; a
  race that hits the unique index (`E11000`) answers the same way. The id
  is scoped per author, so another user's id never returns someone
  else's post.
- **No duplicate cards.** The saved post and its Pusher delta carry the
  `clientRequestId`; a pending or queued card whose id is already in the
  feed is hidden during render. This hides the local card as soon as the
  real one arrives, whichever of the 201 and the delta comes first (the
  slide's other option, dropping the delta, would keep the local card
  until the 201).
- **No ghost cards.** Every request of a publish has a deadline: sign and
  create 15 s (a timer-driven `AbortController` joined to the form's abort with `AbortSignal.any`), the
  PUT 120 s (XHR `timeout`, the signature's lifetime). A network failure
  or a timeout becomes a `NetworkError`; any other failure (4xx, 5xx,
  schema) stays an ordinary error shown in the alert.
- **Offline queue.** A publish that fails with a `NetworkError` is stored
  in IndexedDB (`lab6-offline`, store `uploads`: id, caption, the file as
  a Blob, username, time) and shown as a card with a visible
  "Chờ đồng bộ" (Pending Sync) badge, also after a reload. The queue is
  flushed in order on the window `online` event and when the signed-in
  page opens while online, with the same `clientRequestId`, so a request
  that reached the server before the connection dropped is not saved
  twice. A `NetworkError` during the flush stops it (still offline); any
  other error removes that item and shows its message. Uploads are
  per-device; the queue is not synced across devices.
- Double submit: the button is disabled while a publish runs, and the
  server idempotency covers what the client cannot (a retry after a lost
  response).

### A2: Polyglot database, PostgreSQL + MongoDB (slide 37)

- **Split by data shape.** MongoDB keeps posts and matches (documents,
  Change Streams). PostgreSQL keeps identity and governance: who may
  moderate, and what moderators did. Prisma 7.10.1 (the latest stable;
  npm `latest` points at an 8.0 release candidate) with the `pg` driver
  adapter; the generated client lives in `server/generated/prisma`
  (gitignored, `prisma generate` on install) and runs under Node's
  `--experimental-strip-types`.
- **RBAC tables:** `users` (Firebase `uid` unique, email), `roles` (`member`,
  `moderator`, `admin`, seeded by the migration), `user_roles` with
  foreign keys to both, composite primary key and an index on `role_id`.
  A user row with the `member` role is created on first authenticated
  sight. Roles are granted only from the command line
  (`npm run rbac:grant -- <email> <role>`), never by a public route.
- **Audit log:** `moderation_audit` (id, action, `target_id`, actor uid,
  reason, a JSON snapshot of the target, `action_timestamp`), composite
  index `(target_id, action_timestamp)`, rows written with parameterized
  SQL (Prisma tagged `$executeRaw`). A trigger rejects every `UPDATE` and
  `DELETE`, so the table is append-only even for code that tries.
- **Moderation feature using both:** `DELETE /api/v2/posts/:id` with a
  reason (1-300 characters), for `moderator` or `admin` only (401 / 403 /
  404 / 400). The audit row is inserted inside a PostgreSQL transaction
  and the MongoDB delete runs before it commits: if the delete fails the
  row is rolled back, and if the audit insert fails nothing is deleted, so
  no removal is ever unlogged. The Change Stream turns the delete into a
  Pusher `removed` event; open feeds drop the post by `_id`.
  `GET /api/v2/me` returns the caller's roles; `GET
  /api/v2/moderation/audit?targetId=` returns entries newest first,
  moderators only.
- **Client:** a moderator sees "Gỡ bài" on each post; it opens a native
  `<dialog>` with a labelled reason field; Escape cancels and returns
  focus.
- **Redis rate limit (optional on the slide): not done.** The app runs as
  one Render instance; an in-memory limiter would do, and a third
  database is not worth it here. Said in the PR.
- Local PostgreSQL in Docker on port 5434 (5432 is taken on this
  machine); CI uses a `postgres:17` service; production uses a managed
  PostgreSQL (Render or Neon), created by me.

### A3: Streamable HTTP MCP PR reviewer (slide 38)

- **Stateless endpoint.** `mcp-audit-server` also serves `POST /mcp` over
  Streamable HTTP (v2 SDK `createMcpHandler`, a fresh server per request),
  listening on `127.0.0.1` only. Before the SDK sees a request: an `Origin`
  outside the allowlist, or no `Origin` at all, is `403`; a `Host` that is
  not the loopback listener is `403` (DNS rebinding); another path is
  `404`, `GET` / `DELETE` are `405`. The SDK checks `MCP-Protocol-Version`
  (unsupported: `400`) and the method. Same three tools and the same
  `isError` frames as stdio.
- **Web Vitals tool.** A fourth read-only tool, `measure_web_vitals({ url })`,
  loads the page in headless Chromium and reports LCP and CLS from
  `PerformanceObserver`, plus the longest Event Timing entry for one click
  on the first button in `main` (an INP sample, not field INP); same
  localhost-only host rule as `audit_wcag_route`.
- **Gemini binding.** `agent/pr-reviewer/` uses `@google/genai` (Interactions
  API, `interactions.create` with `previous_interaction_id`) and the v2 MCP
  client over Streamable HTTP; the MCP v1 SDK stays out (it is only an
  optional peer of `@google/genai` and is not installed). MCP tools become
  Gemini function declarations with their snake_case names; only tools
  annotated `readOnlyHint: true` are offered, so the patch tool is never
  reachable. A call to any other name gets an error result without
  touching MCP. At most 8 model turns. Model from `GEMINI_MODEL`, default
  `gemini-flash-latest`; the key from `GEMINI_API_KEY`.
- **Review comment.** The reviewer posts (or updates) one PR comment: a
  Markdown table of every tool call (tool, input, result, status), the
  model's summary, and the line "Human maintainer sign-off required before
  merge". Table cells are escaped.
- **CI guardrails.** Workflow `.github/workflows/pr-review.yml` on
  `pull_request` (never `pull_request_target`): fork PRs get no secrets and
  the job skips the model with a notice. `permissions: contents: read,
  pull-requests: write` (comments only); the bot cannot push or merge.
  It builds the PR, starts the preview and the MCP HTTP server, runs the
  reviewer, and never fails the PR on findings: the human decides.
  Branch protection on `main` (required review, no bypass) is a repository
  setting I change myself.
- The Gemini key is mine: created in Google AI Studio and added by me as
  the repository secret `GEMINI_API_KEY`; it never enters the repo, logs or
  chat.

## 12. Capstone Rules: S3T Pulse (slides 40-44)

### Scope and layout

- `s3t-pulse-capstone/` is an npm-workspaces monorepo with the slide 43
  tree: `apps/web` (React 19 + TS strict + WebMCP), `apps/api` (Express 5 +
  Mongoose 8 + presigner), `packages/mcp-audit` (MCP server v2 +
  ToolLoopAgent), `tests/e2e` (Playwright), plus its own `AGENTS.md`,
  `AI_FAILURE_AUDIT.md`, `README.md` and lockfile. The root app, its
  config and its CI ignore the folder; the folder imports nothing from the
  root.
- GitHub runs workflows only from the repository root, so the capstone job
  is `.github/workflows/capstone.yml` with `working-directory:
  s3t-pulse-capstone`; the slide's nested `ci.yml` path would never run.
- Ports: web 5176, API 3012. Local services are the Lab 6 containers
  (MongoDB replica set 27019, soketi 6002, RustFS 9000, Auth Emulator 9199)
  with the database `s3tpulse`.
- Same process as sections 7-11: branch `capstone/s3t-pulse`, one PR,
  contract first, red then green, scope `capstone`. Code ported from the
  homework (token guard, presigner, losing-streak logic, MCP tools, QA
  agent, e2e auth stub) keeps its tests: the test file is committed first
  and proven red once by the missing module (its second red proof is the
  homework commit it comes from); new logic is proven red twice.
- Audit entries go in `s3t-pulse-capstone/AI_FAILURE_AUDIT.md`, numbered
  on from the root file (`## AI Failure 12 (Capstone): ...`).
- All people, teams, scores and evidence are a fictional training case; the
  UI and the seed data say so.

### Track A: #JusticeForHimassTanVuu

- `GET /api/reels`: newest first, Zod-parsed by the client. A reel has
  title, player (`himass` / `tanvuu`), zone, `videoUrl`, `fps`,
  `verticalRecoilDeg`, `syncOffsetMs`, `petitionCount`, an `evidence`
  dossier (label, detail, source) and `createdAt`.
- `GET /api/reels/:id`: 400 for a malformed id, 404 for an unknown one.
- `POST /api/reels/:id/petition` (Bearer): 401 without a valid token and
  nothing written; the first signature of a user answers 201
  `{ status: 'SIGNED', petitionCount }`, a repeat 200 `ALREADY` with the
  count unchanged. A `Signature { reelId, uid }` unique index decides; the
  count moves only with `$inc` (never read-modify-write), and an `E11000`
  race answers `ALREADY`.
- Web: `/` is the reel feed (60 fps handcam webm, plays when 75 % visible,
  pauses offscreen, muted, `playsInline`), each with the Recoil Telemetry
  HUD (badge NOMINAL / MARGINAL / DESYNC from fps, zone delta) and a
  petition button; `/dossier/:id` is the evidence dossier of one reel.
  Live counts come from Pusher.

### Track B: Man Dan FC Crisis & Streak Tracker

- `GET /api/matches`: the season's matches (fictional league); the client
  derives the current losing streak and the table with the change of the
  second-from-bottom gap.
- `GET /api/reactions` (latest 30) and `POST /api/reactions` (Bearer): text
  1-280 characters, `clientRequestId` (UUID) unique per author: a repeat
  answers 200 with the saved reaction and writes nothing; an optional
  `mediaUrl` must sit under the author's own
  `<MEDIA_PUBLIC_URL>/reactions/<uid>/` prefix (403 otherwise) and its first
  bytes must be JPEG, PNG or WebP (422 otherwise, ranged GET only).
- `POST /api/media/sign` (Bearer): JPEG / PNG / WebP up to 5 MiB, presigned
  PUT for 120 s with content type and length signed. No media byte passes
  through the API's memory on upload.
- Web: `/tracker` shows the streak counter, the table and the matchday
  fan reaction feed; new reactions arrive as Pusher deltas merged by `_id`.

### Realtime and data

- One Pusher channel `pulse`: `petition` `{ reelId, petitionCount }`,
  `reaction` (the saved reaction) and `match` (an inserted match), all from
  MongoDB Change Streams. The client never refetches a list on an event.
- Collections `reels`, `signatures`, `reactions` (`createdAt` index and
  the unique `{ authorUid, clientRequestId }` index) and `matches`.

### Frontend

- React 19 `createRoot`, React Router v7 (`createBrowserRouter`) with
  `/`, `/dossier/:id`, `/tracker` and a 404 route; every route sets its
  `document.title` and has one `h1`.
- Split Context: state and dispatch in two contexts over one pure
  `useReducer` (theme and signed reels); a component that only dispatches
  does not re-render when the state changes.
- Zod parses every API response before use; no `any`.
- WCAG 2.2 AA: landmarks and a skip link, 44 x 44 px targets, visible
  focus ring, contrast at least 4.5:1 in light and dark themes, native
  `<dialog>` for sign-in and consent; axe has no violation on any route in
  either theme; Lighthouse accessibility at least 95.

### Dual agents

- WebMCP (browser): when `navigator.modelContext` exists the app registers
  `list_reels` and `get_crisis_status` (read-only) and `sign_petition` and
  `post_fan_reaction` (write). A write tool validates its input, then calls
  `client.requestUserInteraction()` whose callback opens a native
  `<dialog>` naming the exact action; nothing is sent unless the user
  confirms, and a refusal returns an error to the agent. Tools are
  unregistered when the app unmounts. `public/llms.txt` lists the routes and
  tools.
- `packages/mcp-audit`: the homework MCP server v2 (stdio, four tools with
  annotations) and the ToolLoopAgent with `stopWhen: isStepCount(15)` and
  `toolApproval: { propose_a11y_patch: 'user-approval' }`, documented in
  the capstone `AGENTS.md`.

### CI, observability and evidence

- `capstone.yml`: install, typecheck, lint, Vitest (API tests against a
  MongoDB service), build, Playwright with axe; runs on pushes to `main`
  and on pull requests that touch the folder.
- Sentry only when `VITE_SENTRY_DSN` is set: an error boundary with a
  fallback that reports the render error, and browser tracing for Core Web
  Vitals; without a DSN nothing is sent and nothing breaks.
- Live staging needs my Atlas, Pusher, Firebase, R2 and Sentry accounts,
  shared with H3.10; until I deploy, verification runs on the production
  build with the local services, and the report says so.
