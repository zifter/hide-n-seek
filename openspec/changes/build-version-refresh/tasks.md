# Tasks

## 1. Build id and handshake

- [x] 1.1 Build id baked into the client and the Worker; `join`/`rejoin` carry the client's build; the welcome and `/api/features` carry the server's; verify protocol tests (kept, malformed dropped) and DO tests (welcome and features carry the build)

## 2. Reload

- [x] 2.1 `VersionWatch`: reload once at a safe moment, prompt mid-round and reload when safe, loop guard (one attempt per build, at most two until a match, prompt when storage cannot persist), `dev` never differs; verify unit tests and App tests (a delayed title answer after entering a room, the title as a safe moment, writes rejected, the storage getter denied)
- [x] 2.2 Rejoin after a reload in the lobby and mid-round keeps the player and seat; verify DO tests over real sockets (mid-round: the seed equals the position the server last accepted, same role and round)
- [x] 2.3 Build label outside rounds; the prompt in both languages, placed under the timer; join retries carry the build too; verify the i18n key test, a socket test of the retry payload, and screenshots at 844x390 and 1280x720 in both languages

- [x] 2.4 Boot watchdog: a failed app script reloads once (marker read back), then offers a reload; never after the app started; failed stylesheets never reload; 15 s without a started app or a startup error offers one (recreating the splash); the splash stays until the first screen is mounted; verify unit tests of the inline script and browser tests on the production build in Chromium and WebKit (CSS failing: one navigation; JS failing: one retry then the button; writes dropped: the button, no reload; mount failure: the button; a room link with a stalled lookup: the splash stays and offers a reload at 15 s; a room link whose first screen throws: the button; an unrelated failing script while the bundle loads: no reload)
- [x] 2.5 Guarded storage reads the real storage when writes fail and sees its own pending writes and deletions; verify Session tests (full quota with a stored token; a later failed token write) and an App test that a readable token rejoins

## 3. Caching

- [x] 3.1 The art manifest and provenance revalidated, not immutable; verify a test over `public/_headers` and the asset names
- [ ] 3.2 After the next deploy: confirm with `curl -I` that `/assets/manifest.json` is `no-cache` and that a page left open reloads into the new build (owner's deploy)
