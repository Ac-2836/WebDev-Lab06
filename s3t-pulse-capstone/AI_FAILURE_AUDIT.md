# AI_FAILURE_AUDIT.md: S3T Pulse capstone

Defects the AI introduced in already committed capstone code and a check or
a human caught. Numbering continues from `../docs/AI_FAILURE_AUDIT.md`
(entries 01-11: In-class, homework and bonus homeworks).

## AI Failure 12 (Capstone): closing the Pusher socket while the subscription was pending

- **AI Prompt:** C2.4: one `pulse` subscription for the reel feed; close
  the socket when the last listener leaves.
- **AI Generated Code:** `apps/web/src/realtime/pulse-channel.ts` (commit
  `dfcdcd4`) counted listeners and, at zero, called
  `client.unsubscribe('pulse')` and then `client.disconnect()` in the same
  tick.
- **Risk:** Every route change from the feed right after it loaded logged a
  console error, and the next page that needed realtime had to open a new
  socket. Console errors fail the e2e gate.
- **Detection Method / DevTools Proof:** The new e2e case "dossier: opens
  from a reel and lists its evidence" (commit `a20bec8`) failed on the
  console error `WebSocket is already in CLOSING or CLOSED state.`, 3 of 3
  runs. Root cause, proven by elimination and in the library source:
  without the `disconnect()` the case passed, and without the
  `unsubscribe()` it passed too; only both together fail. In pusher-js
  (`core/pusher.ts`, `core/channels/channel.ts`) an unsubscribe while
  `subscriptionPending` only sets `subscriptionCancelled`; when
  `subscription_succeeded` arrives it then sends the unsubscribe frame, by
  then on the socket that `disconnect()` had started closing.
- **Engineering Refactor / Manual Fix:** One socket and one `pulse`
  subscription for the app's lifetime; leaving a page only unbinds its
  handlers (commit `53a9800`).
- **Verification Evidence:** Before: e2e 14/15, the dossier case 0/3.
  After: e2e 15/15, the dossier case 3/3 with `--repeat-each 3`; web unit
  tests 59/59.
