# Tasks

Implementation starts only after the owner approves this plan and the mockups (task 0.2). Groups
1-4 are separate PRs (design D16). No production deploy is part of this change.

## 0. Plan

- [x] 0.1 Write proposal, design and spec deltas; HTML and PNG mockups of every screen for desktop
  and phone outside the repository; verify `npx -y @fission-ai/openspec@2 validate --all --strict`
  is green and the mockup paths are listed in the plan PR
- [ ] 0.2 Owner review of the plan, the mockups and the open questions in design; verify the
  decisions are recorded in design.md and the PR before group 1 starts

## 1. Foundations (PR 1)

- [ ] 1.1 Design tokens (`src/client/ui/tokens.css`) and base components (cushion button, card,
  pill, chip, segmented control, slider, switch, sheet, ring) replacing `style.css`; verify the
  token contrast test (every text/background pair used is at least 4.5:1) and `npm run size:check`
  CSS at most 10 KB Brotli
- [ ] 1.2 Inline SVG icon sprite and the four mascots (mouse with a scarf color variable, cat in a
  nightcap, sleeping cat, ghost mouse), drawn in the repository; verify a unit test that every icon
  id used in code exists in the sprite, and the size check delta recorded in the PR
- [ ] 1.3 Screen router with overlays and the motion system (WAAPI, finish on new navigation,
  reduced-motion mode, motion inventory); verify router tests (allowed transitions, Back button,
  double navigation leaves no stale nodes) and motion tests (budgets, reduced motion at most 150 ms
  and no transforms)
- [ ] 1.4 Settings model: drop `toggleCrouch`, `showFps`, `showStats` from saved settings, add
  `volume`, `muted`, `reduceMotion`; verify unit tests loading old saved settings and defaults
  (quality Auto)
- [ ] 1.5 Debug flag (`?debug=1` per tab, always on in development) gating the FPS and graphics
  stats lines and the developer settings; update `docs/playtest.md`; verify tests that the
  overlays and the section are absent without the flag and present with it
- [ ] 1.6 i18n: plural helper on `Intl.PluralRules`, glossary file, Russian-first copy pass of all
  existing keys (retire «ловец» per the owner's answer), no gendered forms next to `{name}`;
  verify i18n tests (same keys, plural forms for 0, 1, 2, 5, 11, 21, 22, 25, alphabet checks,
  the gendered-form scan)

## 2. Menus (PR 2)

- [ ] 2.1 Boot splash inline in `index.html` (at most 3 KB Brotli) handing over to the title
  without a flash; verify size check and a manual check with network throttling (screenshots in
  the PR)
- [ ] 2.2 Title screen with "Play solo" and "Play with friends", settings and language buttons;
  verify unit tests for both languages, with and without bots
- [ ] 2.3 "Play with friends": create, four-box code entry with paste of codes and links, errors;
  verify unit tests for paste, alphabet rejection, not found, rate limited, network error
- [ ] 2.4 Solo setup drawing the `add-solo-bots` options with art progress on the start button;
  verify unit tests for remembered settings and the progress label
- [ ] 2.5 Join form with scarf swatches and the live mascot, taken colors, running-round note;
  verify unit tests for color taken meanwhile and name validation
- [ ] 2.6 Lobby (code tiles, copy and share, player list with markers, host start reason, bot
  controls slot, art bar); verify unit tests for host and guest, alone, 3 players, offline and bot
  markers
- [ ] 2.7 Settings sheet and error cards (another tab, new version, room closed, connection lost,
  not found, full, rate limited, bots unavailable); verify unit tests for each state's message and
  action
- [ ] 2.8 Keyboard and focus: Tab order, Enter, Esc closes overlays, focus restore; verify a
  keyboard-only test that creates a room and opens settings

## 3. Rounds (PR 3)

- [ ] 3.1 `HudView` and HUD components for mouse, cat, ghost and spectator (time, mice left,
  cheese, coins, disguise, net, items, prank, hold, trap, notices feed, hints); verify HUD tests
  from room fixtures and a DOM-write count of at most 30 per second over a simulated quiet round
- [ ] 3.2 Touch controls redesign per role without crouch (floating joystick, icon buttons with
  rings and labels, item swipe, sizes, safe areas); verify unit tests that no role has a crouch
  control, computed target sizes are at least 48 px (primary at least 76 px), and the existing
  stuck-input tests still pass
- [ ] 3.3 Role reveal (dismissable, non-blocking) and hiding screens (mouse countdown, cat nap with
  the shop, "The cat woke up!", "Seek!"); verify tests that input passes through during the reveal
  and the countdown milestones fire once
- [ ] 3.4 Catch toast for the cat, caught moment and ghost transition, round-end banner; verify
  tests that input stops at most 0.7 s and ghost controls are live within 1.6 s, and the reduced
  motion variants
- [ ] 3.5 Pause (live timer, settings, controls card, leave confirmation) and the rotate card;
  verify unit tests and Back button confirmation in a room
- [ ] 3.6 Sound cues with Web Audio, volume and mute, start on first gesture; verify unit tests
  with a fake audio context (mute plays nothing, cues map to events)
- [ ] 3.7 Loading notice in rounds and the art-failed toast; verify a unit test with a failing art
  loader
- [ ] 3.8 HUD frame cost on the reference phones with `?debug=1` over a 3-minute round; verify at
  most 0.5 ms median HUD time, recorded in `docs/playtest.md` and the PR

## 4. Results, shop and polish (PR 4)

- [ ] 4.1 Results (my points first with breakdown, players with status and time, count-up,
  leader, coins, host, guest and solo buttons; tabs on phones, columns on desktop); verify unit
  tests for every outcome and role in both languages
- [ ] 4.2 Shop redesign (coins, role line, item cards with reasons, leader price, cap meter,
  reserved stickers) in results and the cat's nap; verify unit tests for every disabled reason
- [ ] 4.3 Screenshot script (`scripts/ui-shots.ts`, not run in CI) capturing every screen in both
  languages at 1440x900, 390x844 and 844x390; verify the set is attached to the PR from outside
  the repository, including the 16-wide-letter name case
- [ ] 4.4 Final budget check: `npm run size:check` JS delta at most 30 KB Brotli, CSS at most
  10 KB, fonts 0; `npm run typecheck`, `npm test`, `npm run build` and OpenSpec validation green;
  verify the numbers in the PR
- [ ] 4.5 Playtest on the reference phones in Russian and English (one full round per role);
  verify the checklist in `docs/playtest.md` is filled in and the owner signs off before archiving
