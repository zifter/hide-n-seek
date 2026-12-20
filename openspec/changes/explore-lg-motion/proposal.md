# Proposal: Experimental motion in the goods yard

## Why

The owner asked for rotating and swinging platforms. Rotation does not fit our axis-aligned box
physics, and it is the hardest motion to read and to keep comfortable on a phone. The review of
PR #22 asked to keep it out of the main plan, as a separate experiment with static alternatives.

This is phase 5 of 5:
1. `add-map-choice`;
2. `add-halt-s-tier`;
3. `add-mechanism-lift`;
4. `add-halt-hazards`;
5. `explore-lg-motion`.

## What Changes

- **A turntable** in the goods yard (LG). The deck is 4.8 x 1.2 m, modelled as two rows of 15
  squares of 0.6 m every 0.3 m, so it is continuous at every angle. Its boxes sweep a 5.09 m
  circle, so the pit is 5.4 m wide and 0.9 m deep. Boarding lips dock at the aligned ends. The
  deck turns 90° in 3 s every 12 s.
- **A swinging crate hoist** in the goods shed (LG). A 0.8 m crate moves between the floor and the
  1.6 m loft every 8 s, by translation only.
- **Both run behind an experimental flag**, off by default. With the flag off, phase 4's static
  alternatives stand in: a fixed bridge over the pit and crate steps to the loft.
- **Keep-or-drop criteria:**
  - support and clearance across the whole rotation;
  - the 4 s out-of-reach limit;
  - phone frame budget and comfort;
  - playtests.

  The owner decides with the results. Dropping either mechanism leaves the static alternative.

## Capabilities

### New Capabilities
- (none)

### Modified Capabilities
- `level-mechanisms`: rotating and swinging parts, and experimental mechanisms with static
  alternatives.

## Impact

- **Physics and collision:** rotation carry, the AABB chain of the deck.
- **Mechanism model:** the turntable and hoist as scheduled poses with integer time and quantised
  angles.
- **Validator:** support at every 1° of the turn, swept clearance with docking exceptions,
  timelines.
- **Bots:** ride moves timed by the schedule.
- **Client:** deck and crate meshes, comfort options.
- **The level** gets a feature flag. A map with the flag on needs clients that support it
  (`add-map-choice`).

## Out of Scope

- General rotating collision (oriented boxes), gears and pendulums.
- Turning the flag on in production without the owner's approval.
