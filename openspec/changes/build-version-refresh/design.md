# Design: Returning players always get the new build

## Decisions

### D1. One build id, baked at build time
`define: { __BUILD__ }` in `vite.config.ts` reaches both bundles (the Cloudflare Vite plugin builds
the Worker with the same config). The id is the first 7 characters of `BUILD_SHA` or `GITHUB_SHA`
(the deploy job runs on GitHub Actions), else `git rev-parse --short=7 HEAD`, else `dev`. Tests and
unbuilt runs see `dev`, which never triggers a reload.

### D2. Where the client learns the server's build
The welcome (every join and rejoin) and `/api/features` (the title screen asks it already for the
bots flag; now `cache: "no-store"`). The client sends its own build on join and rejoin, so the
server's logs and later tooling can tell old clients apart; the server answers with its build either
way, and the client decides.

### D3. When to reload
Safe moments are the title, the lobby and results. There a reload interrupts nothing, and the
token in sessionStorage brings the player straight back to the same seat. The title counts as a
safe moment whenever it is shown, also when the player comes back to it from a room. During hiding
and seeking the client never reloads: it shows a prompt, and reloads when the phase turns safe.

The title's `/api/features` answer counts only while the title is still shown and no room is open:
a late answer must never reload a page that has entered a round, and a room's welcome is the
authority inside a room.

Loop guard: before an automatic reload the tab records the build it reloads for
(`nooks:reloadAttempts`, a list). Each build gets one automatic attempt, and at most two attempts
happen until the page runs the server's build (a confirmed match clears the list). The record must
be written and read back first; when it cannot persist (sessionStorage denied, full, or failing
later), the page prompts instead of reloading. The same guarded storage adapter holds the room
token for Session, so a page that could not keep its seat never reloads on its own.

### D3a. Where the prompt sits
Under the round timer and its phase line, centred, at most 46% of the width: clear of the timer, the
top corners (stats, coins, pause) and the bottom-corner touch controls, on desktop and phones, in
both languages.

### D3b. The boot splash never spins forever
Production report of 2026-12-20: the first load right after a deploy hung on the splash ("Загружаем ·
Loading") until a manual reload. The splash used to be removed by the app's first route, so a failed
app bundle (for example a request answered 404 while a deploy propagates) left it spinning with no
way out. An inline watchdog in `index.html` (before the bundle) now guards the start:
- until the app has started, a failed entry script (the first module script with a src; other
  scripts do not count) reloads once by itself, but only when its marker
  (`nooks:bootRetry`) reads back from sessionStorage; otherwise, and after that one retry, it shows
  "Не загрузилось · Failed to load" with a reload button;
- if the app has not started after 15 s, it shows a reload button and keeps loading underneath;
- a failed stylesheet never reloads (the app still starts);
- `main.ts` removes the splash only after the first screen is mounted (`App.route()` resolves then; a
  room link mounts after its lookup, and a stalled lookup keeps the splash, whose timer offers a
  reload), then calls `__nooksStarted`:
  from then on the watchdog never reloads anything and its timer is cleared;
- a startup error, also one while a room link mounts (the route promise rejects), calls `__nooksBootFail`, which shows the reload button, recreating the splash if it
  is already gone.
The local repro over a throttled cold cache did not hang. The failure paths are tested in real
browsers (Chromium and WebKit) on the production build (`test/ui/boot.spec.ts`).

### D3c. The guarded storage reads the real storage
The guarded adapter keeps reading sessionStorage even when its probe write fails (a full quota still
lets a stored seat token be read and rejoined), and reads see this page's own writes and deletions
first, from memory, so a token whose write failed is still the one this page uses. Automatic reloads
stay off as soon as any write failed.

### D4. Caching
`/` and `/index.html` stay `no-cache`. `/assets/*` stays immutable for the hashed build output.
`/assets/manifest.json` and `/assets/provenance.json` detach that rule (`! Cache-Control`) and are
`no-cache`. A test parses `public/_headers` and checks that every other file under `public/assets`
has a content hash in its name.

## Risks / Trade-offs

- A reload in the lobby drops the lobby screen for a moment; the seat is kept.
- Players with JavaScript blocked from sessionStorage (private modes) get the prompt instead of a
  silent reload, because the loop guard falls back to memory.
