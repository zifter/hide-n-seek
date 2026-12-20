# Design: Experimental motion in the goods yard

## Context

- Phases 3 and 4 provide support and anchors, integer poses, state machines, replay ownership,
  temporal checks, bots and controls.
- Phase 4's LG has static alternatives where motion would go: a fixed bridge over the turntable
  pit, and crate steps (0.29 m) to the shed loft, which is also the cat's route.
- Collision is axis-aligned boxes only. Review of PR #22, finding 4: the earlier turntable deck,
  nine 0.6 m squares, could not form the drawn 7 x 1.5 m bridge.

## Goals / Non-Goals

**Goals:** find out whether a turntable and a swinging crate are fun, fair and cheap enough. Keep
LG fully playable without them.

**Non-Goals:** oriented-box collision; more rotating parts.

## Decisions

### D1. Turntable

- **Deck.** 4.8 x 1.2 m. Its collision is two rows of 0.6 x 0.6 m axis-aligned squares, centred
  every 0.3 m along the deck axis from -2.1 to +2.1 m and at ±0.3 m across: 15 per row, 30 in
  total.
  - The squares overlap, so the walking surface is continuous at every angle, and the 1.2 m width
    keeps the cat (0.5 m) clear of the edges.
  - At any angle the farthest box corner is |(2.1, 0.3)| + 0.3·√2 = 2.546 m from the centre, so
    the boxes sweep a circle of 5.09 m.
- **Pit.** 5.4 m in diameter, giving 0.15 m of clearance round the swept boxes, and 0.9 m deep.
  Steps of 0.29 m lead out of the pit at four points, so anyone who falls in walks out.
- **Lips.** At 0° and 90° the deck ends stop 0.3 m short of the pit rim. 0.3 m lips bridge that
  gap: rim boxes whose inner faces dock with the end squares at the aligned angles. They are the
  listed exception to the swept-clearance rule.
- **Schedule.**
  - 9 s aligned, then 3 s turning 90° (one quarter-turn per 12 s cycle).
  - The angle is quantised to 0.1° from integer milliseconds, and positions are rounded to 1 mm.
  - The cos and sin come from a 3,600-entry table generated at build time and committed, so all
    runtimes agree.
- **Carry.** A rider's anchor is in deck space and rotates with the deck. The camera yaw never
  turns.
- **Speeds.** The deck end moves at about 1.3 m/s while turning, 4.4 cm per frame at 30 fps.
  Clients interpolate riders in deck space (phase 3), so riders stay on the deck.
- **Misaligned exits.** A rider stepping off a misaligned deck drops 0.9 m into the pit and walks
  out by the steps. That is a safe exit, not a trap.
- **Validator:**
  - every quantised pose, all 900 of them over a quarter-turn at 0.1°, is checked for support
    continuity (a mouse and a cat placed along the deck stay supported) and swept clearance;
  - the docking at 0° and 90°: the lips and the end squares meet with no gap wider than 0.05 m
    and no step higher than 0.05 m;
  - swept clearance of the deck circle from every static box, except the two docking lips (a
    listed exception: the lips may touch the swept circle at their faces only);
  - the timeline: a rider at the deck centre is in net reach only when the cat can board at an
    alignment, so the longest out-of-reach stretch is the 3 s turn;
  - pit exits counted as the landing's ways out.

### D2. Crate hoist

- **Motion.** A 0.8 m crate on a rope: 3 s floor dwell, 1 s swing up, 3 s loft dwell, 1 s swing
  down (an 8 s cycle). It is a translation along a fixed arc, quantised to 1 mm. The crate box
  never rotates.
- **Riders.** Mice and carriers ride the crate top. The cat uses the crate steps (phase 4).
  Disguised hiders cannot board.
- **Validator:**
  - swept clearance of the arc, with 0.6 m from walls except the floor and loft docking faces;
  - the out-of-reach stretch is the 1 s swing;
  - the loft keeps the crate steps as its static route.

### D3. Flag and criteria

- **The flag.** The level feature `experimental-motion` is off by default. With it on, the
  turntable and hoist replace the fixed bridge and the crate-step shortcut. The crate steps stay
  as the cat's route.
- **Keep a mechanism only if:**
  - the validator passes;
  - the Galaxy A52 and iPhone 11 keep the phase 3 frame thresholds on dressed LG with motion on;
  - riders in a playtest report no discomfort on the turntable;
  - the server benchmark keeps p99 under 12 ms;
  - playtests find it fun for both roles.
- **The owner decides from these results.** A dropped mechanism leaves its static alternative,
  and nothing else changes.

## Risks / Trade-offs

- [The AABB chain looks rough at the deck edges] → The art follows the 1.2 m deck. The boxes sit
  inside the deck outline, and the overlap keeps the surface continuous.
- [Motion sickness] → No camera rotation, a slow turn, a long dwell, and players can always use
  the fixed route.
- [Validation time for 360 support steps] → Regional checks around the pit only, timed in CI
  before deciding.

## Migration Plan

- Flag off by default. Turning it on in production needs the owner's approval.
- **Rollback:** the flag off.
