# Proposal: Redesign the game interface

## Why

The world of Nooks now looks warm and toy-like: a dressed kitchen, mice in knitted scarves, and a
big ginger cat in a nightcap with a butterfly net (`rich-house-art`). The interface around it is
still the developer MVP: dark grey panels, a text-only HUD line ("Мыши: 5/5 · Маскировка ×1"),
plain round buttons with words on them, no role reveal, no catch moment, no transitions, a crouch
button the game no longer has (owner decision of 2026-12-19), and debug options mixed into the
player's pause menu. A first-time player cannot tell at a glance who they are, what to do, how
much time is left, or what just happened.

This change designs the whole interface as one coherent, cute, cozy style that belongs to the same
house as the kitchen, for every screen and transition, on phones and on desktop, in Russian first
and English.

## What Changes

- **One visual language, "Норка" (the burrow)**: warm cream paper, cocoa ink, cheese-yellow primary
  actions, cat-ginger and berry accents, night blue for the cat's nap and ghosts; chunky rounded
  "cushion" buttons, stitched card edges, a rounded system font stack (zero font bytes), and one
  inline SVG icon set and mascot set drawn in this repository (MIT). Design tokens in CSS custom
  properties are the single source.
- **Every screen and overlay, redesigned**: boot splash and art loading; the title screen with
  "Играть одному" (Play solo) and "Играть с друзьями" (Play with friends); create a room or join
  by a 4-letter code or a link; "your mouse" (name and scarf color with a live preview); the lobby
  (code, copy and share link, players, colors, host, bots); role reveal (cat or mouse); the hiding
  countdown for mice and the cat's nap screen; the in-game HUD for the mouse, the cat and the ghost
  (timer, mice left, cheese, disguise charge, coins, items); catch and ghost-transition moments;
  the round-end banner; results with points; the shop between rounds; settings; pause; reconnect
  and error states; the rotate-device hint.
- **Touch controls redesigned per role, without crouch**: floating joystick on the left, icon
  buttons sized for thumbs on the right with charge, cooldown and hold rings; the seeker's item
  button; ghost up and down. All screens and overlays work by touch.
- **Animated transitions** between screens and between round phases: short (screens at most
  240 ms, phase banners at most 1.6 s), never blocking input, interruptible, composite-only
  properties, and reduced-motion aware (system setting or an in-game switch).
- **Settings**: graphics quality (Auto by default, Low, Medium, High), sound (volume and mute),
  look sensitivity (mouse or touch) and invert, language, reduce motion. The "toggle crouch"
  option is gone.
- **UI sound cues** synthesized with Web Audio (no audio files): button taps, countdown ticks,
  catch, cheese delivered, round end. Controlled by the sound settings.
- **Debug overlays behind a flag**: the FPS line and the graphics stats line, and their settings,
  appear only with `?debug=1` (remembered for the tab) or in development builds.
- **Russian is the main language**: Russian copy is written first with a glossary and a friendly
  tone, English mirrors it; plural forms use the language's plural rules; every screen is checked
  with the longest strings in both languages.
- **Budgets**: at most +30 KB Brotli JavaScript and +8 KB Brotli CSS for the whole interface
  (icons and mascots included), no fonts, HUD work at most 0.5 ms per frame median on the
  reference phone, 48 px minimum touch targets, contrast 4.5:1 for text.

## Capabilities

### New Capabilities
- `game-ui`: visual style, screen flow, every screen and overlay, the HUD per role, touch layout,
  transitions and motion, settings, sound cues, debug flag, responsive layout, accessibility and
  interface budgets.

### Modified Capabilities
- `game-localization`: Russian-first copy with a glossary, plural rules, and text that fits in both
  languages.

## Impact

- `src/client/ui/`: new screen modules, a small screen router with transitions, design tokens and
  components (button, card, chip, sheet, ring), the icon and mascot sprite.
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
- No server, protocol or shared-rule change. Solo and lobby bot controls follow the behaviour of
  `add-solo-bots`; this change only draws them.

## Out of Scope

- Game rules, timers, scoring, economy prices and the server. The interface shows what the server
  already sends.
- Crouch removal in game logic, physics and specs (done by a separate programmer change). This
  change only removes the crouch button, the crouch setting and crouch hints from the interface.
- 3D art, character models and world effects (`rich-house-art`); this change only adds 2D
  overlays (vignettes, iris) on top of the canvas.
- Music and in-world sound effects (footsteps, net swoosh in 3D). Only interface sound cues.
- A touch layout editor, left-handed mirroring and controller (gamepad) support.
- Accounts, profiles, cosmetics shop, chat or emotes.
- A third language.
- Changing the 12 player colors (an open question for the owner, see design).
