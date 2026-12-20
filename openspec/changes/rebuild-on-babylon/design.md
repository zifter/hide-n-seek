# Design: Rebuild Nooks on Babylon.js

## Context

The repository now holds specs, the UI v3 design (`design/ui`: tokens, CSS, Geologica fonts, RU/EN
tables, screen and HUD layouts as reference TypeScript), the character designs (`design/characters`:
the procedural three.js cast as reference, and the character sheets in
`openspec/changes/archive/2026-12-20-prime-time-characters/design.md`), the hostname config and the
deploy guard. Process stays light: Vitest for logic, one asset budget check, reference screenshots
reviewed by the owner, hand checks on two phones; no level stamps or screenshot diff gates.

## Decisions

### D1. Layout

```
src/shared/   rules, protocol, constants, map definitions, movement and collision (pure TS)
src/worker/   Worker routing and the Room Durable Object (with bots)
src/client/   Babylon.js scene, characters, input, net, UI v3 overlay, i18n
```

`src/shared` is imported by both sides. Babylon.js is a client-only dependency (`@babylonjs/core`
ES modules, imported per file so Vite tree-shakes it).

### D2. Scene and camera

One `Engine` (WebGL2, antialias on) and one `Scene`. Hardware scaling caps the render resolution
at device pixel ratio 2 (1.5 on Low). Static meshes are frozen (`freezeWorldMatrix`,
`material.freeze()`), and `scene.skipPointerMovePicking` is on.

One `UniversalCamera` with Babylon's default inputs detached; our input module drives it per role
(spec `player-controls`): mice third-person behind the avatar, pulled in front of walls by a
ray against the map boxes; the cat first-person with the net in view; ghosts free-fly.

### D3. Character controller and physics: simple custom, no Havok

Movement is a shared fixed-step function `step(body, input, dt, map)`: a capsule against
axis-aligned boxes, with gravity, jumping, step-up and sliding along walls. The client runs it for
the local player at 60 Hz; the room server runs the same code for bots and for checks on uploaded
positions (spec `realtime-sync`). The "capsule" is modelled as an upright
cylinder of the body's radius and height: flat feet stand on box edges and tops without sliding off,
and the map is all boxes, so rounded ends would add work and no play value.

Why not Havok: the server and the bots need the same movement, and Havok's WebAssembly in the Worker
adds about 2 MB and start-up time for no gain on maps built from boxes. Babylon's own
`moveWithCollisions` is client-only. One small module that runs everywhere is lighter. Havok can come
back later for decorative effects (things that fall over) on the client only.

### D4. Mobile touch controls

HTML overlay in the UI v3 style, Pointer Events, `touch-action: none`: a floating joystick on the
left, drag to look on the right, role buttons on the right thumb (spec `game-ui`, touch controls per
role). Babylon's `VirtualJoystick` is not used: it draws on its own canvas and cannot take the UI v3
look or safe areas.

### D5. Interface: HTML/CSS overlay, not Babylon GUI

Recommendation: UI v3 as HTML/CSS above the canvas. UI v3 already exists as CSS tokens, fonts and DOM
layouts, so it moves over nearly as is; HTML gives crisp text, RU/EN layout, screen readers, safe
areas and reduced motion for free. Babylon GUI is kept for world-space labels only if we need them
(names over heads), via `linkWithMesh`.

### D6. Art: GLB assets made by Astra workers, placed on the map; Babylon lights and shadows

Owner rule of 2026-12-20: every asset (characters, environment, props, animations) is made by an
Astra 6.3 worker (codex, gpt-6.3-astra, high effort) by default, not by Claude, to a real quality
bar: detailed modelled geometry, not a few boxes.

- **Format**: one GLB per asset in `public/assets/<class>/<id>.glb`, loaded with
  `SceneLoader.ImportMeshAsync` (`@babylonjs/loaders`). Each GLB has proper normals and UVs, PBR
  metallic-roughness materials with textures (base colour, normal, occlusion-roughness-metallic as
  WebP), and its LODs as named meshes (`_LOD0`, `_LOD1`) that the loader wires with `addLODLevel`.
  Characters are skinned, with their clips in the same GLB, named as in `character-performance`.
- **Authoring**: the worker models in Babylon.js code (`assets/src/<id>.ts`: `VertexData`, CSG2,
  baked procedural textures) and exports with `@babylonjs/serializers` `GLTF2Export` from a
  development-only workbench page (`/workbench.html?asset=<id>`). If code modelling cannot reach the
  bar for an asset, the worker may use Blender instead; the GLB then passes the same budget and
  review. Bought or downloaded assets only with a CC0 licence noted in `assets/LICENSES.md`.
- **Quality bar**: for every asset, the workbench renders reference screenshots on a fixed stage with
  the game's lights (front, three-quarter, close-up, and LOD1 at phone distance; characters also in
  idle, run and their action pose). They are committed in `design/assets/<id>/`. The asset PR shows
  them, and an asset ships only after the owner accepts them. The kept designs (`design/ui` palette,
  the character sheets) are the style reference.
- **Budgets** per asset class (LOD0 / LOD1 triangles, textures, GLB size):

  | Class | LOD0 | LOD1 | Textures | GLB |
  |---|---|---|---|---|
  | Character (mouse, cat with net), with clips | 15k | 4k | 1024², 3 maps | 1.5 MB |
  | Large furniture (sofa, table, fridge, stove) | 6k | 1.5k | 1024² | 700 KB |
  | Small prop (mug, slipper, book, jar, cactus) | 1.5k | 400 | 512², shared atlas allowed | 200 KB |
  | Room kit (walls, floor, doors, windows), per room | 20k | n/a | tiling 1024² | 1.5 MB |

  Scene limits on Low for the flat with 6 players: at most 250k visible triangles and 150 draw
  calls; the cold download stays within the 8 MB of `character-performance`. `npm run assets:check`
  (a small Node script) reads every GLB and fails CI if an asset exceeds its class budget, misses a
  LOD, normals, UVs or textures, or has no reference screenshots.
- **Map and collision**: the map definition in `src/shared/maps/` keeps the collision boxes,
  spawns, hiding spots and bot waypoints, and places assets by id with a position and rotation.
  Collision never comes from the GLBs. A development toggle draws the collision boxes over the art,
  and the asset's map review checks that they match.
- **Lighting and shadows**: one `DirectionalLight` (the key) with a `ShadowGenerator` (PCF; map size
  2048 on High, 1024 on Low; characters and large furniture cast, every surface receives), one
  `HemisphericLight` for fill, ACES tone mapping in the image processing. No blob or painted
  shadows. Night or lamp moods later use Babylon point lights with their own shadow generators.
- **Placeholders**: until an asset is accepted, the game draws its collision boxes in a flat
  material, so code work never waits for art.

### D7. Multiplayer server: keep Cloudflare Worker + Durable Objects

Kept, rewritten small. One Durable Object per room is exactly the model the specs describe
(authoritative roles, phases, timers, catches; WebSocket Hibernation), it fits the free plan, and the
domain, origin check and guarded deploy already exist. A separate game server would add hosting and
cost for nothing the game needs.

### D8. Bots

Bots live in the room Durable Object (spec `bot-players`). They move with the shared `step()` along
waypoints from the map definition, see through the shared line-of-sight check, and act through the
same server paths as humans. A seeker bot patrols and chases what it sees; a mouse bot runs to a
hiding spot and flees when seen. Milestone 1 perception follows `bot-players` with these simplifications, each covered by a test
in `test/engine/bots.test.ts`: the 6 px size test is replaced by the difficulty's view range; a
mouse bot sees the cat all around within its view range (its third-person camera turns freely);
there are no zone lighting ranges yet (one lit flat). Bot state is not part of the recorded-replay
determinism yet: bots draw only from seeds of the room code, round and bot id, and re-plan after a
restart. A Vitest test walks every waypoint link with the shared movement;
it replaces the old level stamp (spec delta).

### D9. The first map: the flat

One floor, about 14 x 10 m at mouse scale (mouse 0.36 m tall, cat 1 m): kitchen, living room and
hall. Furniture to hide under, behind and on top of, two levels of climbing (chairs to table, sofa to
shelf), 10 hider spawns, one cat spawn. Small enough to build and tune in days.

## Risks

- Babylon core size on phones: keep imports per module and check the bundle size in the build
  (task 1.3); the cold download limit in `character-performance` still applies.
- Asset weight: detailed GLBs are the biggest download. The class budgets and LOD1 keep them in
  check; the flat loads only the assets it places.
- Shadows on low phones: Low uses a 1024 map and fewer casters; if that misses 30 fps, Low turns
  character self-shadows off before anything else.
