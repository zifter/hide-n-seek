# Proposal: Living room and hall art, polished characters

## Why

The kitchen pilot of `rich-house-art` proved the pipeline, the style and the art-to-collision
checks on one room. The next art task group (`rich-house-art` group 3, characters and props) needs
the characters finished and a prop set for the rooms after the kitchen: the living room and the
hall, the two tier S rooms the hiders spawn in and the seeker starts from. The owner also decided
on 2026-12-19 that crouching is removed from the game, so the character clips must not rely on it.

## What Changes

- **Characters** (built in code, as in `rich-house-art` D6):
  - the mouse becomes an upright vinyl-toy mouse with a big head and ears, a scarf with fluttering
    ends and a backpack with a flap, pocket, buckle and straps in the player's color; clips idle,
    run, jump, carry (cheese held overhead), caught and disguise (a spin that shrinks it into the
    prop's place);
  - the seeker, a big ginger cat in a striped nightcap with a floppy tip, gets arms, a bell
    collar in the player's color, tabby stripes on the back and a new butterfly net (grip, brass
    ferrule, hoop, bag); clips idle, run, jump and catch (wind-up and sweep timed to the net);
  - the ghost becomes its own character: a translucent mouse spirit with a wispy tail instead of
    feet, still wearing the scarf in the player's color; clips idle and run;
  - no crouch clips; the clip choice uses speed, airborne and carrying only;
  - one-shot clips are played on events: the net swing (catch), a mouse being caught (caught,
    while its ghost appears) and taking a disguise (disguise, while the prop grows in its place).
- **Living room and hall prop set**: every instance of the two zones in the redesigned layout has
  art built at its collider size (fireplace, hearth, log basket, footstool, sofa seat and back,
  floor cushion, side and coffee tables, rocker, armchair, upright piano with keys and bench,
  sheet music, bookcase, step stool, radiogram with a TV-stand variant, floor lamp, yarn basket,
  curtains; console table, umbrella stand, coat stand, shoe rack, radiator, banister, newspaper
  stack, stair wall), plus the lamps (table lamp for the hall, floor lamp bulb for the living room)
  and soft decor (oval rugs, hall runner, shoes, wellies, ferns and a cactus, cardboard boxes,
  mirror, mantel clock, telephone, cushions, picture frames, a book set) with placements.
- **Disguise variants**: book b and c, cactus c (a succulent in a striped pot) and slipper c (a
  check felt slipper), each at the exact `PROP_SIZE`, so the living room's book, cactus and
  slipper clusters have the variety the layout asks for.
- **Sources**: KayKit Furniture Bits (CC0, already locked) for rugs, cushions, picture frames, a
  book set and a medium cactus, with per-file hashes in the lock; everything else generated in
  this repository by scripted modelling (`scripts/assets/generate-house.ts` on a shared mesh
  builder `scripts/assets/mesh.ts`), so CI can rebuild it byte for byte.
- **Checks**: a test places the living room and hall art from the built pack on the layout's
  colliders and runs the level art checks (bounds, decor rules, false openings); generated
  furniture stays under 1.5k triangles and props under 600; characters under 3k.
- **Review media**: a dev-only preview page and `npm run art:shots` render contact sheets,
  turntables, a character clip video and room mock-ups for the owner, outside the repository.

## Capabilities

### Modified Capabilities
- `house-art` (introduced by `rich-house-art`): adds the living room and hall art set, the extra
  disguise variants, the character clip set without crouch and the review renders.

## Impact

- `scripts/assets/` (new `mesh.ts`, `generate-house.ts`; `generate.ts` uses the shared builder;
  provenance lists every generator file), `assets/catalog.json`, `assets/sources.lock.json`,
  `public/assets/` (rebuilt pack: about 0.53 MB instead of 0.21 MB).
- `src/shared/art/placement.ts`: items away from walls that are clearly longer along z turn a
  quarter instead of stretching sideways (no change to kitchen placements or its AO).
- `src/shared/art/decor.ts`: soft decor placements for the living room and the hall.
- `src/client/art/characters.ts` (rewritten), `src/client/art/dress.ts` (ghost and net in the
  kit), `src/client/game/avatar.ts` (clip events, disguise poof, caught hand-over).
- Dev only: `art-preview.html`, `src/client/dev/art-preview.ts`, `scripts/art-shots.ts`.
- No protocol, server or level data change.

## Out of Scope

- Porting the living room and hall zones into the `LevelDef` and dressing them in game
  (`redesign-house-level` 2.1 and `rich-house-art` 4.4); this change ships the art and checks it
  against the layout's colliders now.
- Lamp placement by `artId` in the dresser (the kitchen pendant is still used for every lamp).
- Removing crouch from the game code (a separate change by the programmer).
- Device measurements on the reference phones (`rich-house-art` 1.7 and 5.3).
