# Proposal: Map choice and a second map with moving mechanisms

## Why

The game has one real map, grandma's house, and every room plays it (`default-grandma-house`).
The owner wants several maps to choose from. The next one should:
- play like an old-school competitive map: readable lanes, a middle, connectors, loops and choke
  points, at mouse scale and in our cozy style;
- be original, with interesting mouse routes, several floors and moving mechanisms: lifts,
  see-saws, conveyors, rotating and swinging platforms, dumbwaiters, chutes and trapdoors (owner
  direction, 2026-12-20).

No existing game map may be copied: no layout, names, landmarks or look from Counter-Strike or
any other game. The plan uses only general principles (three lanes and a mid, loops, sight lines,
timing) with an original layout and setting.

This change is **plan only**. Astra reviews it and the owner approves it before anything is
built.

## What Changes

- **Map choice.**
  - The host picks the map in the lobby: grandma's house, the new map, or «Random».
  - Solo picks the map in the solo panel, with the same options.
  - The choice applies from the next round; «Random» is resolved by the server at round start and
    revealed to everyone.
  - The house stays the default. Each map declares its player range and its tier table (tier by
    player count). A map that does not fit the current player count cannot be chosen.
- **Several maps in the pipeline.**
  - Stamps, the level check in CI, the bot contract, golden runs, level docs and art packs work
    per map.
  - A client downloads only the art of the map it plays.
- **A second map**, recommended: **the Branch-Line Halt**, a small country railway halt at
  night, seen at mouse scale.
  - **Lanes:** three east-west lanes (the platform, the waiting hall as the mid, the staff
    corridor) and a sunken flank (the track bed).
  - **Floors:** four (cellar, track bed, ground, upper).
  - **Tiers:** S, M, L and LG, with the same player bands and seeking times as the house
    (120, 150 and 200 s).
  - **Hide spots:** 27 in S, 41 in M, 50 in L and 49 in LG.
  - **Cheese:** carries of 10.5-29 m. The seeker keeps at least 25% of the seeking time spare in
    every tier (sketch model).
  - **Alternatives:** two other settings are sketched, the sandstone hill town that the owner
    suggested and a clockmaker's workshop, with reasons for the recommendation.
- **Moving mechanisms** as a new level feature. Each one is a kinematic object whose pose is a
  pure function of server time and its trigger state:
  - a luggage lift and a dumbwaiter (lifts);
  - a parcel conveyor;
  - two see-saws;
  - a trapdoor;
  - a mail chute (static, one way);
  - a railway turntable (rotating);
  - a swinging crate hoist.

  Mechanisms carry players. They are synchronized by trigger events, not per tick. The movement
  checks credit their motion. Bots can ride them. The level validator checks them at key poses.
- **Rules for the cat (the seeker), mice, carriers, disguised hiders and ghosts on mechanisms.**
- **Touch controls for mechanisms.** Riding needs no new control: a contextual action button
  pulls levers and calls lifts.
- **Performance budget** for phones and for the Durable Object tick.
- **An art list** for the 3D artist, and a work split between the level designer, the programmer,
  the 3D artist and UI.

## Capabilities

### New Capabilities
- `map-selection`: which maps exist, who picks the map and when, the «Random» option, and the
  player range and tier table each map declares.
- `level-mechanisms`: moving and triggered parts of a level and how they behave for every body.
  Covers lifts, conveyors, see-saws, trapdoors, chutes, turntables and swinging platforms, their
  shared timing, and the fairness rules (no permanent safety, warning before motion).

### Modified Capabilities
- `game-rooms`: the room remembers the chosen map, and the next round plays it.
- `realtime-sync`: new clients and reconnecting clients get mechanism states. Movement checks
  credit motion from a mechanism.
- `ghost-spectators`: ghosts pass through mechanisms; pranks only rattle them.
- `player-controls`: a contextual action button on touch and keyboard for levers and call plates.

## Impact

- **Shared code:**
  - `src/shared/level/` (level format: mechanisms; per-map tier table; registry);
  - `src/shared/physics.ts` (mechanism boxes and carry);
  - `src/shared/movement.ts` (credit for mechanism motion);
  - `src/shared/constants.ts`.
- **Validation:** `validate.ts` and `freespace.ts` (key poses, ride edges, the dwell rule) and
  `scripts/level-check.ts` (one stamp per map).
- **Worker:**
  - `src/worker/engine.ts` and `room.ts` (map choice; mechanism triggers and state);
  - `src/worker/bots/` (ride moves);
  - `src/worker/index.ts` (solo map).
- **Client:**
  - lobby and solo panel UI (`src/client/ui/`);
  - `src/client/game/` (mechanism rendering, prediction while riding);
  - `src/client/art/` (art pack per map).
- **CI:** a level job per map and tier; golden runs per map; a size budget per map.
- **Protocol:** additive messages for the map choice and mechanism events. Old clients are not
  supported across a deploy, as before.

## Out of Scope

- Building anything: no code, level data or art in this change. Implementation follows in later
  changes after approval, one per work package in `tasks.md`.
- Map voting, map rotation playlists, and user-made maps.
- More than two maps (the pipeline is built for N, but only the halt is planned here).
- New disguise prop kinds. The halt uses the existing mug, slipper, cactus, book and jar.
- Sound design for mechanisms. The game has no sound yet; mechanisms get visual telegraphs only.
- Ghost pranks that move or stall mechanisms. Pranks only rattle them; changing that is a later
  balance decision.
- Deploying. Every production step needs the owner's approval.
