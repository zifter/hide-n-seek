# Proposal: Rebuild Nooks on Babylon.js

## Why

Owner decision of 2026-12-20: the three.js implementation is scrapped. It grew a heavy pipeline
(asset generators, level stamps, multi-hour level validators, screenshot gates) around a game that
still did not look or play well. Nooks is rebuilt on Babylon.js, which gives us lights, shadows,
materials, skeletons, cameras and a GLB exporter out of the box, so the game and its art are written
with Babylon.js: the game in TypeScript, the assets as GLB files exported from Babylon.js.

Kept from before: the accepted specs (`openspec/specs`), the game design (1 cat seeks, the others
are mice, no crouch, phones required, nooks.zifter.dev, MIT), the UI v3 style and screen designs
(`design/ui`, spec `game-ui`) and the mouse and cat character designs (`design/characters`, spec
`character-performance`). Everything else was removed from main; git history keeps it.

## What Changes

- New client: Babylon.js 9 + Vite + TypeScript. The interface is UI v3 as an HTML/CSS overlay.
- Art: every asset (characters, environment, props, animations) is a detailed GLB made by an Astra
  6.3 worker (owner rule), with PBR textures and LODs, a reference-screenshot review and a size and
  triangle budget per asset class. Assets are placed on a map definition that keeps the collision
  boxes. Babylon lights and shadow generators light the scene.
- Movement and collision: a small shared TypeScript module (capsule against boxes), the same on the
  client, the server and the bots. No physics engine.
- Server: one Cloudflare Worker + one Durable Object per room, rewritten small. Bots run in the room.
- Milestone 1, the first playable: one small map (the flat), cat and mice, solo with bots and a
  friends room, on desktops and phones.
- Specs: `game-map` gets the flat instead of the gray-box house; `bot-players` drops the level stamp
  and contract in favour of a plain test; `character-performance` gets the new character budget; new
  `game-rendering` and `game-assets` capabilities.

## Milestones

1. **First playable** (this change, `tasks.md`): the flat, cat with the net, mice, hide and seek
   phases, results, solo with bots, friends room by code or link, touch controls, RU/EN.
2. **Mouse tricks**: disguise as household objects and the cheese heist.
3. **Ghosts and economy**: caught mice prank as ghosts, the shop, awards and the trophy ceremony.
4. **More house**: a second, bigger map and map choice in the lobby.
5. **Polish**: full character acting, sound, quality tiers tuned on real phones.

## Out of scope

- Production deploy. nooks.zifter.dev keeps serving the last three.js build until the owner
  approves the Babylon build (task 7.3); until then the deploy workflow stops at its first step.
- Milestones 2-5 beyond their one-line goal above; each gets its own change.
- Any new game rule. The specs stay the rules; this change only replaces the map and the bot checks.

## Impact

New `src/` (client, worker, shared), `assets/` (asset sources and licences), `public/assets/`
(GLBs), `design/assets/` (reference screenshots), `index.html`, Vite and Vitest configs, `package.json`
dependencies, CI steps for typecheck, tests and build. `design/` files move into `src/client` as
they are reused.
