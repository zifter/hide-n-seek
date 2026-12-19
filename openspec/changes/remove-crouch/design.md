# Design: Remove crouching

## Context

Crouching existed in every layer: an input (Shift, a touch button with a toggle setting), a
posture in physics and netcode, a second height in `BodyDims`, a slower speed in the server's speed
check, a nav move type in the level format, a second free space in the validator, a crouched-body
size factor in bot perception, crouch decisions in both bot brains, and two mouse clips and one cat
clip. The owner removed it on 2026-12-19. No hiding place may depend on it.

## Decisions

### D1. One body height, posture is standing or airborne, protocol v2

`BodyDims` keeps `radius` and `height` only (mouse 0.16 / 0.36 m, seeker 0.25 / 1.0 m).
`bodyHeight(dims)` returns the height. `stepWalker` has no crouch input and no forced crouch.
`Posture` is `{ standing: 0, airborne: 2 }`: the wire values do not move, so the snapshot layout
stays the same.

`PROTOCOL_VERSION` goes from 1 to 2, and every message carries `v: 2`. The physics changed, so a
client still running the old code must not play: its movement is simulated with crouch bodies (a
v1 seeker walks crouched under a 0.77 m table where the 1.0 m body cannot go), and the server does
not check walls, so it cannot tell. The server checks the version on every message, not only on
join, so an already open v1 socket is closed with code 4002 "reload" on its first message (usually
its next move, within 100 ms) and none of its moves is applied; the client shows the reload prompt.
v2 rejects the posture value 1 as malformed.

Rejected (review of d5c9ad8): keeping v1 and reading the old value 1 as standing. A stale client
would keep its crouch physics and the server would accept its crouched positions as standing.

### D1a. Restoring state written before the update

Checkpoints, socket attachments and disconnect positions written by the old version may hold the
posture 1 and a crouched pose. On restore (cold start and hibernation wake) the posture is
normalized (anything but airborne becomes standing) and every seeker or hider position where the
body does not fit is moved to the nearest place within 3 m where it does (rings of 5 cm at the same
height, each free point settled onto the surface below; among the supported settled poses where the
body fits, the one nearest in 3D wins, so a spot on the same floor beats a closer column that drops
to the floor below), or to the role's spawn if there is none. Ghosts keep
their position. Snapshots, welcome seeds and checkpoints therefore never carry the old value.

### D2. Disguised body is the mouse body

Before: disguised movement used the crouched mouse capsule (0.22 m), and returning under a low
shelf produced a crouched mouse. Now `DISGUISED_DIMS` equals the mouse body, so a disguise can only
go where a mouse fits, and returning always succeeds standing. The speed (40%) and the no-jump rule
are unchanged.

### D3. Level format and validator

- `Move` is `walk | jump | drop`; `MOVES` drops `crouch`. A level that still uses `crouch` fails
  the structural check ("unknown move").
- Nodes are checked at the body's height; hide spots must fit a mouse at 0.36 m.
- The rules run on one free space per body (`reachableSpace` returns `space`); hider samples are
  `mouse` plus every disguise pose; seeker samples are standing only; `RuleMetrics.cells` is
  `{ mouse, seeker }`.
- The clearance rule keeps its thresholds (0.20 / 0.45 m). Gaps from 0.21 to 0.35 m are now simply
  closed to every body, so only gaps of 0.36-0.44 m can trigger it.
- Carry routes are verified with carrier `walk` moves.

### D4. Kitchen pilot

The kitchen had one crouch move, `k_c <-> s:h-kitchen-1` (under the kitchen table, 0.77 m top). It is
now a walk. `level:check` passes on every tier with no other data change: all six hide spots, all
four cheese spots (carry routes 4.8-9.8 m to the hole, unchanged) and every move. Mouse free-space
cells drop from 5729 to 5656 (the 73 cells only a crouched mouse could enter, all under low
furniture edges); seeker cells are unchanged (4321).

No spot only worked crouched, so nothing is moved or removed.

### D5. MVP house

The MVP house (the default map until the redesigned level ships) had a low kitchen cabinet with a
0.25 m crouch-only gap. Its legs are raised to 0.45 m so the space under it stays a mouse hiding
place (at the clearance rule's open threshold) instead of becoming dead space.

### D6. Bots

- The brain output has no `crouch` flag. The seeker bot swings at targets without waiting to
  crouch, and checks low spots standing. Mouse bots stand still at their spot.
- Perception: every body counts at its one height; the eye is at the standing height.
- The planner costs every non-jump move at walking speed.

### D7. In-flight changes

`add-solo-bots`, `rich-house-art` and `redesign-house-level` are not archived yet; their text is
edited in place where it states crouch behaviour, so `openspec validate --all --strict` and the
plans stay coherent. Done tasks are not reopened; their text gets a short note. The full-house
layout data of `redesign-house-level` (`layout/level-layout.json`, `zones.md`, generated maps)
still lists crouch moves; that change must re-check them when the house is built (its validator
now rejects `crouch`).

## Risks

- Under-furniture spots of the full house were planned for a crouched seeker (chest 0.42 m) sweeping
  under 0.45 m gaps. With a standing seeker (chest 0.7 m) some of them may become uncatchable or need
  other geometry. The validator measures it per spot; open question for the owner in the PR.
- Player feel: the mouse loses a "make myself small" action. Disguise and hiding spots carry that
  role now.

## Measurements

- `level:check` (kitchen pilot): rules time 14.3 s -> 6.5 s on the dev machine (one free space per
  body instead of two). Hider samples 590,191 -> 557,860; sweeps 804,830 -> 671,064.
- `bench:bots` (D7 budget: tick median <= 5 ms, p99 <= 12 ms, bots median <= 3 ms): met; numbers in
  the PR.
