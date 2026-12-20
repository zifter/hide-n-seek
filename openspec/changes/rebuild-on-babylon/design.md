# Design: Rebuild Nooks on Babylon.js

## Context

The repository now holds specs, the UI v3 design (`design/ui`: tokens, CSS, Geologica fonts, RU/EN
tables, screen and HUD layouts as reference TypeScript), the character designs (`design/characters`:
the procedural three.js cast as reference, and the character sheets in
`openspec/changes/archive/2026-12-20-prime-time-characters/design.md`), the hostname config and the
deploy guard. Process stays light: Vitest for logic, hand checks on two phones, no generators,
stamps or screenshot gates.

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
positions (spec `realtime-sync`).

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

### D6. Art: built in code at runtime, Babylon materials, lights and shadows

Recommendation: build everything at runtime in code; do not ship GLB files.

- **Map**: a map definition in `src/shared/maps/` lists boxes with a material tag, plus props,
  spawns, hiding spots and bot waypoints. The client turns it into meshes (`MeshBuilder`, merged per
  material with `Mesh.MergeMeshes`, thin instances for repeated props). The same boxes are the
  collision, so art and collision cannot drift apart and no checker is needed.
- **Characters**: the procedural cast from `design/characters` ported to Babylon `VertexData` with a
  `Skeleton`; clips are pose tables played through Babylon `Animation`/`AnimationGroup`, as the
  character sheets describe. One mesh per role, cloned per player with the player colour.
- **Materials**: `PBRMaterial` with metallic 0 and a fixed palette from the UI v3 tokens; a
  `NodeMaterial` only where a pattern is needed (wallpaper, knit), authored in code.
- **Lighting and shadows**: one `DirectionalLight` (the key) with a `ShadowGenerator` (PCF; map size
  2048 on High, 1024 on Low; characters and large furniture cast, every surface receives), one
  `HemisphericLight` for fill, ACES tone mapping in the image processing. No blob or painted
  shadows. Night or lamp moods later use Babylon point lights with their own shadow generators.
- **GLB export**: a development-only button exports the current scene or a character with
  `@babylonjs/serializers` `GLTF2Export`, to look at it in the Babylon Sandbox or share it. Exports
  are never committed or loaded by the game.

Why runtime over exported GLB: one source of truth with the collision, nothing to rebuild or check
in CI, small downloads (code only), and edits show up on reload. The cost is build time at load; the
target is under 300 ms on the reference phones (task 3.5).

### D7. Multiplayer server: keep Cloudflare Worker + Durable Objects

Kept, rewritten small. One Durable Object per room is exactly the model the specs describe
(authoritative roles, phases, timers, catches; WebSocket Hibernation), it fits the free plan, and the
domain, origin check and guarded deploy already exist. A separate game server would add hosting and
cost for nothing the game needs.

### D8. Bots

Bots live in the room Durable Object (spec `bot-players`). They move with the shared `step()` along
waypoints from the map definition, see through the shared line-of-sight check, and act through the
same server paths as humans. A seeker bot patrols and chases what it sees; a mouse bot runs to a
hiding spot and flees when seen. A Vitest test walks every waypoint link with the shared movement;
it replaces the old level stamp (spec delta).

### D9. The first map: the flat

One floor, about 14 x 10 m at mouse scale (mouse 0.36 m tall, cat 1 m): kitchen, living room and
hall. Furniture to hide under, behind and on top of, two levels of climbing (chairs to table, sofa to
shelf), 10 hider spawns, one cat spawn. Small enough to build and tune in days.

## Risks

- Babylon core size on phones: keep imports per module and check the bundle size in the build
  (task 1.3); the cold download limit in `character-performance` still applies.
- Shadows on low phones: Low uses a 1024 map and fewer casters; if that misses 30 fps, Low turns
  character self-shadows off before anything else.
