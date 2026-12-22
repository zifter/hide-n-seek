# Proposal: Mice turn into objects again

## Why

Mice could turn into objects before the Babylon.js rebuild (`rebuild-on-babylon`, milestone 2 "Mouse
tricks"). The approved `hider-disguise` spec stayed, the feature did not come back. This change brings it
back by that spec, without redesigning it, and makes sure a new player finds it without being told.

## What Changes

- **The rules of `hider-disguise`** in the new code: one charge, a new one after 60 s, the nearest mug,
  slipper, cactus, book or jar within 3 m, no overlaps, slow sliding, 45 s at most, the wobble and the tail
  tip, who sees what, the net against the object's box. The server decides all of it.
- **A key and a button**: Q on desktop, a round button on a phone, with the charge or the time left. A line
  names the object the player would become, or says that nothing suitable is near. The role card and the
  rules list the key; the cat is told what to look for.
- **The change is seen**: the mouse shrinks and the real object's model pops up under a puff, 300 ms, with
  the artist's `transform` and `revert` clips.
- **Objects near every hiding spot**: 13 more small objects in the flat, so that each spot has one in reach.
- **Bots**: mice use the disguise at their spot and leave it when the cat is nearly on top of them. The bot
  cat suspects an object only for what it saw: it moved, wobbled, showed its tail, or stands where a mouse
  it was watching vanished.

## Out of scope

- The spare charge of the room economy: it returns with the economy.
- The charge for delivered cheese, and carrying cheese: the cheese heist is the next change.
- New kinds of objects, a new level, new models and changes to the characters.

## Impact

`src/shared/` (disguise rules, constants, net check, protocol, the flat), `src/worker/engine.ts` and
`bots/`, `src/client/` (scene, session, input, HUD, texts). The protocol version goes to 2: open tabs of the
old build reload. No new assets are downloaded; two baked light images and the title still are made again.
