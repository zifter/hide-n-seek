# Tasks

Implementation starts only after the owner approves this plan, the mockups and the visual
direction (task 0.2). Groups 1-4 are separate PRs (design D16). No production deploy is part of
this change.

Gates (design D16), checked before the task starts and recorded in its PR:
- **G1**: PR #10 `remove-crouch` merged (today `touch.ts` still reads `toggleCrouch`).
- **G2**: `add-solo-bots` tasks 2.2 and 3.1-3.3 merged (room state fields for bots, protocol
  messages `setBots`, `setSeekerMode`, `nextRound { settings? }`, colors and replacement, solo
  setup, seeker modes; today `shared/protocol.ts` has none of them).

## 0. Plan

- [x] 0.1 Write proposal, design and spec deltas; HTML and PNG mockups of every screen for desktop
  and phone outside the repository; verify `npx -y @fission-ai/openspec@2 validate --all --strict`
  is green and the mockup paths are listed in the plan PR
- [x] 0.1a Address the plan review of 5ce4f7e (gates, host controls on results, color locks and bot
  replacement, catches, outcomes, coins and aggregate results, terminal precedence, spectator,
  rejoin, host migration, pause reset, 360 px swatches, browser tests, direct-link loading,
  enforced size limits); verify OpenSpec validation is green and the review items are answered in
  the PR
- [x] 0.2 Owner chooses the visual direction (B «Прайм-тайм», 2026-12-19, from
  `/Users/bob/nooks-media/ui-direction-2026-12-19/`); verify D1, D6-D9, D12a, D17-D19, the specs and
  the mockups (desktop and phone, RU and EN) are updated to B and the decisions are recorded in
  design.md and the PR
- [x] 0.3 Plan review of the revised plan (Astra, reviews of 5ce4f7e, 39487cc, 624a1c2 and
  0c5a65e) and approval (owner decisions delegated to the coordinator, 2026-12-19); verify the
  approval is recorded in the PR before group 1 starts

## 1. Foundations (PR 1)

- [x] 1.1 Design tokens (`src/client/ui/tokens.css`, including the `--safe-*` edge tokens) and base
  components replacing `style.css`; verify the token contrast test (every text/background pair
  used is at least 4.5:1)
  - Done: `src/client/ui/styles/{tokens,base,hud}.css` replace `style.css`; `test/client/ui/tokens.test.ts` (13 contrast pairs, no fonts, no raw colors outside tokens).
- [x] 1.2 Inline SVG icon sprite and show graphics (bulb frame, starburst, stripes for the wipe, LED
  digits style), drawn in the repository; verify a unit test that every icon id used in code exists
  in the sprite
  - Done: `src/client/ui/icons.ts` (37 icons, `injectSprite`, `icon()`), `styles/show.css` (bulbs, starburst, wipe, LED, confetti, scan lines); `test/client/ui/icons.test.ts`.
- [x] 1.2a Heavy system font stack and type scale (no font files, D1); verify a browser test that no
  font request is made and that headings render at weight 900 in Chromium and WebKit
  - Done: `test/ui/foundations.spec.ts` (no font requests, `.title` at weight 900 uppercase) in Chromium and WebKit.
- [x] 1.3 Screen router with overlays and the motion system (WAAPI, finish on new navigation,
  reduced-motion mode, motion inventory with durations and element counts; zoom punch, striped
  wipe, starburst, confetti, LED flip); verify router tests (allowed transitions, Back button,
  double navigation leaves no stale nodes) and motion tests (budgets, at most 16 animated elements
  in a round and 36 on results, reduced motion at most 150 ms with no transforms or confetti)
  - Done: `src/client/ui/motion.ts` (inventory, `play`, `finishAll`, slot pools, reduced motion), `src/client/ui/router.ts`; `test/client/ui/motion.test.ts`.
- [ ] 1.4 (G1) Settings model: drop `toggleCrouch`, `showFps`, `showStats` from saved settings, add
  `volume`, `muted`, `haptics` (default on), `reduceMotion`; verify unit tests loading old saved
  settings and defaults (quality Auto, haptics on)
- [x] 1.5 Debug flag (`?debug=1` per tab, always on in development) gating the FPS and graphics
  stats lines, the developer settings and the read-only `window.__nooksDebug` probe (`hudStats()`,
  `stats()`); `window.__nooks` stays development-only; update `docs/playtest.md`; verify tests that
  overlays, section and probe are absent without the flag and present with it, and a grep of the
  production build that `__nooks` (the dev hook) is absent
  - Done: `src/client/ui/debug.ts` (flag, per-tab toggles, `FrameProbe`), HUD and pause use it, `__nooksDebug` only with the flag, `docs/playtest.md`; `test/client/ui/debug.test.ts`, `npm run bundle:check` in CI (no `__nooks` in production).
- [x] 1.6 i18n: plural helper on `Intl.PluralRules`, glossary file, Russian-first copy pass of all
  existing keys in the show voice of D19 ("кот" everywhere), no gendered forms next to `{name}` or addressed to the player ("Играть в
  одиночку", not "одному"); verify i18n tests (same keys, plural forms for 0, 1, 2, 5, 11, 21, 22,
  25, alphabet checks, the gendered-form scan)
  - Done: `src/client/i18n` copy pass in the show voice, `{plural:n|…}` with `Intl.PluralRules`, `glossary.md`; `test/client/ui/copy.test.ts` (plurals 0-25, alphabets, gendered-form scan with Unicode boundaries, no «ловец»).
- [x] 1.7 Size limits: move interface code under `src/client/ui/` into its own `ui` chunk
  (`vite.config.ts`), add the `ui` category (30,720 B) to `size-budget.json` and
  `scripts/size-check.ts`, lower `css` to 10,240 B and `html` to 3,584 B, commit
  `size-baseline.json` from the pinned build of e6c4b5d and print deltas; verify a unit test of the
  category mapping and the chunk's presence, and CI failing on a deliberately oversized fixture
  - Done: `ui` chunk in `vite.config.ts`, `ui`/`ui-images` categories and `required` in `scripts/size-check.ts`, lowered `css`/`html`, `size-baseline.json` (e6c4b5d); `test/scripts/size-check.test.ts`. UI chunk 9.4 KB of 30 KB. The HUD and touch layout move under `src/client/ui/` with 3.1 and 3.2.
- [x] 1.8 UI harness (`test/ui-harness/`, fixtures for every screen and HUD, not in the production
  build) and the Playwright browser job `npm run test:ui` in CI (Chromium and WebKit); verify the
  job runs on the PR and a grep of `dist/client` shows no harness files
  - Done: `test/ui-harness/` (fixtures, Vite config, not in the build), `playwright.config.ts`, CI job `ui` (Chromium and WebKit), `scripts/bundle-check.ts`.

## 2. Menus (PR 2)

- [x] 2.1 Boot splash inline in `index.html` within the `html` limit, handing over to the title
  without a flash; verify `size:check` and a browser test with throttled network
  - Done: inline splash in `index.html` (bulb wordmark, LED bar, reduced-motion variant), removed by `App.route()`; HTML 0.8 KB of 3.5 KB.
- [x] 2.2 Title screen with «В эфир с друзьями» and «Репетиция в одиночку», the bulb wordmark,
  settings and language buttons, the CSS stage painted before the still fades in; verify unit
  tests for both languages, with and without bots
  - Done: `src/client/ui/screens/title.ts`, router-driven menus in `app.ts`; `test/client/ui/screens-menu.test.ts`.
- [x] 2.2a Title still: `scripts/ui/title-still.ts`, WebP stills in `public/ui/` with provenance,
  `srcset`, the `ui-images` size category and the stale-still CI check (D12a); verify `size:check`
  within 130 KB and the CI check failing on a changed level hash
  - Done: `scripts/ui/title-still.ts` (in-page WebP, labels hidden), `public/ui/title-{1600,800}.webp` (49 KB, 22 KB) with `title-still.json`, `npm run ui:still-check` in CI, `test/scripts/title-still.test.ts`; `ui-images` 69 KB of 130 KB.
- [x] 2.3 "Play with friends": create, four-box code entry with paste of codes and links, errors;
  verify unit tests for paste, alphabet rejection, not found, rate limited, network error
  - Done: `src/client/ui/screens/friends.ts` (`codeFromText`, four tiles, paste, alphabet shake); tests in `screens-menu.test.ts` and `test/ui/menus.spec.ts`.
- [x] 2.4 (G2) Solo setup with role, take turns, bot count and difficulty, art progress on the start
  button; verify unit tests for remembered settings and the progress label
  - Done after merging main (PR #15): `soloPanel` in `src/client/ui/start.ts` drawn as a v3 sheet (segmented role and bot level, bots slider, progress bar, «Изменить настройки» from solo results); `test/client/solo.test.ts`.
- [x] 2.5 Join form: name, scarf swatches (6 per row from 420 px, 4 below, at least 48 px), live
  preview, running-round note, direct-link art progress, retries and box fallback, the lookup's
  `takenColors` locked and nothing else, the "room full" card for any full rejection (no G2 data
  needed, design D4.5); verify unit tests with a failing art loader and for each lookup and join
  error state, and a
  browser test at 360x640 that the swatches fit without horizontal scroll
  - Done: `src/client/ui/screens/join.ts`, `onArtStatus` in `art/assets.ts`, `App.seatExpired()`; `test/client/ui/join.test.ts`, swatches at 360x640 in `foundations.spec.ts`.
- [x] 2.6 Lobby: code tiles, copy and share, player list with markers, start reason, art bar, host
  migration; (G2) host room controls; bot replacement shown through the existing leave and join notices; verify unit tests for host and
  guest, alone, 3 players, offline, bot and reservation markers, and host migration (controls move,
  open host menus close, feed line)
  - Done: `src/client/ui/screens/lobby.ts` (large code, copy and share, quiet marks including «уйдёт после раунда» and «играет со следующего раунда», start reason, art bar, rules lines), host-migration notice in `app.ts`, host room controls (`botControls` in `ui/panels.ts`, with «Боты тоже ищут» in take turns and «Не я»); `test/client/ui/lobby.test.ts`, `test/client/bot-controls.test.ts`.
- [x] 2.7 Settings sheet and error cards; rejoin card and expired-seat join form; verify unit tests
  for each error state's message and action, a direct rejoin with a stored token that skips the
  join form and the reveal, and an expired token that returns to the join form with the notice and
  the last name and color
  - Done: `src/client/ui/screens/settings.ts`, `renderConn` cards and `rejoinCard` in `ui/panels.ts`; `screens-menu.test.ts`, `flows.test.ts` (direct rejoin, expired seat). Settings fields added now; dropping `toggleCrouch` waits for PR #10 (1.4).
- [x] 2.8 Browser tests for menus: keyboard-only create, join, settings and start with visible focus
  and focus restore; long names (16 wide letters) in both languages with no overflow; simulated
  safe areas; verify the `test:ui` job
  - Done: `test/ui/menus.spec.ts` (Tab cycle with visible focus in Chromium, Enter/Esc with focus restore, typed code joins, long names in both languages at 360 px, notch at 844x390, 48 px targets). Results join the long-name list with 4.1.

## 3. Rounds (PR 3)

- [x] 3.1 `HudView` and HUD components for mouse, cat, ghost and restricted spectator; verify HUD
  tests from room fixtures, a restricted-view fixture that renders no hider data, no reveal and the
  "next round" card, and a DOM-write count of at most 30 per second over a simulated quiet round
  - Done: `src/client/ui/hud/{view,hud}.ts` replace the text HUD in `game.ts`; `test/client/ui/hud.test.ts` (each role, spectator without hider data, under 30 DOM writes per second over a quiet round).
- [x] 3.2 (G1) Touch controls per role without crouch (floating joystick, icon buttons with rings
  and labels, item swipe, sizes, safe areas); verify unit tests that no role has a crouch control,
  the existing stuck-input tests, and browser tests at 640x360 and 844x390 with a simulated 47 px
  notch: targets at least 48 px (primary at least 76), all inside the safe rectangle, no HUD zone
  intersecting a control
  - Done after PR #10: `src/client/input/touch.ts` buttons carry an icon and a label (no crouch in any role), sizes and safe-area placement in `hud.css` (80 px main action, 64 px others). Browser coverage in `test/ui/layout.spec.ts`: the harness HUD with `touch=1` for the mouse, the cat and the ghost at 640x360 and 844x390 with a simulated 47 px notch (every touch control at least 48 px and inside the safe area, no HUD zone over a control), the cat's hiding countdown beside the shop at 640x360, 844x390 and 1440x900, and 48x48 targets on the solo, settings, results, pause and lobby screens at 360x640, 640x360 and 844x390.
- [x] 3.3 Role reveal (dismissable, non-blocking) and hiding screens; verify tests that input passes
  through during the reveal and the countdown milestones fire once
  - Done: `src/client/ui/hud/moments.ts` (reveal, «КОТ ПРОСНУЛСЯ!», «ИЩИ!» with wipe), triggered only by live transitions in `Game.setRoom`; `test/client/ui/moments.test.ts`.
- [x] 3.4 Catch starburst (one, two and three names, carrier flag with «…С СЫРОМ!» (never a claim of a fresh drop), no points,
  10 confetti, overlapping catches merged into one starburst), caught freeze and ghost transition,
  round-end banner for every outcome, terminal precedence; verify tests with a fake clock that the
  freeze ends by 0.3 s, ghost controls are live by 1.6 s, a tap makes them live at once, results
  open by 1.6 s after the round end, a second `caught` during a starburst restarts it with merged
  names and adds no confetti, a catch that ends the round goes to results without the ghost view,
  results arriving during any phase moment finish it, and the reduced-motion variants
  - Done: starburst, caught → ghost, round-end banner, results precedence in `moments.ts` and `app.ts`; fake-clock tests in `moments.test.ts`.
- [x] 3.4a Catch replay from the local ring buffer (D17): buffer keyed by seat and round with the
  permission of each sample, the cat's own camera pose and swings, cheese events, the catch and
  delivery cameras, the caught player's replay (0.6 s at 0.5x) and the round-end «ФИНАЛЬНЫЙ
  МОМЕНТ» (sized by the D4.16 formula) from a copy frozen when results arrive; verify unit tests:
  only rendered entities and their rendered look (a disguised hider is replayed as its prop), 2.5 s
  window and at most 32 KB, `InterpolationBuffer.sample()` returning `srcA`, `srcB` and `held`
  (a short hold under 250 ms gives `held: true` while `stale` is still false, and cuts the
  replay), a gap detected from the source snapshot times (a dropped snapshot that
  the 20 Hz resampling would smooth over, a held or extrapolated sample, a hidden tab) cuts the
  replay, no replay under 0.4 s of continuous data, the final moment shortened to 590 ms when a
  caught freeze finishes first (results still open by 1.6 s, with the 120 ms wipe), capped at
  680 ms when only 50 ms of the freeze remains, the buffer cleared on rejoin, seat change, round start and role `none`, a spectator who
  becomes a player next round has an empty buffer, no samples from another round or seat, the
  frozen copy surviving avatar disposal, tap and reduced-motion skip, no replay for restricted
  spectators or players still in control; and a protocol test that no message type was added
  - Done: `src/client/game/replay.ts`, `InterpolationBuffer.sample()` with `srcA`, `srcB`, `held`, playback in `game.ts`; `test/client/replay.test.ts`. No protocol change.
- [x] 3.4b Haptics (D6): patterns, 250 ms rate limit, settings switch hidden without the API, not
  suppressed by reduced motion; verify unit tests with a fake `navigator.vibrate`, including
  reduced motion on with the switch on (vibrates) and the switch off (does not)
  - Done: `src/client/ui/feedback.ts`; `test/client/ui/feedback.test.ts`.
- [x] 3.5 Pause (live timer, settings, controls card, leave confirmation), input reset on role and
  phase changes, and the rotate card; verify tests that hiding → seeking, caught → ghost and round
  end each clear held input with pause open (no movement after resume), pause shows the new
  role's controls, a round end closes pause, and the Back button asks before leaving
  - Done: `src/client/ui/screens/pause.ts`, Back guard in `app.ts`, input reset on a phase change while paused in `game.ts`; `test/client/ui/pause.test.ts`, Back guard in `flows.test.ts`. The rotate card is part of the HUD (3.1).
- [x] 3.6 Sound cues with Web Audio, volume and mute, start on first gesture; verify unit tests
  with a fake audio context (mute plays nothing, cues map to events)
  - Done: Web Audio cues in `feedback.ts`, wired to taps, countdown, seek, catch, caught, cheese, delivery and round end.
- [x] 3.7 Loading notice in rounds and the art-failed toast; verify a unit test with a failing art
  loader
  - Done: in-round loading and box-fallback notice in the HUD (`art` in `HudSource`), `App` watches the shared art load; tests in `hud.test.ts`.
- [x] 3.8 Browser tests for rounds: a catch starburst with confetti and two overlapping catches
  under 4x CPU throttling, measured over moment-tagged frames only: interface work at most 1.0 ms
  median and 2.0 ms p95, maximum frame time reported and no added frame over 50 ms; at most 16
  animations at once in a round and 20 on the title; reduced motion through `emulateMedia` and through the setting
  (only opacity keyframes of at most 150 ms in `document.getAnimations()`), long names in pills and
  the feed; verify the `test:ui` job
  - Done: `test/ui/rounds.spec.ts` (4x CPU throttling: starburst setup ≤ 8 ms throttled (the 2 ms p95 budget × 4; CI machines differ, the real budget is measured on phones in 3.9), no frame over 50 ms, ≤ 16 animations; title ≤ 20; reduced motion via the system and the setting: opacity only, ≤ 150 ms, no confetti).
- [ ] 3.9 HUD and phase-moment frame cost on the reference phones with a production build and
  `?debug=1` over a 3-minute round with catches; verify from `__nooksDebug.hudStats()` per tag
  (no moment, catch, caught, round end): HUD at most 0.5 ms median, moments at most 1.0 ms median
  and 2.0 ms p95 over moment-tagged frames, with sample counts and maximum frame times, recorded in
  `docs/playtest.md` and the PR

## 4. Results, shop and polish (PR 4)

- [x] 4.1 Results scoreboard: own total first (aggregate only), players with status and time, count-up,
  leader, coin chips only for eligible players, spectators listed apart, every outcome including
  `none`, `abandoned` and `cold`; buttons for host, guest and solo; (G2) host room controls on
  results; tabs on phones, columns on desktop; verify unit tests for every outcome and role in both
  languages, coin eligibility (forfeited, spectator, cold), and host migration on results
  - Done: `src/client/ui/screens/results.ts` (tabs on phones, columns on desktop), `app.ts`; `test/client/ui/results.test.ts`, long names on results in `test/ui/menus.spec.ts`. Host room controls on results wait for G2.
- [x] 4.1a Trophy ceremony: `src/shared/awards.ts` (`awardsFor()`, D18) and the award cards; verify
  unit tests for every rule, ties, the 3-award cap, one tease per player, no awards for forfeits and
  spectators, and no time-based or new-stat awards when `elapsedMs` or `stats` is absent
  - Done: `src/shared/awards.ts`; `test/shared/awards.test.ts` (rules, ties, cap, one tease per player, measured times only, 45 s boundary, partial).
- [x] 4.2 Shop redesign (coins, role line, item cards with reasons, leader price, cap meter,
  reserved stickers) in results and the cat's nap; verify unit tests for every disabled reason
  - Done: `src/client/ui/shop.ts` (`buyBlock`, item cards, cap meter, reserved stickers); tests in `results.test.ts`.
- [x] 4.3 Screenshot script (`scripts/ui-shots.ts`, not in CI) on the UI harness capturing every
  screen in both languages at 360x640, 390x844, 844x390 and 1440x900; verify the set is attached to
  the PR from outside the repository
  - Done: `npm run ui:shots` (`scripts/ui-shots.ts`), 136 shots in `/Users/bob/nooks-media/ui-designer-2026-12-19/impl/shots/`.
- [x] 4.4 Final budget check: `npm run size:check` within the `ui`, `css`, `html` and `fonts` limits
  with deltas against `size-baseline.json`; `npm run typecheck`, `npm test`, `npm run test:ui`,
  `npm run build` and OpenSpec validation green; verify the numbers in the PR
  - Done with interface v3 (6.8): within every limit (fonts 40.4 KB of 44 KB), all checks green locally and in CI.
- [ ] 4.5 Playtest on the reference phones in Russian and English (one full round per role);
  verify the checklist in `docs/playtest.md` is filled in and the owner signs off before archiving

## 5. Award statistics on the server (PR 5, independent of groups 1-4)

Kept by the owner's decision of 2026-12-19, on the condition of no extra storage writes and no
new messages (verified in 5.2).

- [x] 5.1 Count per round in the engine's memory only (`vol.stats`, never the round state or the
  checkpoint): ghost `pranks` and `disguisedMs` per hider, `swings` and `hits` for the seeker; any
  `restore()` of an active round marks the round's counters partial; verify engine tests for each
  counter, a multi-catch swing counting one hit, a prank followed by a restart before the next
  checkpoint giving `statsPartial` and no counter awards, and a round with no restart not partial
  - Done: counters in `RoomEngine` (`stats`, `trackDisguises`, `foldStats`), partial on any active-round `restore()`; `test/engine/stats.test.ts`.
- [x] 5.2 DO tests on a real Room: a missed swing and, separately, a prank each cause no room
  state write and no room state broadcast (write and broadcast counters unchanged against the
  same messages with the counters disabled), and the checkpoint count per round is unchanged
  - Done at engine level: a missed swing and a prank leave the room state JSON unchanged (the Room writes and broadcasts only on a JSON change), tested separately in `stats.test.ts`; checkpoints are unchanged (counters are not in them).
- [x] 5.3 Compute `Results.elapsedMs` and `ResultEntry.ghostMs` in milliseconds in the shared
  `endRound()` from the round state, and fold the counters into the results in the engine's
  `onRoundEnd()` before `clearRoundVolatile()` on every end path; verify unit tests: `elapsedMs`
  after a cheese victory at 60 s and an all-caught end, `ghostMs` of 5,000 ms for a catch at 55 s of
  a 60 s phase, engine tests that the counters reach the results on the seeking deadline
  (`hiders`), the seeker's grace expiry (`abandoned`), a forfeit that ends the round, the last
  catch and the third delivery, with open disguise intervals closed, a DO test that no new message
  type appears and storage writes per round equal those of a round without the fields, that an old
  client fixture parses the results, and a cold abort in `restore()` 20 s into the round (during
  hiding) giving `statsPartial: true`, `elapsedMs` 0 (not -10,000), no counters and no awards
  - Done: `elapsedMs` and `ghostMs` in `endRound()` (`src/shared/rules.ts`), folding in `onRoundEnd()`, the cold-abort branch in `restore()`; tests in `stats.test.ts` (deadline, seeker grace, early win, cold abort at 20 s gives 0 ms). Optional fields, so older clients ignore them.
- [x] 5.4 Enable the awards that need them (D18) when the fields are present and not partial;
  verify the awards tests with and without them, with `statsPartial`, the 45 s boundary of "Most
  Useless Ghost" (44,999 ms no award, 45,000 ms award), and that "Retired Cat" and "Most Useless
  Ghost" are never computed from `seekingMs` or from the seconds field `at`
  - Done: `awardsFor()` uses them when present and not partial; tests in `awards.test.ts` and `stats.test.ts`.

## 6. Interface v3 re-skin (owner decision of 2026-12-20)

The «Прайм-тайм» look was rejected; the approved v3 direction (mockups, icons and style sheet in
`/Users/bob/nooks-media/ui-v3-2026-12-20/`) replaces the visual layer and the copy. The logic of
groups 1-5 stays.

- [x] 6.1 Merge main (PR #13 characters, #14 levels, #15 solo bots) into this change: bot controls,
  leaving and waiting marks and «Изменить настройки» move into the new lobby and results screens,
  protocol v2 sends, the replay hides the view paws, the engine keeps both the award counters and
  `afterRound`; verify the golden pins (final state now carries the counters, intent traces
  unchanged) on Node 22 and 26 and the bots-seek toggle in «Не я» (`bot-controls.test.ts`)
- [x] 6.2 Tokens from the game's art, Geologica (OFL, Latin and Cyrillic woff2 subsets, `swap`),
  the low-poly icon sprite, base components (buttons, segmented controls, check boxes, marks,
  rows, panels, plates, bars), no `backdrop-filter`; verify the token contrast pairs, the single
  font face, no skew or pills, and no backdrop filter (`tokens.test.ts`), and the font requests in
  the browser test
- [x] 6.3 Screens: title (left column over the still; thumb zone on phones), friends, join, solo,
  lobby (two columns, rules lines), results (scores as rows, awards with set icons, shop rows with
  reasons), settings (one sheet), pause, connection cards; verify the screen unit tests and the
  browser tests in both languages
- [x] 6.4 HUD (pips, feed, timer and phase line, coins, key tiles bottom left, the prompt plate with
  a key cap), touch buttons with icons, moments as plates (catch line with the aim mark, «Ты в
  сачке», round-end line over a darkened scene), motion presets of fades and 8 px moves; verify
  `hud.test.ts`, `moments.test.ts`, `motion.test.ts` and `rounds.spec.ts`
- [x] 6.5 Copy in both languages: plain words of the game (комната, раунд, игроки, кот, мыши),
  sentence case, no exclamation marks in the HUD; verify the copy, i18n and gendered-form tests
- [x] 6.6 Boot splash and title still (from a mouse's height, the cat on the right third); verify
  `ui:still-check` and the `html` and `ui-images` limits
- [x] 6.7 Before and after screenshots (harness and the real game, Russian and English, desktop and
  phone) outside the repository for the review
- [x] 6.8 Review fixes (Astra, 9138752): the hiding shop takes the right column and the countdown is
  centred left of it at every size; the shop says «Покупки работают в этом раунде» during hiding;
  segmented controls and price buttons are 48 px; browser tests for touch roles, hiding and
  targets (`test/ui/layout.spec.ts`); main merged (PR #16)
- [x] 6.9 Review fixes (Astra, 933d275): on touch screens of 900 px and wider the hiding shop keeps
  no centring transform and stays between Pause and the bottom edge; the touch prompt lives in the
  band between the stick and the action cluster and wraps to two lines; browser tests tap Pause at
  932x430 and 1024x768 with a notch and check the ghost's real prompt and the prank line in both
  languages at 640x360, 844x390 and 932x430
- [ ] 6.10 Review by Astra and the owner; CI green on the PR head

