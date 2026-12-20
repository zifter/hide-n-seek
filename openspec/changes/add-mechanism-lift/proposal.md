# Proposal: A complete lift prototype

## Why

Moving platforms are the halt's signature, and they are the riskiest part of the plan. They need:
- server support for riders;
- clear ownership of triggers in replays;
- validation over time;
- bots that can use them;
- controls and a phone budget.

The review of PR #22 (findings 1, 2, 3, 6 and 8) asked for one mechanism built end to end before
any other.

This is phase 3 of 5:
1. `add-map-choice`;
2. `add-halt-s-tier`;
3. `add-mechanism-lift`;
4. `add-halt-hazards`;
5. `explore-lg-motion`.

## What Changes

- **A two-stop lift**, proved on a private fixture level shaped like the halt's luggage-room stack
  (ground ↔ upper, 3.6 m). Phase 4 installs the same lift in the halt's tier L.
  - The cage is 1.4 x 1.4 m with grille doors that the net and line of sight pass through.
  - It travels at 1.2 m/s (3.0 s per trip).
  - The doors close over a 1 s telegraph, and the cage dwells 4 s at a stop.
- **Authoritative support.** The server knows what each player stands on. It keeps a rider's
  position in the lift's own space, and it advances riders every tick, so snapshots, the net, line
  of sight, triggers, mousetrap holds and checkpoints all see them where they are. The movement
  check subtracts the lift's motion only while the player is attached. Boarding, leaving, transfer
  at a stop, dropped cheese, holds and reconnects are defined.
- **A trigger state machine** with a sequence number, origin and target, phase and since.
  - Concurrent calls are broken deterministically. A repeated press is idempotent, and one
    pending call is queued.
  - A rider in the doorway reopens the doors.
  - Pending state survives a restore, and late ticks advance in closed form.
- **Replay ownership.** Replays feed only external Use requests and tick times. Plate and bot
  activations are recomputed. Replays assert transitions, anchors, bot intents and the final state.
- **Temporal validation.**
  - The lift's timeline is simulated, including adversarial calls.
  - The longest stretch during which a rider is out of the seeker's reach must be 4 s or less.
  - Every stop has a seeker cell in net reach of the cage.
  - Shaft gates may not cut any static path.
  - Swept clearance is checked.
  - Failing fixtures cover a pinch between poses, a blocked exit and a long ride.
- **Bots** use and ride the lift. They cost the wait at their arrival time, replan a missed ride,
  and act only on what they can see.
- **Controls.** A separate «Use» binding (F; E stays net and cheese) and a stable touch button
  above jump. Call plates call the lift when stood on, and re-arm only after the player steps off.
  A real departure telegraph (a lamp and a countdown dial) is distinct from a ghost rattle.
- **Budgets.** A device benchmark on the fixture scene with real lights, moving cage and doors, and
  dynamic line of sight. Server tick p99 under 12 ms with riders. CI time for the temporal checks
  is measured before phase 4.

## Capabilities

### New Capabilities
- (none; `level-mechanisms` is introduced by `add-halt-s-tier`)

### Modified Capabilities
- `level-mechanisms`: lifts, riding, warnings, no permanent safety, temporal checks, bots.
- `realtime-sync`: mechanism state sync, movement checks for riders, smooth riders for others.
- `player-controls`: the «Use» control.
- `ghost-spectators`: ghosts and mechanisms.

## Impact

- **Shared:**
  - `src/shared/level/` (mechanism definitions; lift pose in integer millimetres);
  - `src/shared/physics.ts` (support and carry);
  - `src/shared/movement.ts` (attached checks);
  - the protocol (`mech` events, `on` and local position in snapshots and uploads, `use`).
- **Worker:**
  - `engine.ts` (support tracking, rider advance, lift state machine, holds on movers, cheese on
    movers);
  - `room.ts` (persistence);
  - `bots/` (use and ride moves, planner, perception);
  - `bots/replay.ts` (input ownership).
- **Validator:** `validate.ts` and `freespace.ts` (timeline simulation, stop reach, gate cuts,
  swept clearance); the stamp includes mechanism results.
- **Client:**
  - prediction on supports;
  - interpolation in mechanism space;
  - the lift's meshes (cage and doors move separately);
  - the Use binding and button, telegraph UI.
- **Tests:** physics, engine, replay, validator fixtures, bots, client, the full-loop benchmark and
  the phone report.

## Out of Scope

- The halt's tiers M and L as level data, and every other mechanism (phase 4).
- Rotating or swinging parts (phase 5).
- Ghosts triggering or stalling mechanisms.
