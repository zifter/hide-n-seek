# Design: A complete lift prototype

## Context

- **Movement** is client-simulated and uploaded as world positions. `checkMove`
  (`src/shared/movement.ts`) checks bounds and speed: horizontal speed with a 0.3 m budget,
  vertical speed up to 12 m/s, and a credit capped at 500 ms. Bots are stepped by the room with
  the shared walker.
- **Snapshots** go out every 100 ms, and clients interpolate remote players.
- **Holds** (mousetraps) freeze a held player's world position (`src/worker/engine.ts`, around
  lines 849-858).
- **Bot replays** (`src/worker/bots/replay.ts`) record bot actions as outputs, and golden runs pin
  state hashes per Node major version.
- **The validator** checks static geometry per tier, and a stamp binds its result to the sources
  (`add-map-choice` binds the source hash at build time).
- **The belt** (`add-halt-s-tier`) introduced support-based credit for a static surface. A lift
  adds a moving support with a timeline.

## Goals / Non-Goals

**Goals:**
- one lift, correct end to end on the server, in replays, in the validator, for bots, on a phone
  and under the tick budget;
- a pattern the phase 4 mechanisms reuse.

**Non-Goals:**
- more stops than two (the LG cellar stop is phase 4);
- rotation;
- ghosts acting on mechanisms.

## Decisions

### D1. The lift

| Item | Value |
|---|---|
| Place | A private fixture level: ground and upper rooms (3.6 m apart) with a stair as the static route. Its plan matches the halt's luggage room and bedroom, where phase 4 installs the same lift. |
| Cage | 1.4 x 1.4 m floor, 2.4 m high, open grille sides. Grille doors at both stops. |
| Net and line of sight | Pass through the grille cage and doors, like doors today. Players do not. |
| Travel | 1.2 m/s with no acceleration: 3,000 ms for 3.6 m. |
| Doors | Close over 1,000 ms (the telegraph), open over 500 ms, and stay open at least 4,000 ms on arrival. |
| Shaft | Gated at each stop by the closed landing door while the cage is away. There is no open shaft. |
| Capacity | Whatever fits on the floor. No limit beyond physics. |

### D2. Support, the authoritative rider model

- **Support state.** Each walker on the server has a `support`: `null`, `{ kind: "static" }` or
  `{ kind: "mech", id, since, anchor }`. The `anchor` is the walker's position in the cage's local
  frame, quantised to 1 mm.
- **Attach.** The server attaches a walker when, at an accepted upload or a server step:
  - its feet are within 0.05 m above the cage floor's top face;
  - its footprint overlaps the floor;
  - its vertical speed is not upward (no jump in progress).
- **Detach** happens on:
  - a jump;
  - the footprint leaving the floor;
  - the feet more than 0.05 m above the floor;
  - **transfer** at a stop. When the cage floor is flush with the landing (within 0.01 m) and the
    doors are open, a walker whose footprint is over the landing switches to static support.
- **Advance every tick.** Before snapshots, net tests, line of sight, triggers, holds and
  checkpoints, the server sets every attached walker's world position to the cage pose at the tick
  time applied to its anchor. A rider therefore moves with the lift even when its client sends
  nothing.
- **Uploads from a rider** carry `on: mechId` and a local position.
  - The server checks the local motion against the local previous position with `checkMove` (the
    lift's own motion is not part of it).
  - If the server's support differs from the claim (the server says the walker is not attached,
    or attached to something else), the upload is checked in world space with no credit.
  - Only motion while attached is credited, as the signed change of the cage transform over the
    attached part of the interval.
  - A claimed 3 m rise off the lift is therefore corrected.
- **Vertical envelope** (a new check for every walker, not only riders). Without support from a
  mechanism, a stair or a ramp, a walker's height may not exceed its height at its last ground
  contact plus the jump apex and the step-up (0.7 m + 0.3 m). The 12 m/s vertical speed limit
  alone would accept a 3 m rise in 250 ms. The negative fixture claims a 3 m rise over one 100 ms
  interval and over five intervals, and both are corrected.
- **Denied bodies.** None for the lift: every walker fits. Closed doors collide with players.
- **Dropped cheese** on the cage floor gets the same anchor and rides. The cheese return timer and
  visibility use its world position.
- **Holds.** A held rider's hold freezes its anchor, not its world position, so the held mouse
  rides with the lift and stays where the trap holds it on the cage floor. Traps cannot be placed
  on a mechanism.
- **Disconnects.** A disconnected rider keeps its anchor and rides. On reconnect the client gets a
  correction to the pose-derived world position and its support.
- **The cage under a non-rider.** Nothing can be under the cage: the shaft is gated, and the cage
  never moves into a body. A body in a closing door line reopens the doors.

### D3. The trigger state machine

- **Persisted state.**
  `lift = { seq, phase, at, target, since, pending, reopens, dwellUntil, plates }`.
  - `phase` is one of `open`, `closing`, `moving` or `opening`.
  - `at` and `target` are stop indices.
  - `since` is integer server milliseconds.
  - `pending` holds at most one stop.
  - `reopens` counts consecutive door reopenings.
  - `dwellUntil` is the end of the current stop's dwell.
  - `plates[i] = { latched, standingSince }` per landing plate. A plate is latched after it fired,
    until nobody stands on it.
- **Phases are closed-form.**
  - `closing` lasts 1,000 ms, `moving` lasts |Δh| / 1.2 m/s, and `opening` lasts 500 ms.
  - `open` lasts at least 4,000 ms, then leaves when `pending` is set.
  - Given `(state, now)`, the server advances through every phase boundary in order, so a late
    tick or a delayed alarm lands in the same state as on-time ticks. Each advance increments
    `seq`.
- **Calls.**
  - A plate press: standing 500 ms on a landing plate. The plate re-arms only after the player has
    left it.
  - The «Use» control at a landing or on the cage panel.
  - A call for the cage's own stop while it is `open` and nothing is pending extends `dwellUntil`
    to 4,000 ms from now. The total dwell at one arrival is capped at 8,000 ms, and once a call is
    pending no extension applies. Repeated same-floor presses can never postpone a pending
    departure.
  - A call for the other stop sets `pending` and is idempotent.
  - During `closing`, `moving` or `opening`, a call for the stop being left is queued as `pending`.
- **Concurrent calls in the same tick** are processed in order of stop index, then player id, so
  the result does not depend on message arrival order.
- **Doors.** A body overlapping a door line during `closing` sends the phase back to `opening`
  (`seq` increments). After 3 reopenings in a row, the cage waits `open` until the line is clear.
- **Restore.** Everything in the tuple restores exactly, including `reopens`, `dwellUntil` and the
  plate latches and standing times. A restore after two reopenings, or while a player still
  stands on a plate that already fired, continues exactly as without the restore. Tested.
- **Telegraph.** `closing` is the telegraph: an amber lamp on the cage and a countdown dial at both
  landings.

### D4. Determinism and replay ownership

- **Integer pose.** The pose is integer arithmetic: the cage height in millimetres is
  `from_mm + sign × floor(1200 × elapsed_ms / 1000)`, clamped. There is no floating point in the
  pose, so runtimes agree to the millimetre.
- **What a replay feeds:**
  - tick times;
  - external client messages, including `use` requests (player, mechanism, tick);
  - human positions as today.

  Plate activations and bot activations are recomputed by the engine during the replay. They are
  never fed back as inputs, so a broken trigger or a double fire cannot be masked.
- **What a replay asserts:**
  - the list of accepted transitions (`seq`, phase, `at`, `target`, `since`);
  - every rider's support and anchor at each snapshot;
  - the exact bot intents dispatched;
  - the final state hash.
- **Fixtures:**
  - two calls in one tick;
  - a call while moving;
  - repeated presses;
  - a rider holding the door;
  - a tick gap of 2 s mid-ride (a delayed alarm);
  - a restore mid-ride;
  - rejected calls;
  - a carrier riding with cheese;
  - a held rider;
  - a disconnect and reconnect aboard.
- **Golden runs.** One seeded round per role on the fixture, pinned on Node 22 and replay-checked
  on others.

### D5. Sync and prediction

- **Events.** The server sends `{ t: "mech", id, seq, phase, at, target, since }` on every accepted
  transition. `since` for `closing` is the acceptance time, and the 1,000 ms telegraph covers
  delivery.
- **The room view** carries the lift state for joiners and reconnects.
- **Prediction.** The client computes the pose from the latest state and its server-clock estimate
  and predicts its own walker with support. An out-of-order event (lower `seq`) is ignored.
- **Remote riders.** Snapshots carry `on` and the local position.
  - The client interpolates a remote rider in the cage's local space only between two snapshots
    with the same `on`.
  - When `on` changes, it blends from the old world position to the new one over 150 ms.
- **Bound, relative to legitimate motion.** At 200 ms simulated latency, a remote rider's rendered
  position, expressed in the cage's local frame, differs from its true local trajectory by at most
  5 cm through a full ride, boarding and leaving included. The error is measured against the
  rider's own legitimate motion (walking at 3 m/s moves 10 cm per frame at 30 fps), not as an
  absolute frame-to-frame step.

### D6. Temporal validation

- **Timeline.** The validator simulates the lift's state space: `open` at each stop, `closing`,
  `moving`, `opening`, under a canonical cycle and an adversarial caller who calls the other stop
  at every legal moment. It also covers a rider who stays aboard through repeated calls.
  - The pose is closed-form, so the validator evaluates exactly at every phase boundary and
    between them in 100 ms steps. Between boundaries, catchability changes only where the cage
    floor crosses a landing's reach band, and those crossing times are computed exactly. There is
    no error from the step size.
- **Catchable at time t** means a seeker cell, reachable with static support or on the cage floor
  at that time, has the sample within net reach and line of sight. The grille does not block.
- **Rules:**
  1. The longest consecutive uncatchable stretch for a rider, over all simulated timelines
     including waits, closing, repeated calls and the wrap of the cycle, is at most 4,000 ms. For
     this lift it is the 3,000 ms trip.
  2. Each stop's landing has a seeker cell in net reach of the whole cage floor, and that cell is
     on the static seeker route graph (reached by walking from the seeker spawn, not assumed).
     The proof does not assume the cage returns by itself: departure needs a pending call and an
     unblocked door. It rests on two facts the validator checks:
     - **A waiting seeker can call the cage.** The landing plate and the landing «Use» panel are
       within reach of that seeker cell. The cage then arrives within its remaining dwell
       elsewhere (at most 8,000 ms), plus door closing (1,000 ms), plus the trip (at most
       3,000 ms), plus door opening (500 ms): 12.5 s at most. The rider is then in net reach
       through the grille, and the grille keeps the rider in reach while the doors move.
     - **A rider who blocks the door is catchable.** A body in the door line at either stop is
       inside the cage or on the landing edge, both within net reach of that landing's seeker
       cell.

     Tests cover each case separately: a seeker calling the cage with a rider aboard, and a rider
     holding the door at the far stop while the seeker comes by the stair.
  3. With every shaft gate closed, the static graph keeps every route (the static-fallback rule of
     `add-halt-s-tier`). Gates cannot cut a path.
  4. Swept clearance: the cage's swept volume has 0.1 m of clearance from every static box except
     its docking faces. Every point of the path is checked, not only the stops.
- **Failing fixtures** (one per rule):
  - a shaft beam that pinches a rider mid-trip;
  - a gate that closes the only exit;
  - a 6 m trip (5 s, too long);
  - a landing with no seeker cell in reach.
- **Stamp.** The stamp records the mechanism definitions (in the level hash), the timeline results
  and the contract version. CI runs the full timeline checks. The Worker only verifies the bound
  stamp.

### D7. Bots

- **Nav moves:**
  - `use` (a plate or a panel), with the node, mechanism and target stop;
  - `ride`, with a board node, an alight node and the mechanism.
- **The planner** costs a ride at the bot's arrival time, using the pure pose and the current
  state: the wait until the doors open at its stop plus the travel. A missed ride (the doors close
  before boarding) triggers a replan, and the stair wins when its time is shorter than the next
  ride.
- **The driver** walks to the landing, presses or waits on the plate, boards only during `open`,
  stands clear of the door line, and alights during `open` at the target.
- **Carriers** use the lift both ways. Both landings are flush, so no jump is needed.
- **Perception.** Seeker bots follow a mouse into the lift only if they saw it board. Cage
  occupancy comes only from line-of-sight percepts.

### D8. Controls and UI

- **Keyboard.** F is «Use». E stays net and cheese. F does nothing unless a plate or panel is in
  range.
- **Touch.** A «Use» button (at least 56 px) appears above the jump button within 0.8 m of a
  landing plate or the cage panel. It never takes the cheese button's place. It works while the
  joystick and the camera are held, and it releases on a touch cancel.
- **Plates** call on standing 500 ms and re-arm after the player leaves, so there are no
  accidental repeated calls.
- **Telegraph.** A solid amber lamp and a countdown dial during `closing`. A ghost rattle only
  flickers the lamp briefly, with no dial. With reduce motion on, the door and cage shake is off
  and the lamp and dial stay.
- **Reaction time.** The 1,000 ms closing leaves at least 600 ms after a 200 ms delivery and a
  200 ms reaction, and the door line reopens for a body in it. Tests start from the last safe step
  with jitter.
- Both languages; safe areas on phones.

### D9. Budgets

- **Phone.** The Galaxy A52 and the iPhone 11 run the fixture scene with real lights, the cage and
  four doors moving as separate transforms, a blob shadow, dynamic line of sight, prompts and 10
  players riding and chasing for 3 minutes. The report must show a median of 30 fps or more and
  fewer than 5% of frames over 50 ms, plus memory and stalls.
- **Server.** The full-loop benchmark with 10 players riding repeatedly keeps `onTick` p99 under
  12 ms.
- **CI.** The fixture's temporal checks are timed and reported. Phase 4 plans its validation
  budget from these numbers, not from the earlier 1.5x guess.

## Risks / Trade-offs

- [Rider jitter on phones] → Local-space interpolation, a 5 cm bound tested at 200 ms latency, and
  integer poses.
- [Server cost of advancing riders] → O(riders) per tick; the benchmark gates it.
- [The grille makes the cage too easy for the cat] → Playtests. Solid walls would need a shorter
  trip to stay under 4 s.
- [Plate griefing] → Re-arming plates, the 4 s minimum dwell, and a single pending call.

## Migration Plan

- The fixture level is private. The lift ships in the halt only with phase 4.
- Protocol additions are optional fields and new messages. Clients without the `mechanisms`
  feature make such maps ineligible (`add-map-choice`).
