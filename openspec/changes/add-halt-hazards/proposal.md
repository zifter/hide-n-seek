# Proposal: The halt's tiers M, L and LG and its hazards

## Why

Phase 2 proves the halt's static S tier and the belt. Phase 3 proves one lift end to end. This
phase builds the halt's remaining tiers as static level data and then adds the other mechanisms
one at a time. Each mechanism reuses the lift's patterns: support, state machine, replay ownership,
temporal checks, bots and controls. It is behind its own tests, and it is kept only if its checks
and playtests pass.

This is phase 4 of 5:
1. `add-map-choice`;
2. `add-halt-s-tier`;
3. `add-mechanism-lift`;
4. `add-halt-hazards`;
5. `explore-lg-motion`.

## What Changes

- **Static tiers** (no mechanism needed, the static-fallback rule):
  - **M:** platform ends, the sunken track bed with end ramps and one-way drops, the luggage and
    parcels rooms.
  - **L:** the stationmaster's flat (parlour, bedroom, clock gallery, flat kitchen) by the flat
    stair, with the gallery drop into the hall.
  - **LG:** the goods yard and shed, and the coal store. The coal store has two static exits: the
    coal stair to the yard and a cellar stair to the luggage room. The turntable pit has a fixed
    bridge and the shed loft has crate steps; phase 5 may replace both with motion.
- **Mechanisms, each in its own task:**
  1. The lift, installed in L (luggage room ↔ bedroom), and a cellar stop for LG (luggage room ↔
     coal store). The LG trip is 3.0 m in 2.5 s.
  2. Two see-saws: the platform one (S) reaches the timetable shelf, and the track one (M)
     reaches the platform lip. Each is a timed action with concurrent riders and cancellation.
  3. The trapdoor (LG, luggage room over the coal heap). A lever with a 1.2 s countdown opens it
     for 3 s, then it locks for 25 s.
  4. The dumbwaiter (L, café ↔ flat kitchen), mice only, 3.0 s per trip.
  5. The mail chute (L, parlour → ticket office), one way, static, with explicit ends.
- **Explicit target floors** for vertical openings: the trapdoor drops into the cellar, not the
  track bed at -0.9 m.
- **Disguise, cheese and ghost rules** on each mechanism.
- **A release request.** After this phase the owner decides whether the halt (tiers S, M, L and
  LG, without the phase 5 motion) becomes public.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `level-mechanisms`: see-saws, trapdoors and levers, dumbwaiters, chutes, body rules per
  mechanism.
- `game-map`: the halt's tiers M, L and LG.

## Impact

- **Level data:** `src/shared/level/halt.ts` (M, L and LG).
- **Compiler:** `compile.ts` (an explicit target floor for vertical openings).
- **Mechanisms:** see-saw, trapdoor and dumbwaiter definitions on the lift's machinery; the chute
  as static geometry.
- **Validator:** timelines for see-saws, the trapdoor and the dumbwaiter; landing zones.
- **Bots:** `use` and `ride` for each mechanism; trapdoor tactics from visible percepts.
- **Art:** the M, L and LG zones and the mechanisms (meshes move as separate parts).
- **Budgets:** the phone and server benchmarks on dressed L and LG.

## Out of Scope

- The turntable and the hoist (phase 5).
- Ghosts acting on mechanisms.
- Making the halt public without the owner's approval.
