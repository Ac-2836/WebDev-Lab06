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

## AI Failure 13 (Capstone): reel feed shifted the layout when the cards arrived

- **AI Prompt:** C2.3: handcam reel feed from `GET /api/reels`, mobile
  first, Lighthouse performance in the verification.
- **AI Generated Code:** `apps/web/src/pages/ReelsPage.tsx` (commit
  `dfcdcd4`) rendered an empty feed grid while loading, then the cards.
- **Risk:** Cumulative Layout Shift above the 0.1 "good" limit on every
  load: what a user is about to tap moves. On desktop the score fell to
  Performance 77.
- **Detection Method / DevTools Proof:** Lighthouse 12.8.2 on the
  production preview, 3 runs per preset, fresh profile each: desktop CLS
  0.628 (all on `main#main`), mobile CLS 0.106 in 2 of 3 runs (on the
  footer). A `PerformanceObserver` for `layout-shift` in Chrome showed the
  footer moving from y 874 (1350 x 940) and y 736 (412 x 823) to off
  screen when `/api/reels` answered; the vertical scrollbar that then
  appeared moved the centred `main`.
- **Engineering Refactor / Manual Fix:** `84acc37` adds three
  `aria-hidden` placeholders with the card's video box while loading and
  `scrollbar-gutter: stable` on the root. Lighthouse still measured
  desktop CLS 0.053 on the footer (one placeholder row is shorter than a
  940 px viewport), so `8101ccf` makes the loading feed at least one
  viewport tall.
- **Verification Evidence:** Before: desktop CLS 0.628 / Performance 77
  (3 of 3 runs), mobile CLS 0.106 / 95. After: CLS 0 in all 6 runs,
  Performance 98 mobile and 100 desktop; e2e 15/15, web unit tests 59/59.

## AI Failure 14 (Capstone): no robots.txt, so the SPA answered with index.html

- **AI Prompt:** C1.2: scaffold the web app (`public/llms.txt` for agents).
- **AI Generated Code:** `apps/web/public/` (commit `8c47936`) had
  `llms.txt` but no `robots.txt`; the preview, like any SPA host, then
  served `index.html` for `/robots.txt`.
- **Risk:** Crawlers read an HTML page as robots rules; SEO 91.
- **Detection Method / DevTools Proof:** Lighthouse `robots-txt` audit,
  all 6 runs: "Syntax not understood" on line 1 `<!doctype html>`.
- **Engineering Refactor / Manual Fix:** `76ad981` adds
  `public/robots.txt` (`User-agent: *`, `Allow: /`).
- **Verification Evidence:** `curl /robots.txt` returns the two rules;
  SEO 100 in all 6 Lighthouse runs after.
