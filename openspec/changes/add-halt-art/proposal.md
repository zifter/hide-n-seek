# Proposal: Art for the Branch-Line Halt, tier S

## Why

The halt's tier S (`add-halt-s-tier`) is gray-box: `LEVELS.halt.dressed` is false and the game
draws its colliders as boxes. Its task 3.1 asks for the S art from the list in
`openspec/changes/add-halt-s-tier/art-needs.md`, so that the phone budgets (tasks 3.2 and 3.3) are
measured on the dressed level.

## What Changes

- **Instances.** Every art id of tier S gets a model in the Nooks toy-diorama style, generated in
  the repository at its collider size: platform benches, milk churns, crate steps, canopy pillars,
  the timetable shelf, the luggage trolley with cases and the flower tub; the clerk's desk, chair,
  safe, ticket rack, tea table and waste basket; the iron stove with its warming shelf and fender,
  bench rows, the newspaper stand and paper bundles, lost-property shelves, a potted palm, a coal
  scuttle and an umbrella stand; the café counter with a glass case and a cake stand, café tables,
  a coat rack and crates; the range, sink, larder and flour sacks; the parcel belt, lockers and a
  boot rack.
- **Lamps.** Ceiling lamps for the platform (gas lanterns under the canopy), the ticket office
  (a green desk-lamp shade hung low), the café and the corridor (a caged work light), chosen by
  the lamp's `artId` when the catalog marks the item as a ceiling lamp.
- **Night and moods.** A night lighting preset for levels whose zones have night moods: a dark-blue
  sky and fog, a cool moonlight, a dim blue ambient and warm lamp pools tinted per mood.
- **Structure kit.** Wall and ceiling materials per zone: brick on the platform side with a night
  backdrop of the track and fence on the platform's north wall and a plank canopy as its ceiling;
  plaster with a dado in the hall, ticket office and café; painted brick in the corridor; white
  tiles in the kitchen. The ticket hatch and the kitchen pass (mouse gaps) are cut out of the wall
  art, which drew a solid wall where the collision is open.
- **The belt.** A separate mesh on the belt's top with slats and arrows scrolling at the belt's
  surface velocity (0.8 m/s west).
- **Registry.** `LEVELS.halt.dressed` becomes true.
- **Checks.** A test runs the level art checks (bounds against the union of colliders, decor
  rules, gaps on every nav move, false openings and sightlines at Low, Medium and High) on the
  dressed halt; `assets:check`, the rebuild check and `size:check` cover the pack.

## Capabilities

### Modified Capabilities
- `house-art` (introduced by `rich-house-art`): art for the halt's tier S, night lighting by mood,
  lamps by art id, per-zone wall materials, mouse gaps visible in the wall art, the moving belt.

## Impact

- `scripts/assets/generate-halt.ts` (new), `scripts/assets/generate.ts`, `scripts/assets/lock.ts`
  (generator list), `assets/catalog.json`, `public/assets/` (one pack for both levels).
- `src/shared/art/arch.ts` (mouse gaps cut), `src/shared/art/placement.ts` (catalog `mount`).
- `src/client/art/dress.ts` (moods, lamps by art id, zone materials, belt), `src/shared/level/levels.ts`.
- No collision, level data or protocol change.

## Out of Scope

- Tiers M, L and LG (their lists follow each blockout).
- Phone and server measurements (`add-halt-s-tier` 3.2 and 3.3), the playtest (3.4).
- Per-level art packs (the halt rides in the shared pack while it stays inside the budget).
