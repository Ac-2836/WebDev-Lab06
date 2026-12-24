# AI Failure Audit

## AI Failure 01: vi.mock factory reads the pusher-js test double before it exists

- **AI Prompt:** Task 1.3: fail test for `useSocialFeed(initialPosts)` with a
  mocked `pusher-js`: one client and one `posts` subscription across
  re-renders, `inserted` prepends, duplicates and invalid payloads ignored,
  unmount calls `unbind_all`, `unsubscribe('posts')`, `disconnect`.
- **AI Generated Code:** `src/hooks/useSocialFeed.test.tsx` (commit
  `be2533b`) declared the double as ordinary top-level code and referenced
  it from the mock factory:

  ```ts
  const clients: FakePusher[] = [];
  class FakePusher { /* records subscribe/bind/unbind_all/... */ }
  vi.mock('pusher-js', () => ({ default: FakePusher }));
  ```

  Vitest hoists every `vi.mock` call above all other top-level statements,
  so when the hook imports `pusher-js` the factory runs while `FakePusher`
  is still in its temporal dead zone. The AI wrote the file in source order
  and ignored the hoisting rule.
- **Risk:** The whole suite fails at load time as soon as a real
  implementation imports `pusher-js`, so the contract test cannot turn
  green and blocks Task 1.4. Worse, the defect hid during the Task 1.3 red
  proof: the throwaway stub never imported `pusher-js`, the factory never
  ran, and the 4 red cases looked like valid assertion failures.
- **Detection Method / DevTools Proof:** Found in Task 1.4 verification.
  `npx vitest run` with the real hook: `Test Files 1 failed | 1 passed`,
  suite error `ReferenceError: Cannot access 'FakePusher' before
  initialization` ("If you are using "vi.mock" factory, make sure there are
  no top level variables inside, since this call is hoisted"). Re-running
  the original test file from `be2533b` against the hook reproduces the same
  error, so the cause is the test file, not the hook.
- **Engineering Refactor / Manual Fix:** Create `clients` and `FakePusher`
  inside `vi.hoisted(() => { ... return { clients, FakePusher }; })`, which
  Vitest evaluates before the hoisted mocks, and derive the instance type
  with `InstanceType<typeof FakePusher>`. No assertion changed (commit
  `b23aa22`).
- **Verification Evidence:** Before: `Test Files 1 failed | 1 passed (2)`,
  `Tests 7 passed (7)` (the hook suite never ran). After, with the real hook
  (commit `75e37dd`): `Test Files 2 passed (2)`, `Tests 11 passed (11)`;
  `tsc --noEmit` and ESLint clean. The fixed test is still red against the
  throwaway stub (`Tests 4 failed (4)`), so it still catches a hook that
  opens no socket.

## AI Failure 02: beforeEach returns the sign spy, so Vitest calls it as a teardown

- **AI Prompt:** Task 2.1: fail test for `POST /api/v2/media/sign`: 401
  without / with a bad token and nothing signed, 400 for bad MIME type or
  size, 200 with a presigned PUT that signs content-type and content-length.
- **AI Generated Code:** `server/media/media-api.test.ts` (commit `6101e9d`)
  spied on the storage and cleared the spy with an expression-bodied arrow:

  ```ts
  const signSpy = vi.spyOn(storage, 'signUpload');
  beforeEach(() => signSpy.mockClear());
  ```

  `mockClear()` returns the spy itself, so the hook returns a function.
  Vitest treats a function returned from `beforeEach` as that test's
  teardown and calls it after every test, here with no argument, so the
  real `signUpload(undefined)` runs. The AI copied the Lab 5 one-liner
  `beforeEach(() => Message.deleteMany({}))`, which returns a query
  (awaited, not called), without checking what the new expression returns.
- **Risk:** Every test in the file fails even when the route is correct,
  so the contract test cannot turn green and blocks Task 2.2. The failure
  points at `storage.ts` (`Cannot destructure property 'key' of
  'undefined'`), which invites a wrong fix in production code, for example
  making `signUpload` accept `undefined`.
- **Detection Method / DevTools Proof:** Found in Task 2.2 verification.
  With the real route the run was `Tests 10 failed`, every failure with
  `TypeError: Cannot destructure property 'key' of 'undefined'` at
  `signUpload server/media/storage.ts:38`, including the 401 test whose
  route never reaches storage. Only the test file could call `signUpload`
  without arguments; changing the hook to a block body (returns
  `undefined`) and nothing else turned all 10 green, which confirms the
  cause.
- **Engineering Refactor / Manual Fix:** `beforeEach(() => {
  signSpy.mockClear(); });` with no assertion changed (commit `5fdc888`).
  The red proof of Task 2.1 still stands: its throwaway stub's
  `signUpload` was `async () => ''`, so the stray teardown call did not
  cause those failures.
- **Verification Evidence:** Before: `Tests 10 failed (10)` in the media
  suite. After, with the implementation (commit `265dbd3`): `Test Files 5
  passed (5)`, `Tests 33 passed (33)`; `tsc --noEmit` and ESLint clean.
  End-to-end on the running API with a real Auth Emulator token: no token
  401, forged token 401, `image/gif` 400, 6 MiB 400, valid request 200,
  presigned PUT to RustFS 200, public GET 200 (12 bytes).

## AI Failure 03: avatar test passes a SharedArrayBuffer-capable view to Blob

- **AI Prompt:** Task 2.6: fail test for `POST /api/v2/media/avatar`
  (multer): 401, 413 over 5 MiB, 400 for a GIF and for an executable
  renamed `.png`, 201 with a URL for a real PNG / JPEG / WebP.
- **AI Generated Code:** `server/media/avatar-api.test.ts` (commit
  `2e10b2a`) typed the upload helper's buffer with the bare generic and
  passed it straight to `Blob`:

  ```ts
  function upload(file: { data: Uint8Array; type: string; name: string } | null, ...) {
    form.append('avatar', new Blob([file.data], { type: file.type }), file.name);
  ```

  Since TypeScript 5.7, `Uint8Array` without a type argument means
  `Uint8Array<ArrayBufferLike>`, which includes views over a
  `SharedArrayBuffer`. The DOM `BlobPart` type only accepts views backed by
  a plain `ArrayBuffer`, so the call does not type-check. Vitest strips
  types without checking them, so the suite ran green and hid the error.
- **Risk:** `npm run typecheck` (`tsc --noEmit`), the first CI quality gate
  of slide 15 / 32, fails on `main`, so every later pull request would be
  blocked by a test file, and the "zero type errors" claim of the rubric is
  false.
- **Detection Method / DevTools Proof:** Found in Task 2.7 verification:
  `npx vitest run` gave `Tests 51 passed (51)`, but `tsc --noEmit` reported
  `server/media/avatar-api.test.ts(67,37): error TS2322: Type
  'Uint8Array<ArrayBufferLike>' is not assignable to type 'BlobPart' ...
  Type 'SharedArrayBuffer' is missing the following properties from type
  'ArrayBuffer'`.
- **Engineering Refactor / Manual Fix:** Declare the parameter as
  `Uint8Array<ArrayBuffer>`; the `bytes()` helper already builds
  `new Uint8Array(size)`, whose inferred type is ArrayBuffer-backed. No
  assertion changed (commit `4d828a5`).
- **Verification Evidence:** Before: `tsc --noEmit` 1 error (TS2322). After
  (commit `6ea1a41`): `tsc --noEmit` 0 errors, ESLint clean,
  `Test Files 7 passed (7)`, `Tests 51 passed (51)`.

## AI Failure 04: qa agent test calls tool execute without the required context

- **AI Prompt:** Task 3.5: fail test for the bounded QA agent with the
  AI SDK mock model: 15-step cap, `applyPatch` held for approval,
  read-only tools free, `applyPatch` confined to the project root.
- **AI Generated Code:** `agent/qa-agent.test.ts` (commit `bc918bb`) called
  the tool directly with the execution options of AI SDK 5/6:

  ```ts
  applyPatch.execute?.({ path: '../escape.txt', content: 'x' },
    { toolCallId: 't1', messages: [] })
  ```

  In AI SDK 7.1 `ToolExecutionOptions` also requires `context`. The red
  proof only ran ESLint on the test and Vitest against a stub; neither
  type-checks, so the error stayed hidden, as in Failure 03.
- **Risk:** `npm run typecheck` fails on `main`, so the CI type gate
  (slide 32) blocks every later change; the same class of defect as
  Failure 03, which shows the red-phase check was incomplete.
- **Detection Method / DevTools Proof:** Task 3.6 verification: Vitest
  `Tests 89 passed (89)`, but `tsc --noEmit` reported
  `agent/qa-agent.test.ts(134,9): error TS2345: ... Property 'context' is
  missing in type '{ toolCallId: string; messages: never[]; }' but required
  in type 'ToolExecutionOptions<NoInfer<Context>>'`.
- **Engineering Refactor / Manual Fix:** Pass `context: {}` in the options;
  no assertion changed (commit `aaa842c`). Process fix: from Task 3.7 on,
  the red proof runs `tsc --noEmit` against the throwaway stub as well, so
  a test that does not type-check cannot be committed.
- **Verification Evidence:** Before: `tsc --noEmit` 1 error (TS2345). After
  (commit `a3c8b27`): `tsc --noEmit` 0 errors, ESLint clean,
  `Test Files 11 passed (11)`, `Tests 89 passed (89)`.

## AI Failure 05: upload form overflows at 375 px with Linux fonts

- **AI Prompt:** Task 1.8: social evidence feed shell with stories, upload
  form shell and post stream; CSS Modules, `@container`, 44 px targets,
  zero horizontal scroll at 375 px.
- **AI Generated Code:** `src/components/Feed.module.css` (commit
  `990ced1`, carried into the Sprint 2 form) laid out the form and each
  field as grids with the implicit `auto` column:

  ```css
  .uploadForm { display: grid; gap: 0.75rem; }
  .field { display: grid; gap: 0.25rem; }
  ```

  An `auto` grid column never shrinks below the min-content width of its
  items. A native file input's min-content width comes from its button and
  "No file chosen" text, so it depends on the installed font. With Windows
  fonts it fit in 375 px; with the wider Linux default it did not. The AI
  checked the layout on one machine only and treated "0 px overflow" as a
  property of the CSS rather than of the CSS plus the font.
- **Risk:** Horizontal scrolling on phones whose system font is wide
  (WCAG 1.4.10 Reflow fails); the bug is invisible on the developer's
  machine, so manual checks keep passing.
- **Detection Method / DevTools Proof:** The Playwright suite (Task 3.8)
  passed locally but failed in GitHub Actions run 48757401250 (Ubuntu):
  `has no horizontal scroll at 375 px` -> `Expected: 0, Received: 23`.
  Reproduced locally by forcing a wide font: with Verdana the overflow was
  37 px and the overflowing elements were `.field`, its `label`, the file
  `input` and the `textarea`, all 364 px wide (right edge 397 px).
- **Engineering Refactor / Manual Fix:** `grid-template-columns:
  minmax(0, 1fr)` on `.uploadForm` and `.field`, so the column may shrink
  to the panel and the input follows (commit `1e9c210`).
- **Verification Evidence:** After the fix, at 375 px: overflow 0 px with
  the default font, Verdana and Courier New (file input 294 x 44 px in all
  three); local Playwright `6 passed`; GitHub Actions run 48757915134 green,
  Playwright `6 passed`, Vitest `89 passed`.

## AI Failure 06 (HW 2): browser-backed unit tests run before CI installs Chromium

- **AI Prompt:** H2.5 / H2.6: `audit_wcag_route({ url })` opens the page in
  headless Chromium and reads `locator('body').ariaSnapshot()`; the server
  test drives it against a local HTTP fixture.
- **AI Generated Code:** `mcp-audit-server/src/server.test.ts` (commit
  `fac59e6`) and `operations.ts` call `chromium.launch()` from Vitest,
  while `.github/workflows/ci.yml` (Sprint 3, task 3.9) installed
  Chromium only after the Vitest step, for the Playwright e2e suite:

  ```yaml
  - name: Unit and API tests
    run: npm test
  - name: Install Playwright Chromium
    run: npx playwright install --with-deps chromium
  ```

  Locally the browser was already in the Playwright cache, so every run
  passed. The AI added a browser dependency to the unit-test layer without
  checking the order in which CI provisions it.
- **Risk:** The pull request's CI is red, and a reviewer might read the
  failure as a broken tool rather than a missing browser. If the step had
  been skipped instead of failing, the route audit would have gone
  untested in CI.
- **Detection Method / DevTools Proof:** GitHub Actions run 50824208572
  (PR #2, commit `e31eef4`) failed in "Unit and API tests": `passes a
  clean page` -> `expected true to be falsy`, and `finds the planted
  defects` -> `Cannot read properties of undefined (reading 'url')`. The
  tool's stderr in the same log shows the cause: `browserType.launch:
  Executable doesn't exist at
  /home/runner/.cache/ms-playwright/chromium_headless_shell-1259/...`.
  The other 11 server tests, which do not open a browser, passed.
- **Engineering Refactor / Manual Fix:** Move "Install Playwright
  Chromium" before "Unit and API tests" in `ci.yml`, with a comment on why
  (commit `eedb626`).
- **Verification Evidence:** GitHub Actions run 50824507635 on `eedb626`
  green: Vitest `14 files, 112 passed`, Playwright `8 passed`.

## AI Failure 07 (HW 1): publish result commits before the optimistic revert

- **AI Prompt:** H1.2: optimistic publishing with React 19 `useOptimistic`
  inside the form's transition; a failed sign, PUT or POST removes the
  pending card and shows the error in `role="alert"`.
- **AI Generated Code:** `src/components/EvidenceUploadForm.tsx` (commit
  `008c6e1`) wrapped only `onPublished` in a nested `startTransition`; the
  form status updates after the `await`s stayed plain updates:

  ```tsx
  startTransition(() => onPublished?.(post));
  form.reset();
  setState({ status: 'success' });
  } catch (err) {
    setState({ status: 'error', message: ... });
  }
  ```

  An update made after an `await` inside an async transition is no longer
  part of it, so React commits it at once, while the optimistic state only
  reverts when the whole async action finishes. The AI applied the rule to
  one update and not to the two next to it.
- **Risk:** For one commit the page shows the error alert next to a card
  that still says "Đang đăng...", which tells a screen-reader user two
  contradicting things; on success the "Đã đăng" status can appear before
  the card is replaced. It also made the HW 1 test flaky.
- **Detection Method / DevTools Proof:** During the HW 3 pipeline run,
  `npm test` failed once in three full runs:
  `removes the pending card and alerts when signing fails` ->
  `expected [ <article …> ] to have a length of +0 but got 1` (the pending
  card was still there when the alert appeared). The test passed 5 of 5
  times on its own. A throwaway probe test with a `MutationObserver` on
  the form recorded every DOM state: with the old code, a state with the
  alert and an `article[aria-busy="true"]` at the same time occurred in
  5 of 5 runs, so the overlap is deterministic and only the test's timing
  of observing it varied.
- **Engineering Refactor / Manual Fix:** Wrap the post-`await` success and
  error updates in `startTransition` too, so they commit together with the
  optimistic revert (commit `6c1a9d0`).
- **Verification Evidence:** The same probe recorded 0 overlapping states
  in 5 of 5 runs after the fix; `npm test` 134 passed in 4 of 4 full runs;
  Playwright 13 passed.

## AI Failure 08 (HW 2): WCAG audit misses YAML single-quoted snapshot lines

- **AI Prompt:** H2.1: a pure `findAriaViolations(yaml)` over Playwright's
  `locator('body').ariaSnapshot()` for unnamed controls, unlabelled
  fields and heading structure.
- **AI Generated Code:** `mcp-audit-server/src/aria-violations.ts` (commit
  `580534b`) matched every line with
  `/^\s*- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?.../`. The AI assumed every node
  line starts with `- role`, and its fixtures were written by hand in that
  shape. Playwright writes the snapshot as YAML, and YAML single-quotes a
  line whose text holds `": "`:
  `- 'heading "Man Dan FC: chuỗi thua và cuộc đua trụ hạng" [level=1]'`.
  Such a line never matched, so the node was silently skipped.
- **Risk:** Wrong results both ways: a real h1 is missed (false
  `missing-h1`), and an unnamed button or unlabelled field on a quoted line
  is never reported, so the "zero violations" gate in `AGENTS.md` could
  pass a page that fails it.
- **Detection Method / DevTools Proof:** In the HW 3 pre-PR gate,
  `audit_wcag_route` reported `missing-h1` (line 0) for
  `http://localhost:5175/?view=tracker`, while the aria snapshot of the
  same page showed `'heading "Man Dan FC: chuỗi thua ..." [level=1]'` as
  the first child of `main`: the h1 exists and only its line is quoted.
  The red test (commit `02c4987`) reproduced it: `missing-h1` instead of the
  planted `unnamed-control` on a quoted line.
- **Engineering Refactor / Manual Fix:** Unquote a single-quoted line
  (`''` stands for `'`) before matching the node (commit `5eb38ff`).
- **Verification Evidence:** Audit server tests 37 passed; on the preview
  `audit_wcag_route` reports 0 violations for `/` and `/?view=tracker`;
  `scan_env_secrets` on `.` reports 115 files, 0 findings.

## AI Failure 09 (Bonus A1): the posts delta drops the clientRequestId

- **AI Prompt:** A1.4: hide a pending card as soon as its post is in the
  feed, whichever of the 201 and the Pusher delta comes first.
- **AI Generated Code:** `src/components/EvidenceFeed.tsx` (commit
  `3e09b22`) hides a pending or queued card whose id is in
  `posts.map((p) => p.clientRequestId)`, and the server saves the id
  (`1851640`). The AI never extended the change stream mapping in
  `server/posts/change-stream.ts`, which still built the delta from six
  fields, so a Pusher delta never carried `clientRequestId`. The feed
  tests passed because they fed hand-written deltas that already had it.
- **Risk:** In a real browser, a delta that lands before the 201 shows the
  post next to its still-pending card until the 201 arrives; for an
  offline-queued item flushed from another tab, the "Chờ đồng bộ" card
  stays next to the published post until that tab's own flush settles.
  The A1 contract and PR #5 claimed the opposite.
- **Detection Method / DevTools Proof:** Reading `server/posts/` while
  adding the A2 `removed` delta: `toEvent` has no `clientRequestId`. The
  red test (commit `20a6615`) feeds a saved document with an id through
  the mapping and the parsed event has no `clientRequestId`.
- **Engineering Refactor / Manual Fix:** The mapping (`toPostEvent`) adds
  `clientRequestId` when the document has one; seed posts keep no key
  (commit `f6e803b`).
- **Verification Evidence:** Vitest server/posts 22 passed. Real stack: a
  pusher-js client on soketi saw the `posts/inserted` delta of a post
  published from the UI carry the same `clientRequestId` as the request
  body (`docs/VERIFICATION.md`, Bonus A2).

## AI Failure 10 (Bonus A3): the reviewer calls the Interactions API on the wrong version

- **AI Prompt:** A3.6: drive the read-only MCP tools from Gemini through
  the `@google/genai` Interactions API.
- **AI Generated Code:** `agent/pr-reviewer/main.ts` (commit `a26b1fc`)
  built `new GoogleGenAI({ apiKey })` with the SDK's default API version.
  The AI checked the request types but had no key to make a real call, and
  its local smoke run with an invalid key stopped at the 400 for the key,
  before the model lookup.
- **Risk:** The reviewer failed on every PR, so the workflow posted no
  review at all.
- **Detection Method / DevTools Proof:** The first live run on PR #7 (with
  the real `GEMINI_API_KEY`) failed with "Model 'gemini-flash-latest' not
  found. If this model or capability is only available in v1beta, set the
  API version to 'v1beta'".
- **Engineering Refactor / Manual Fix:** `apiVersion: 'v1beta'`,
  overridable with `GEMINI_API_VERSION` (commit `4e4db4e`).
- **Verification Evidence:** The next run of `PR review` wrote "review
  written: 5 tool call(s), finished" and posted the table on PR #7.

## AI Failure 11 (Bonus A3): measure_web_vitals clicks a disabled button

- **AI Prompt:** A3.4: an INP sample from one click on the first button
  in `main`.
- **AI Generated Code:** `mcp-audit-server/src/operations.ts` (commit
  `1681707`) clicked `page.locator('main button').first()`. The AI's test
  pages had only enabled buttons. On the feed, the first button in `main`
  is the publish button, disabled while signed out, and Playwright waits
  for a disabled button to become clickable until its 30 s timeout.
- **Risk:** The tool never measured the feed: every call took 30 s and
  came back as an error, so the reviewer reported a failure instead of
  Web Vitals for the main page.
- **Detection Method / DevTools Proof:** The Gemini reviewer's own comment
  on PR #7: "`measure_web_vitals` failed: locator.click: Timeout 30000ms
  exceeded", with the model naming the disabled submit button as the
  cause. The red test (commit `f6a52e4`) reproduced it: the call hangs past
  the test timeout on a page whose first button is disabled.
- **Engineering Refactor / Manual Fix:** Click `main button:enabled`
  (commit `f9acbcf`).
- **Verification Evidence:** MCP tests 49 passed; the next reviewer run
  reported `/` with LCP 156 ms, CLS 0, interaction "Thích" 16 ms.

## HW 3 Post-mortem (H3.10): Production deployment on Render

- **Scope:** Deploying the root app (`server/` + `dist/`) to
  `https://webdev-lab06.onrender.com` with Atlas, PostgreSQL (Neon),
  Pusher `ap1`, Firebase Auth, Supabase Storage (S3-compatible), and
  Sentry.
- **Catch during verification:** On the initial live deploy, `curl -I`
  against `/api/health` showed `img-src 'self' blob: data:;` in the
  `Content-Security-Policy` header without the storage CDN origin, because
  `CDN_BASE_URL` was missing/unparseable by `URL.canParse()` in
  `server/security-headers.ts`. Setting `CDN_BASE_URL` to
  `https://vneokfvyjjabbtelgwgc.supabase.co/storage/v1/object/public/lab6-evidence`
  on Render resolved the header and allowed uploaded images to load.
- **Storage note:** Cloudflare R2 required a payment method to activate;
  Supabase Storage's S3-compatible endpoint (`S3_FORCE_PATH_STYLE=true`)
  worked without changing any application code.
