# Proposal: Remove crouching

## Why

Owner decision of 2026-12-19: crouching is removed from the game. It added a control (Shift, and a
third action button on phones next to jump and the role buttons), a second body height for every
rule, and hiding places that only a crouched mouse could enter, while the game reads better with
one mouse body: a mouse either fits somewhere or it does not.

## What Changes

- **Controls**: no crouch key (Shift does nothing for walking players; ghosts keep Shift for
  "down"), no crouch button on touch screens, and no "crouch button toggles" setting. A stored
  setting from an older version is ignored.
- **Movement**: one body height per body (mouse 0.36 m, seeker 1.0 m) and one walking speed; the
  crouch speed, crouched heights and the stand-up-only-with-headroom rule are gone.
- **Disguise**: a disguised hider moves with the mouse body (not a crouched one), so returning to
  mouse form always fits where the disguise went.
- **Netcode**: protocol version 2. The movement upload's posture is standing or airborne (wire
  values 0 and 2 unchanged; the old crouching value 1 is malformed). A client still running the
  crouch physics (v1) is closed with "reload" on its next message, including already open sockets.
  State restored from before the update is repaired: postures normalized, bodies that no longer
  fit moved to the nearest free place.
- **Bots**: seeker and mouse brains never crouch; perception counts every body at its one height
  (the 0.7 crouched size factor is gone); the planner has no crouch move cost.
- **Level format and validator**: the nav move `crouch` is removed (`walk`, `jump`, `drop`); free
  space, catchability, clearance, traversal and carry routes use the one mouse body; hide spots must
  fit a mouse at full height; seeker samples are standing only.
- **Kitchen pilot**: the one crouch move (to "Under the kitchen table") becomes a walk; the table is
  0.77 m high, so the spot did not need crouching. Every hide spot and every cheese route passes
  without crouching.
- **MVP house**: the low kitchen cabinet's 0.25 m crouch-only gap is raised to 0.45 m, so a mouse
  walks under it and the seeker does not.
- **Art**: the crouch and crouch-walk clips of the mouse and the crouch clip of the cat are removed.
- **Texts**: the crouch hint and the crouch button and setting labels are removed in both languages.

## Capabilities

### Modified Capabilities

- `player-controls`: keyboard and touch controls without crouch; movement rules with one height.
- `hider-disguise`: disguised movement and returning with the mouse body.
- `game-map`: carrier routes by walking, stepping and dropping.
- `realtime-sync`: posture is standing or airborne.

In-flight changes that mention crouching (`add-solo-bots`, `rich-house-art`,
`redesign-house-level`) are edited in place to match, without changing their scope (see design).

## Out of scope

- Re-tuning the full house layout of `redesign-house-level` (its layout data, zone notes and
  generated maps still describe crouch moves and a crouched seeker sweeping under 0.45 m gaps).
  That change owns the layout; this change only updates its rules and notes the follow-up there.
- New hiding mechanics to replace crouching (for example lying flat or squeezing).
- Any change to jump, carry, net or disguise rules beyond the body height.
- Production deploys.

## Impact

- Shared: `constants` (`BODY`, `MOVE`, `Posture`, `BOTS`), `physics`, `movement`, `los`,
  `disguise`, `protocol`, `map`, `level/*` (types, walk, validate, freespace, kitchen data, stamp).
- Worker: `engine` (speed check, net origin), bots (driver, brains, perception, planner).
- Client: input (keyboard, touch, state), settings and pause panel, controller, camera, avatar,
  characters, CSS, i18n.
- Scripts: `level-check`, `assets/check-level`, `bots`; the asset manifest (level hash).
