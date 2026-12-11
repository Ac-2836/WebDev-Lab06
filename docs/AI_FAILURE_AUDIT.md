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
