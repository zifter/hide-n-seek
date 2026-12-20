# Proposal: The Branch-Line Halt, tier S, and the parcel belt

## Why

The owner wants a second map with interesting mouse routes, several floors and moving mechanisms,
in an original setting. The review of PR #22 kept the concept, the Branch-Line Halt, and asked for
phases. The first of them proves a static S tier, a scene that reads well on a phone, and the
simplest moving part: a belt.

This is phase 2 of 5. It also carries the halt concept for all phases: settings and
recommendation, the whole layout, the art list and the sketch model. The later changes build on
it:
1. `add-map-choice`;
2. `add-halt-s-tier`;
3. `add-mechanism-lift`;
4. `add-halt-hazards`;
5. `explore-lg-motion`.

## What Changes

- **The halt concept** (design D1-D4):
  - a small country railway halt at night at mouse scale, with an original layout, names and
    landmarks;
  - three lanes and a mid;
  - the full four-tier roadmap with sketches;
  - the two alternatives (the sandstone hill town and a clockmaker's workshop) and why the halt
    is recommended.
- **Tier S as level data:**
  - the platform, the waiting hall (the mid, with the stove), the ticket office, the café, the
    café kitchen and the staff corridor;
  - 27 hide spots (the timetable shelf by crate steps), 4 cheese spots and 2 holes;
  - 12 distinct hider spawns in two zones (platform and café);
  - one real loop through shared walls: platform, hall, corridor, ticket office, platform.
- **The parcel belt** in the staff corridor:
  - a static surface that carries anyone standing on it west at 0.8 m/s;
  - a step-height top, so carriers can board;
  - 0.8 m walkways beside it for the cat;
  - a server credit from a per-walker belt state (on, launched, off) confirmed from accepted
    positions.
- **Static fallback rule.** Every tier of the halt meets its targets (seeker spare of at least 25%,
  carries of 10-40 m) with no mechanism but the belt. Later mechanisms only add routes.
- **Night scene for S** with the S art, measured on the reference phones before more art is made.
- **The halt stays private** (`public: false`).

## Capabilities

### New Capabilities
- `level-mechanisms`: moving parts of a level. This change adds belts and the rule that no
  mechanism is ever required; later phases add lifts, hazards and experiments.

### Modified Capabilities
- `game-map`: the halt as a shipped (private) map with its tier S.
- `realtime-sync`: movement checks credit a belt only for a player it supports.

## Impact

- **Level data:** `src/shared/level/halt.ts` and `halt.stamp.ts`, registered as private.
- **Physics:** `src/shared/physics.ts` (surface velocity on supporting boxes).
- **Movement checks:** `src/shared/movement.ts` (belt credit by support).
- **Validator:** `validate.ts` and `freespace.ts` (belt-aware carries and walks).
- **Bots:** belt-aware through the shared walker.
- **Client:** the S art (night lighting, belt with scrolling arrows).
- **Sketches and metrics:** `layout/gen-plan.mjs` (with `sheet-*.mjs`), `layout/metrics.md`,
  `maps/*.svg`; PNGs in the media folder.

## Out of Scope

- **Tiers M, L and LG** and every other mechanism: phases 3-5. Their layout here is a roadmap,
  not a commitment.
- **Making the halt public** (after the owner's approval, at the end of phase 4 at the earliest).
- **New disguise prop kinds.**
