# Live Defense & Interview Prep (Lab 06)

Answers for the slide 18 phases and the slide 28 challenge bank, taken
from this repository's own code. Phase 1 is closed-book: the answers here
are for study, not for reading aloud.

## Ex 3.2: where this repo shows the six differentiators (slide 16)

| Differentiator | Evidence in this repo |
|---|---|
| Strict typing + runtime schemas | `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`); Zod at every trust boundary: `src/types/post.ts`, `server/media/routes.ts`, `server/posts/routes.ts`, `src/api/upload.ts` |
| Modern components | React 19 + Vite 8, native `<dialog>`, `useId` labels, CSS Modules with `@container` (`src/components/Feed.module.css`) |
| Backend security | Firebase ID-token guard (`server/middleware/verify-firebase-token.ts`), presigned PUT with signed type and size, multer limits + magic bytes |
| CI/CD | Vitest (unit, API, MCP, agent), Playwright e2e (`tests/e2e/feed.spec.ts`), `.github/workflows/ci.yml` |
| AI verification discipline | Contract -> red -> green per task; `docs/AI_FAILURE_AUDIT.md` (5 caught AI defects) |
| MCP tooling + accessibility | `mcp-audit-server/` (MCP v2, stdio), `agent/` (bounded `ToolLoopAgent`), WCAG checks in Playwright |

## Phase 1: architectural scoping (60 s, from memory)

**Upload boundary.** The browser never sends media through the API.
1. Client validates type and size (`validateUploadFile`, `src/api/upload.ts`).
2. `POST /api/v2/media/sign` with a Firebase ID token. The server verifies
   the token, Zod-checks `{ mimeType, size }` (JPEG/PNG/WebP, 1 B-5 MiB,
   integer), builds the key itself (`evidence/<uid>/<time>-<uuid>.<ext>`)
   and returns a presigned PUT that expires in 120 s
   (`server/media/routes.ts`, `server/media/storage.ts`).
3. The browser PUTs the bytes straight to the bucket (XHR, for progress).
4. `POST /api/v2/posts` stores only `{ caption, mediaUrl }`; the author
   comes from the token, and `mediaUrl` must start with `CDN_BASE_URL/`
   (`server/posts/routes.ts:29`).
5. The change stream pushes the new post to every client over Pusher.

**Why GridFS is gone.** GridFS streams every byte through the Node process
and stores media in MongoDB: the API pays CPU, memory and bandwidth per
upload, the database grows with binaries, and the old packages
(`gridfs-stream`, `multer-gridfs-storage`) are unmaintained. Object storage
plus a CDN serves media without touching the API; MongoDB keeps a URL.

**Why presigned URLs prevent arbitrary writes.** The URL is an HMAC over
method, bucket, key, expiry and the signed headers. The client cannot
choose the key (server-generated, inside its own uid prefix), cannot
change `Content-Type` or `Content-Length` (both signed:
`signableHeaders`, `server/media/storage.ts:48`; checked live: larger body
403, other type 403), and cannot reuse it after 120 s. Bucket credentials
never leave the server.

**Known limit.** Storage cannot sniff magic bytes on a presigned PUT, so a
client may upload non-image bytes under a signed image type. The avatar
route, which receives bytes itself, does check them (Challenge A).

## Phase 2: bounded AI debugging (likely injected faults)

| Injected fault | Where it shows | How to verify the patch |
|---|---|---|
| Delta merge without `_id` de-duplication | duplicate cards, React duplicate-key warning | `src/feed/merge-post-delta.test.ts` "ignores a duplicate _id" |
| `setPosts([doc, ...posts])` (stale closure) | lost inserts on bursts | `src/hooks/useSocialFeed.test.tsx` delivers several events |
| Hook deps `[posts]` instead of `[]` | one socket per render | Playwright "opens one real-time socket per page load" |
| Missing `unbind_all`/`unsubscribe`/deferred `disconnect` | leaked sockets, Lab 5 failure 01 | hook unmount test |
| Invalid Zod schema in an MCP tool (e.g. raw shape, wrong type) | `listTools` without `outputSchema`, client parse error | `mcp-audit-server/src/server.test.ts` lists schemas |
| `console.log` in the MCP server | client JSON-RPC parse error | stdio smoke run: stderr only carries the start line |

Method: ask the agent for the location and a minimal patch, check its
reasoning against the contract, run the failing test first, then the full
pipeline (`typecheck`, `lint`, `test`, `playwright`).

## Phase 3: ownership & defense

- **Commit history.** Every feature has `test(...)` (red) before `feat(...)`
  (green); AI defects caught after commit have `fix(...)` +
  `docs(audit)` pairs (failures 01-04).
- **Type choices.** `Post` is `z.infer` of the schema, so the type and the
  runtime check cannot drift. `UploadState`/`FeedState` are discriminated
  unions, so "loading with an error message" cannot be represented.
  `Uint8Array<ArrayBuffer>` (Failure 03) is needed because `BlobPart` rejects
  shared-buffer views.
- **Teardown.** `useSocialFeed` (`src/hooks/useSocialFeed.ts:21-25`):
  `unbind_all`, `unsubscribe`, then `disconnect` on the next tick so the
  unsubscribe frame is sent before the socket closes. `FeedLoader` aborts
  its fetch; `EvidenceUploadForm` aborts a running PUT on unmount;
  `watchPosts` returns a close function used on SIGTERM.
- **Guardrails.** Zod on every body (`ZodError` -> 400, `server/app.ts:23`);
  author fields only from the verified token; JSON body limit 16 kB; CORS
  pinned to `CLIENT_ORIGIN`; agent capped at 15 steps with `applyPatch`
  behind `user-approval` and confined to the project root.

## Slide 28 challenge bank

### A. Media upload vulnerability (GHSA-qvfw-j98x-7q72)

`server/media/avatar.ts`: `multer ^2.5.0` (>= 2.3.0), `memoryStorage`,
`limits: { fileSize: 5 MiB, files: 1 }` (line 26, `LIMIT_FILE_SIZE` ->
413), synchronous `fileFilter` that rejects any MIME type outside the
allow-list (line 27). The magic-byte check (`detectImageType`, line 68)
runs on the buffer because `fileFilter` is called before any bytes are
read; nothing is written to storage until the declared type matches the
signature. Tests: `server/media/avatar-api.test.ts` (413, GIF, `MZ`
executable renamed `.png`, PNG declared as JPEG).

### B. Change stream feed race

`src/feed/merge-post-delta.ts:11`:
`prev.some((p) => p._id === doc._id) ? prev : [doc, ...prev]`, called from
a functional updater (`src/hooks/useSocialFeed.ts:17`), so concurrent
events never read a stale array. This app does not render optimistically:
the uploader's post arrives through the same delta as everyone else's, so
there is a single source and no duplicate mount. If optimistic rendering
is added, the optimistic card must use the server `_id` returned by
`createPost`, and the same `some` check drops the echo.

### C. MCP JSON-RPC contract

`mcp-audit-server/src/server.ts`: both tools declare `inputSchema` and
`outputSchema` (Zod 4, line 51), return `structuredContent` plus a text
copy (line 70), and report findings or bad input as `isError: true`
instead of throwing. `src/index.ts` logs only with `console.error`;
stdout carries JSON-RPC alone (verified over stdio).

### D. 90-second PR audit (the three defects)

1. **No `response.ok` check**: every client call goes through `readJson`
   (`src/api/posts.ts:6-8`), which throws on non-2xx; tests cover 401/500
   (`src/api/upload.test.ts`).
2. **Stale closure in `useEffect`**: state updated from a value captured at
   subscribe time; fix with a functional updater and stable deps (see B).
3. **No runtime validation of `req.body`**: every route parses with Zod
   before use (`server/posts/routes.ts:43`, `server/media/routes.ts`), and
   ignores extra fields.
