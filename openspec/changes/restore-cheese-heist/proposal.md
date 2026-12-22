# Proposal: The cheese heist comes back

## Why

Before the Babylon.js rebuild (`rebuild-on-babylon`, milestone 2 "Mouse tricks") mice could steal cheese and
win by it. The approved `cheese-heist` spec stayed, the feature did not come back. Without it a mouse has
no reason to leave a good hiding spot. This change brings it back by that spec, without redesigning it, and
makes sure a new player finds it without being told.

## What Changes

- **The rules of `cheese-heist`** in the new code: three pieces at random spots when the search starts, one
  second of holding still to take one, a carrier who is slower, cannot jump or disguise and leaves crumbs,
  drops and returns, two mouse holes, points, the extra disguise charge, and the win by the third piece. The
  server decides all of it.
- **A key and a button**: hold E on desktop, a round button on a phone, with the progress of the take. The
  same control puts the piece down.
- **A mouse is led**: marks over the scene show where the pieces lie and, with a piece in its paws, where
  the holes are, with the distance. A line names what the control does now. The role card, the rules and the
  help of the first rounds mention it, RU and EN.
- **The cat has its clues**: the piece over the mouse's head, the crumbs, the counter, and a warning when one
  more piece would lose it the round. Its card and rules say so.
- **The artist's clips and model**: `carry` and `carryIdle`, and the cheese already in the asset library.
- **Bots**: a mouse bot that has not seen the cat for a while fetches cheese, one bot at a time. The bot cat
  goes by what a person would see: an emptied spot, the counter, crumbs, a mouse with cheese.
- **A bot cat no longer walks against a chair for the rest of a round**: the check for a free way missed
  furniture narrower than the cat.

## Out of scope

- Coins, the shop and the spare charge of the room economy, and the awards after a round.
- New cheese spots, holes, levels or models.
- The house: it is not played yet. Its variants already have spots and holes for the same rules.

## Impact

`src/shared/` (cheese rules, constants, protocol, the free-way check), `src/worker/engine.ts` and `bots/`,
`src/client/` (scene, session, input, HUD, texts). The protocol version goes up: open tabs of the old build
reload. The cheese model (`prop/cheese.glb`) is downloaded when a round begins.
