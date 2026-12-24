## Context

The old characters were put together from ellipsoids in TypeScript, posed in Blender and exported by a page in the browser. The game knows them by their two materials, two levels of detail, bone names and clip names.

## Goals / Non-Goals

Both read at 2 m and at 10 m, from all sides and in motion, and look made by hand. No new draw calls, no new rules.

## Decisions

- **Sculpted by scripts.** A body is a distance field, so parts melt into each other. The mesh is thinned and gets its fine shape back as a normal map. Everything is original and can be built again (`assets/blender/README.md`).
- **One coat, one player material.** All that is not in the player's colour shares one set of 1024 maps, so a character stays two draws. The scarf of the cat has a dark edge, or an orange one would be lost on the fur.
- **Clips are computed.** Limbs reach for points, so a foot on the ground moves exactly as fast as the game moves the body. Springs move all that hangs. Clips lie last in the file and are replaced without a new bake.
- **The view of the cat uses its own model.** The paw and the net are cut from the loaded cat: nothing more to download, and they always match.
- **The net comes down where it catches.** The hoop is as wide as the rule of the catch (`NET.hoop`). In the cat's own view it goes to the mouse aimed at, and the stick grows. Another cat's lands flat on the floor 1.3 m ahead, about 1.55 m from its eye; the game keeps its upper body level meanwhile, or the steps of the legs would push the hoop into the floor.
- **See-through bodies draw their depth first.** Otherwise the far side shows through the near one. They cast no shadow, so it is no draw more.
- **The lighter model by graphics level:** from 8 m on High, 5 m on Medium, 2 m on Low.

## Risks / Trade-offs

A near character has 16.8 thousand triangles instead of 12.7. On Low the lighter model takes over at 2 m, so a full room is not heavier than before.
