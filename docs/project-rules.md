# project-rules.md

My working contract with AI for Lab 06 (In-class sprints and homeworks, one repo). The AI must read and follow this file in full before starting any task. Sections 1-4 are my standing way of working with AI (copied from the master rules); section 5 holds the Lab 06 global rules; section 6 holds the rules specific to the In-class sprints; sections 7-10 (homework rules) are added when the homework starts.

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
