# Proposal: Redesign the game interface

## Why

The world of Nooks now looks warm and toy-like: a dressed kitchen, mice in knitted scarves, and a
big ginger cat in a nightcap with a butterfly net (`rich-house-art`). The interface around it is
still the developer MVP: dark grey panels, a text-only HUD line ("Мыши: 5/5 · Маскировка ×1"),
plain round buttons with words on them, no role reveal, no catch moment, no transitions, a crouch
button the game no longer has (owner decision of 2026-12-19), and debug options mixed into the
player's pause menu. A first draft of this plan proposed a cozy, cute style; the owner found it
"made for little kids" and chose, from three directions, «Прайм-тайм»: the game as a mad evening
TV show for adults playing with friends.

## What Changes

- **One visual language, «Прайм-тайм»**: every round is an episode of the live show «Кто съел
  сыр?». TV broadcast graphics: "В ЭФИРЕ" bugs, LED timer, scoreboard, bulb marquee logo,
  starbursts, replay, trophy ceremony. Stage black, magenta, cyan, lemon and orange; white panels
  with thick outlines, hard shadows and a -6° skew; round arcade buttons; one inline SVG icon set
  drawn in this repository (MIT); no mascots. No extra font: the heaviest system sans in uppercase.
- **Every screen and overlay, redesigned**: boot splash and art loading; the title (a
  pre-rendered still of the kitchen as a TV set) with «В эфир с друзьями» and «Репетиция в
  одиночку»; create a room or join by a 4-letter code or a link; the contestant card (name and
  color); the lobby (code, copy and share link, players, colors, host, bots); role reveal; hiding
  for mice and the cat backstage; the HUD for the mouse, the cat, the ghost and late spectators;
  catch starburst and the caught player's replay; round-end banner; results scoreboard and trophy
  ceremony; the shop; settings; pause; reconnect, rejoin and error states; the rotate hint.
- **Touch controls redesigned per role, without crouch**: floating joystick, arcade buttons with
  charge, cooldown and hold rings. Haptics on by default with a settings toggle.
- **Animated transitions**: zoom punches, striped wipes, starbursts, confetti and a client-side
  catch replay; screens at most 240 ms, phase moments at most 1.6 s, a per-frame budget on the
  reference phone, interruptible, and plain crossfades with reduced motion.
- **Awards**: up to 3 cheeky awards per round computed from the results; three of them need small
  per-round statistics from the server (a new optional field in the results, task group 5).
- **Settings**: graphics quality (Auto by default), sound (volume and mute), haptics, look
  sensitivity and invert, language, reduce motion. No crouch option.
- **UI sound cues** synthesized with Web Audio (no audio files).
- **Debug overlays behind a flag** (`?debug=1` or development builds).
- **Russian is the main language**, in the show announcer's voice, with a glossary ("кот"
  everywhere), plural rules and no gendered forms next to players; English mirrors it.
- **Budgets, enforced in CI**: the interface in its own script chunk of at most 30 KB Brotli, CSS
  at most 10 KB, HTML with the boot splash at most 3.5 KB, title stills at most 130 KB, no fonts,
  against a pinned baseline; HUD work at most 0.5 ms per frame and phase moments at most 1.0 ms per
  frame median on the reference phone; 48 px minimum touch targets; contrast 4.5:1.

## Capabilities

### New Capabilities
- `game-ui`: visual style, screen flow, every screen and overlay, the HUD per role, touch layout,
  transitions and motion, settings, sound cues, debug flag, responsive layout, accessibility and
  interface budgets.

### Modified Capabilities
- `game-localization`: Russian-first copy with a glossary, plural rules, and text that fits in both
  languages.
- `round-lifecycle`: optional per-round statistics in the results for awards.

## Impact

- `src/client/ui/`: new screen modules, a small screen router with transitions, design tokens and
  components (button, panel, bug, sheet, ring), the icon sprite and show graphics.
- `src/client/style.css`: replaced by token-based styles split per component (still one CSS
  bundle).
- `src/client/game/game.ts`: HUD extracted into `src/client/ui/hud/` components fed by a view
  model; catch, ghost and phase moments as events.
- `src/client/input/touch.ts`: new layout and icons; the crouch button is removed (coordinated
  with the programmer removing crouch from the game).
- `src/client/settings.ts`: `toggleCrouch` removed; `volume`, `muted`, `reduceMotion` added; debug
  flags no longer persisted as player settings.
- `src/client/i18n/`: Russian-first strings, plural helper, new keys; English mirror.
- `index.html`: inline boot splash.
- `size-budget.json`, `scripts/size-check.ts`, `vite.config.ts`: a `ui` chunk and category with
  dedicated limits, lowered `css` and `html` limits, a pinned `size-baseline.json`.
- CI: a Playwright browser test job for the UI harness (`npm run test:ui`).
- Depends on PR #10 (`remove-crouch`) and `add-solo-bots` tasks 2.2 and 3.1-3.3 (design D16).
- `src/shared/state.ts`, `src/worker/engine.ts`: optional `ResultEntry.stats` counted per round
  (group 5); `src/shared/awards.ts`: award rules shared by all clients.
- `public/ui/`: pre-rendered title stills with provenance; `scripts/ui/title-still.ts`.
- No other server, protocol or rule change. Solo and lobby bot controls follow the behaviour of
  `add-solo-bots`; this change only draws them.

## Out of Scope

- Game rules, timers, scoring and economy prices. Apart from the award statistics, the interface
  shows what the server already sends.
- Crouch removal in game logic, physics and specs (done by a separate programmer change). This
  change only removes the crouch button, the crouch setting and crouch hints from the interface.
- 3D art, character models and world effects (`rich-house-art`); this change only adds 2D
  overlays (tints, the replay camera) on top of the canvas.
- Music and in-world sound effects (footsteps, net swoosh in 3D). Only interface sound cues.
- A touch layout editor, left-handed mirroring and controller (gamepad) support.
- Accounts, profiles, cosmetics shop, chat or emotes.
- A third language.
- Changing the 12 player colors (owner decision: unchanged).
- Live 3D on the title screen, picture-in-picture replays during play, a server-recorded replay.
