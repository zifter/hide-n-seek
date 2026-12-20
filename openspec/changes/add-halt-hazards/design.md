# Design: The halt's tiers M, L and LG and its hazards

## Context

- **Phase 2** (`add-halt-s-tier`) holds the halt concept, the layout roadmap with sketches and
  metrics, and the static-fallback rule.
- **Phase 3** (`add-mechanism-lift`) holds the mechanism model:
  - support and anchors, and the rider advance every tick;
  - integer poses;
  - the trigger state machine with `seq`;
  - replay ownership;
  - the temporal checks (4 s out of reach at most, stop reach, gate cuts, swept clearance);
  - bots, controls and budgets.
- **Compiler today.** `compile.ts` cuts vertical slots only and picks the next lower floor
  globally. A ground-floor trapdoor would land on the track bed at -0.9 m instead of the cellar.
  Review of PR #22, finding 4.

## Goals / Non-Goals

**Goals:**
- M, L and LG as static tiers within their targets;
- each hazard added, checked and playtested on its own.

**Non-Goals:**
- motion that rotates or swings (phase 5);
- new disguise kinds.

## Decisions

### D1. Static tiers first

M, L and LG are blocked out with no mechanism. They must pass `level:check` in that state with the
targets of the sketch model:

| Tier | Spare in the sketch (static fallback) |
|---|---|
| M | 33.06% |
| L | 33.66% |
| LG | 28.02% |

Every mechanism is then added in its own PR. It must keep every target and pass its own checks
(below). A mechanism that fails is dropped, not forced.

### D2. Lift in L and LG

- The phase 3 lift is installed in the luggage room's north-east corner.
- **L:** ground ↔ bedroom, 3.6 m in 3.0 s.
- **LG:** ground ↔ coal store, 3.0 m in 2.5 s.
- Each tier's lift has two stops, so phase 3's model applies unchanged. No tier has a three-stop
  trip.
- The landing plates, the panel, the grille and the telegraph are as in phase 3.

### D3. See-saws

- **Shape.** A plank 2.4 x 0.5 m on a 0.45 m fulcrum. The ends rest at 0.0 and 0.9 m.
  - The platform see-saw's high end meets the 1.2 m timetable shelf by the 0.3 m step-up.
  - The track see-saw's high end meets the platform lip.
- **Collision.** Six step boxes of 0.15 m per rest pose. During the 500 ms tip, the step heights
  move linearly in integer millimetres.
- **Timed action.**
  - A tip starts when the load on the high half exceeds the load on the low half for 300 ms. Load
    is the count of bodies standing on that half; the cat counts as 3.
  - Leaving before 300 ms cancels it.
  - During the tip, new loads are ignored. After it, the state holds until the load reverses for
    300 ms.
  - Ties keep the state.
  - The state machine has `seq`, persists like the lift's, and replays recompute it from
    positions.
- **Riders.** Riders on a tipping plank move with it (support and anchors). A disguised hider may
  ride and tip it.
- **Validator.**
  - Both rests and the tip timeline are simulated.
  - The shelf spot is catchable at the rest where the plank is down: the cat nets the shelf from
    the platform at 1.2 m with the 1.8 m reach.
  - The shelf has a drop exit.
  - The 4 s rule holds trivially (the tip takes 0.5 s).

### D4. Trapdoor and lever

- **Shape.** 1.2 x 1.2 m in the luggage room (LG), over the coal heap in the coal store.
- **The opening names its target floor** (`cellar`), and the compiler cuts the luggage-room floor
  and the coal-store ceiling only. Nothing is cut through the track-bed level. The compiler gains
  explicit `targetFloor` on vertical openings, and a test checks that a ground-floor opening over
  the cellar lands in the cellar.
- **Lever** (Use, any walker). It starts a 1,200 ms countdown: a ring on the trapdoor and a creak
  shake that reduce motion replaces with the ring only. Then the trapdoor opens for 3,000 ms and
  locks for 25,000 ms. The state machine has `seq` and persists.
- **A fall** is 3 m onto the heap, with no stun. Carriers keep the cheese.
- **Coal store exits.** It has two static exits that do not need any mechanism: the coal stair to
  the yard and a cellar stair up into the luggage room's south-east corner. The lift is a third,
  optional exit. The cat walks back in about 10 s.
- **Reaction.** From the last safe step, with 200 ms latency and jitter, the cat can step off
  within the 1,200 ms. Tested.
- **Bots.** Mouse bots on normal and hard pull the lever only when they see the cat on the
  trapdoor. Seeker bots on hard step off when they see a mouse at the lever.
- **Validator.** With the trapdoor open, the luggage room keeps its exits round the hole. The
  landing zone has two exits. No route needs the trapdoor.

### D5. Dumbwaiter

- **Shape.** 0.6 x 0.6 x 0.5 m, mice and carriers only (the cat and disguised hiders do not fit).
- **Route.** Café ↔ flat kitchen (L), 3.6 m at 1.2 m/s in 3.0 s.
- **Hatches.** Grille hatches stay open 4 s at a stop, and the cat can net a rider through the
  hatch from the landing.
- **Machinery.** Phase 3's state machine, plates and pull cords.
- **Disguise.** Transforming aboard is refused (no room).

### D6. Mail chute

- **Shape.** Static and one way. The top is in the parlour at (8.4, 9.5, y 3.6) and the bottom in
  the ticket office at (8.4, 11.1, y 0): 3.6 m down over 1.6 m sideways. The bore is 0.44 m, so the
  cat does not fit.
- **Riders.** Mice and carriers slide it. A disguised hider cannot enter.
- **Collision.** A sloped run of boxes. The landing is on a step-level sorting bin in a room with
  three exits.
- **Validator.** Walks the chute as a one-way move for both small bodies and checks the landing
  rules.

### D7. Body rules per mechanism

| | Lift | See-saws | Trapdoor | Dumbwaiter | Chute |
|---|---|---|---|---|---|
| Cat | rides | rides, tips | falls; pulls the lever | no | no |
| Mouse | rides | rides, tips | falls; pulls the lever | rides | slides |
| Carrier | rides | rides | falls, keeps the cheese | rides | slides |
| Disguised hider | rides (cannot transform in the doorway) | rides, tips | falls | no; transforming aboard is refused | no |
| Ghost | passes through | passes through | - | passes through | - |

A ghost never becomes a walker mid-round, so it cannot be inside a mechanism when the round ends:
the next round respawns everyone.

### D8. Budgets and release

- **Phone.** Dressed L and LG are measured on the Galaxy A52 and the iPhone 11 (10 players,
  3 minutes) with the same thresholds as phase 3.
- **Server and CI.** The server benchmark runs on L and LG. CI times are reported per tier.
- **Release.** If everything passes and playtests are good, the owner is asked to make the halt
  public. Phase 5 motion stays off.

## Risks / Trade-offs

- [The trapdoor feels unfair to the cat] → The countdown, no stun, the cooldown, and the cat can
  use it too. It is dropped if playtests say so.
- [See-saw tipping disputes with many riders] → Load counts with the cat as 3, the 300 ms hold,
  ties keep the state.
- [L and LG art cost] → S art first; the budgets measured before LG art.

## Migration Plan

- The halt stays private until the owner approves. Each mechanism ships in its own PR and can be
  removed alone.
