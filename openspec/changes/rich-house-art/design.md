# Design: Rich house art

## Context

### Current state (captured 2026-12-19, local dev build of `main`, desktop 1440x900 and Pixel 7
emulation)

What looks bad, concretely:
1. **Flat, unlit look.** One hemisphere light and one directional light, Lambert materials,
   `shadowMap.enabled = false`. Furniture has no contact shadows and seems to float; walls, floor
   and ceiling differ only by flat tint.
2. **One color per tag.** Every piece of furniture is the same brown, every wall the same grey;
   tables, sofa, fridge and shelves are indistinguishable boxes. No textures, trims, baseboards,
   windows or wallpaper.
3. **Empty rooms.** Rooms of 40-80 m2 hold two or three boxes each. From mouse height the view is
   mostly beige floor and a grey wall.
4. **Seeker first person fills the screen with one color.** Close to a wall or furniture, the whole
   screen is a single flat color with nothing to orient by; the translucent net bag covers a large
   part of the lower right screen.
5. **The attic has no roof** and shows a flat blue sky above bare walls; the garden is a flat green
   plane with cube bushes and a plank fence; the sky is one solid color.
6. **Avatars are capsules.** The mouse is a colored capsule with flat disc ears and a stick tail,
   with no animation; the seeker is a capsule with a cone hat. The player color covers the whole
   mouse, which makes them read as jelly beans, not mice.
7. **Props are primitives** (cylinders and boxes 5-30 cm), barely visible at a distance, so
   disguises are hard to read and the "slightly wrong" flaw is invisible.
8. **Lamps are white unlit spheres** that light nothing. Mouse holes are a black half-disc plus a
   yellow ring decal; cheese is a small yellow triangular prism.
9. **Scale reads wrong.** The mouse body (0.36 m) is half the height of the kitchen table, so mice
   look dog-sized. Body sizes do not change in this change; models are scaled to the level's
   collision sizes, and the level change decides furniture sizes.
10. **No antialiasing** (`antialias: false`): jagged thin table legs and railings.
11. **HUD white text without a backdrop** is hard to read on the beige walls; the seeker hiding
    phase is a plain black screen.

### Review history
The first version of this design was reviewed by Codex Astra at 21718c5. This version adds
per-file license evidence from source to output (D2), variant identity for props and disguises
(D7), gap and sightline validation against the level data (D4), AO that stays consistent with
batching and instancing (D5), a phone memory budget that is measured rather than estimated (D9),
complete download-size gates in CI (D9), and a kitchen prototype that comes first and gates the
rest and the estimate (D11). The re-review at b64827c led to: sightline checks to 16 m against what is
actually drawn after zone culling, LODs and draw distance (D4); asset loading from the solo panel
and direct room links (D10); auto quality step-down at sustained frame rates below 30 fps (D8);
proper GPU memory accounting and defined minute-1 and minute-3 samples (D9); and the bot marker
(D6).

## Goals / Non-Goals

Goals: a consistent cozy toy-like look; readable silhouettes for mice, props and hiding places;
animated characters; dense clutter; at least 30 fps on the reference phones on Medium quality.

Non-goals: see the proposal's Out of Scope. Layout and clutter placement belong to
`redesign-house-level`.

## Decisions


### D1. Art direction: toy diorama
- Shapes: chunky, slightly oversized, bevelled edges, low polygon counts, no realistic detail.
- Color: warm palette (cream walls, honey wood, terracotta, sage green, dusty blue accents), one
  shared 256x256 palette texture for most models (the KayKit and Kenney packs already work this
  way), so most of the house uses one material.
- Light: late-afternoon warm sun through windows indoors, warm lamp pools, cooler blue shade in the
  cellar and garden at dusk.
- Mouse-eye storytelling: crumbs, thread spools, buttons, dust bunnies, socks, toy blocks at mouse
  scale, so the floor level is interesting.

References for the look (descriptions, not assets to copy):
1. KayKit Furniture Bits sample renders: rounded furniture, pastel palette, soft shadows.
2. Kenney Furniture Kit room renders: clean low-poly interiors with a single colormap texture.
3. "Cozy game" lighting: golden window light, warm lamp pools, soft blue ambient.
4. Macro "toy photography" of dollhouses: big furniture legs, shallow fog, dust in the light.
5. Vinyl toy figures: simple rounded characters with big heads and ears, matte colors.

### D2. Asset sources and per-file license evidence
Allowed sources: CC0 packs and assets made in this repository (MIT). Planned packs: KayKit
Furniture Bits and Restaurant Bits (Kay Lousberg), Kenney Furniture Kit, Food Kit and Nature Kit,
Quaternius Furniture Low Poly and nature packs, Poly Haven and ambientCG textures. Characters, the
net, mouse holes, crumbs and the disguise props are generated in the repository (D6, D7).

The evidence chain is kept per file, from the source download to the shipped output:
1. **Source lock** `assets/sources.lock.json`: per pack, the download URL, retrieval date, archive
   SHA-256, the path and SHA-256 of the license file inside the archive, and the license id
   (`CC0-1.0`). The license file is copied verbatim to `assets/licenses/<pack>.txt`. A pack page
   snapshot (the page's license line, as text) is stored next to it.
2. **Source files**: every model or texture the catalog uses is named by `pack` + path inside the
   archive + file SHA-256. Generated assets name their generator script and its git blob hash.
3. **Provenance output**: `assets:build` writes `public/assets/provenance.json`. For every shipped
   file it lists the input source files (with their hashes), the transform steps and tool
   versions, and the resulting license. A shipped file made from several inputs lists all of them.
4. **CI check** `assets:check` fails when: a file in `public/assets/` has no provenance entry; an
   input hash does not match the lock; a pack's license file hash changed; a license is not
   `CC0-1.0` or own work; or the catalog references a pack not in the lock.
5. `assets/LICENSES.md` is generated from the lock and provenance (human-readable list of packs,
   authors and the shipped files that use them).

Raw packs are downloaded by `assets:fetch` into a git-ignored `assets/src/` and verified against the
lock before any build.

### D3. Pipeline
`npm run assets:build` (gltf-transform, MIT):
1. read the art catalog (`assets/catalog.json`: art id -> source file, node, scale, pivot,
   variants, collision proxy kind, LOD settings, palette remap);
2. dedupe, prune, weld, join meshes per material, quantize, `EXT_meshopt_compression`;
3. LODs for items over 500 triangles (meshoptimizer simplify at 50% and 20%);
4. textures to WebP (palette and UI) or KTX2/ETC1S (larger tileable textures) at most 512 px;
5. the AO bake of D5 for the shipped level;
6. write `public/assets/<name>.<hash>.glb`, `manifest.json` (art id -> file, variants, bounds,
   LODs, triangle and texture byte counts) and `provenance.json`.
The build pins tool versions. CI rebuilds from the locked sources and fails if any output hash
differs from the committed manifest.

### D4. Dressing a level, with gap and sightline validation
The level data is the `LevelDef` of `redesign-house-level` (aligned at its commit d830e08). The art
reads:
- `instances[]`: `id`, `zone`, `artId`, `variant`, `transform` (bottom-centre `pos`, `yaw`, `size`),
  `solid` (false means decor only, no collider) and `colliders` (`"auto"`, compiled from the shape,
  or explicit collider ids). The art-to-collision checks compare an item's art with exactly those
  colliders;
- `zones[]`: `bounds` (a list of disjoint boxes), `neighbours` and `mood` (the lighting mood);
- `openings[]` with `kind: "window"` and their `sill` and `top` heights for windows (glass, frames
  and window light); other opening kinds (doors, arches, mouse gaps, floor slots, chutes, gates)
  give the door, gap and gate art. Gates render as closed doors;
- `lamps[]` with `artId` for lamp models and light pools;
- `props[]` with one `artId` and one `variant` per instance (D7);
- `spots[]`: hide spots and their `cover` list (instance ids that make the cover), plus cheese, hole
  and spawn spots;
- `nav.nodes` and `nav.moves` for the gap and sightline checks.
The art dresses the level compiled for the round's tier: S (2-5 players), M (6-8), and for 9-10
players L (attic round) and LG (garden round), alternating by round number. Zones whose class the
tier does not open are not drawn, except their gates, which render as closed doors. The art and
size checks run for each of S, M, L and LG, and the first-visit download gate uses the largest
tier, since a room may start with 9-10 players.

The client builds:
- **static batches**: per zone and material, static items merged into one mesh;
- **instanced clutter**: items repeated at least 8 times are `InstancedMesh` per art id, variant and
  zone;
- **interactive objects** (disguise props, doors, lamps) stay separate so pranks animate them;
- **zone visibility**: the current zone and its neighbours are drawn; the exterior is a
  low-detail batch.

**Validation tooling** `npm run assets:check-level` (Node, three-mesh-bvh, no rendering). It loads
the level data, the manifest and the built meshes, places every item, and runs four checks:
1. **Bounds**: the art bounds of every item with `solid: true` lie within 5 cm of the union of its
   `colliders`; nothing that looks solid lacks a collider; items with `solid: false` are below the
   mouse step height or attached to a wall.
2. **Gaps**: for every navigation move, a capsule of each allowed body (at its one height; there
   is no crouching since `remove-crouch`) is swept along the move against the *art* triangles. Art may not block a passage that
   the collision allows. Any hit is an error naming the move and the item.
3. **False gaps**: for every collision box that blocks the mouse, rays from the box's sides at
   mouse height must hit art within 5 cm. Art may not show an opening where the collision is
   solid.
4. **Sightlines**: for every hiding spot, segments from the five mouse body sample points at the
   spot to the seeker eye at every navigation node within **16 m** (the longest bot view range and
   well past where a human seeker spots a mouse) are tested twice: against collision
   boxes (what the server's line of sight says) and against art triangles (what a player sees). A
   segment that is free for the server but blocked by art means a mouse there is "catchable but
   invisible"; one blocked by the server but free in art means "visible but uncatchable". Each zone
   may have at most 2% mismatching segments, and no hiding spot may have more than 10%. The report
   lists the worst spots with the items involved. Segments that pass through a window opening
   (`openings` with `kind: "window"`, between its `sill` and `top`) are skipped: glass is visible
   to players but blocks the net by design, so a mismatch there is intended.
5. **What is actually drawn**: the art side of check 4 uses the scene a player at that node would
   really render, not the full-detail level:
   - **zone culling**: only the viewer node's zone and its neighbours are drawn, so the check also
     fails when a hiding spot or cover item within 16 m and in line of sight lies in a zone that is
     not drawn from the viewer's zone (the zone neighbour list in the level data must then be
     extended);
   - **LODs**: each item is tested with the LOD it would show at that distance, at every quality
     level's LOD bias; a lower LOD may not open or close a sightline that the full model does not;
   - **draw distance**: clutter beyond a quality level's draw distance is removed for that quality.
     Instances listed in any hide spot's `cover`, and every item with `solid: true`, are never
     distance-culled; only other decor-only items may be;
   - **instancing and batching** do not change geometry, so they are covered by testing the placed
     meshes.
The checks run in CI on the shipped level for Low, Medium and High, and on fixtures with one
deliberate error each (a cover item in a culled zone, a LOD that opens a gap, a distance-culled
cover item).

### D5. Lighting, materials and consistent AO
- Materials: `MeshLambertMaterial` with an AO attribute on Low and Medium; `MeshStandardMaterial`
  (roughness only) on High. Tone mapping ACES Filmic, sRGB output.
- **AO, consistent with batching**: AO is baked once per shipped level at build time in **world
  space against the whole level** (all static solid and decor items and the architecture, across
  zone borders), with fixed parameters (32 cosine rays, 0.6 m max distance, the same falloff curve
  everywhere). The result is stored per placed item, so the same value lands in the mesh whatever
  batching the client picks:
  - merged static items: per-vertex AO in the batch vertex attribute;
  - instanced clutter: the model's own object-space AO (baked once per model) times a per-instance
    AO factor sampled at the instance's footprint (an instanced attribute);
  - interactive objects: object-space AO plus a contact-shadow decal; when a prank moves one, the
    decal moves with it, and the baked floor AO under its rest place stays (accepted, small);
  - characters: blob shadows (Low, Medium) or real shadows (High), no baked AO.
  The bake is keyed by the level hash and the catalog hash; a seam test renders no images but
  compares AO values of coincident vertices across zone borders (difference at most 0.05).
- **Sun**: one directional light. Medium: 1024 px shadow map rendered once after load
  (`autoUpdate = false`), static objects only. High: 2048 px, updated when an interactive object
  moves, with character shadows. Low: no shadow map.
- **Lamps**: emissive bulb plus an additive light-pool decal. High also uses up to 4 real point
  lights nearest to the camera. Lamp pranks drive the bulb, the pool and the point light together.
- **Fog and sky**: per-zone fog color, a gradient sky dome with soft clouds.
- **Antialiasing**: FXAA on Medium, MSAA on High, none on Low.

### D6. Characters and animation
Made in the repository by `scripts/build-characters.ts`: procedural low-poly meshes (about 1,500
triangles for the mouse, 2,500 for the seeker) with a small bone rig and keyframed clips written in
code, exported to glTF.
- **Mouse**: big round ears, pink nose, whiskers, a long tail, grey-brown body; the player color on
  the scarf, ear insides and a small backpack. Clips: idle, run, jump,
  carry, caught, ghost.
- **Bot marker**: bots wear a small antenna on the mouse's ear band (and on the seeker's hat), so
  bots that share a color are still told apart (`add-solo-bots` D11).
- **Seeker**: a chunky character of the seeker body size with a butterfly net; idle, walk, wind-up
  and swing clips. Its identity is a big ginger cat in a nightcap (owner decision, 2026-12-19).
- **Net**: wooden handle, metal hoop, cloth bag with a vertex wobble.
- Animation is chosen on the client from the interpolated state; remote characters beyond 15 m
  update at half rate.

### D7. Props and variant identity
- The five disguise props are generated to the exact `PROP_SIZE` boxes, each with 2-3 **variants**
  (for example mug: cream, blue stripe, red dots). A variant id names a model and a palette entry.
- Every real prop in the level data carries exactly one `artId` and one `variant`. The disguise state already
  records the source prop instance it copies. The snapshot for a disguised hider adds the source
  prop's variant, so every client renders the disguise with **the same model, variant, scale and
  material** as the real prop it copied. Only the flaw differs (wobble, tail tip, slight hue
  shift).
- An identity test renders nothing. It compares the mesh, material and variant used for a real prop
  with those used for a disguise that copied it, and they must be identical apart from the flaw
  nodes and the tint uniform.
- Cheese: a wedge with holes. Mouse holes: an arch in the baseboard with a dark interior and a
  doormat. Crumbs: an instanced crumb mesh.

### D8. Quality settings
`Settings.quality`: `auto` (default), `low`, `medium`, `high`, in the pause menu.

| | Low | Medium | High |
|---|---|---|---|
| Render scale | 0.75 | 1.0 (DPR capped at 1.5) | DPR capped at 2 |
| Shadows | none (AO + blobs) | static 1024 | 2048 + characters |
| Point lights | 0 | 0 | up to 4 |
| Clutter draw distance | 8 m | 14 m | 25 m |
| Antialiasing | none | FXAA | MSAA |

Auto starts at Medium on phones and High on desktops. It steps down one level when the frame rate
stays **below 30 fps** for a sustained period: over a sliding 5 s window, the median frame time is
above 1000/30 ms (about 33.33 ms). It skips the first 3 s after loading and after a quality change, steps down at most
twice per session, and never steps up during a round.

### D9. Budgets: frame, memory and download
**Frame budget on the reference phones (Medium):** at most 150 draw calls (Low 100), 300k visible
triangles (Low 150k), 3k triangles per character, one shadow-casting light, no point lights; the
`player-controls` frame-rate requirement with 10 players.

**Memory budget, measured.** Memory is accounted for properly and measured on the devices.

*GPU accounting* (the build computes it per zone; the stats overlay computes it for what is
actually uploaded, from the real formats and sizes):
- textures: the uploaded format, not the file. A KTX2 texture transcoded to ASTC, ETC2 or BC counts
  at that format's block size. If the device supports none, it counts at RGBA8. WebP and PNG count
  as RGBA8. Mipmaps add a third. The palette texture counts once;
- geometry: vertex and index buffers after meshopt decoding, including instance attributes, the AO
  attribute, skinning weights and morph data;
- render targets: the drawing buffer (width x height x render scale squared x 4 bytes, times the
  MSAA sample count on High), depth and stencil, the FXAA target on Medium, and the shadow map
  (1024 x 1024 x 4 bytes on Medium, 2048 x 2048 x 4 on High);
- skinned characters: bone textures or uniforms for 10 characters.

*Device measurement*: Chrome on Android through remote debugging (the memory panel and
`performance.measureUserAgentSpecificMemory()` where available), and Safari Web Inspector's Memory
timeline on the iPhone. Samples are taken every 10 s during a 10-player round that runs for at least 190 s, so the
minute-3 window is complete:
- **minute-1 sample**: the median of the samples from 50 s to 70 s after the round starts (after
  loading, the first zone changes and the shader warm-up);
- **minute-3 sample**: the median from 170 s to 190 s;
- the leak check compares the two: growth of at most 10%.
The results go into `docs/playtest.md`.

*Budget on Medium*: GPU textures at most 48 MB, geometry at most 40 MB, render targets at most 24 MB,
total tab memory at most 350 MB on the iPhone 11 and at most 400 MB on the Android reference. The
prototype measures the real numbers first, and the owner and coordinator revise the budget at the
prototype gate if it proves wrong.

**Download gates in CI.** `npm run size:check` builds the client and fails when a budget in
`size-budget.json` is exceeded. It covers every byte of a first visit:
- the HTML, JS and CSS bundles (Brotli size), the fonts, the meshopt decoder and the KTX2/Basis
  transcoder (JS and WASM);
- the asset manifest and every glTF and texture referenced by the shipped level for the first
  round (Brotli size where the Worker serves it compressed, raw size otherwise);
- totals: at most 8 MB for the first round on a cold cache; at most 2 MB per single file;
- deploy limits of Workers Static Assets: the file count and the per-file size limit, checked
  against the current documented values in the script.
The CI log prints a table per category, and the PR shows the difference from `main`.

### D10. Loading and fallback
Asset loading starts as soon as the player is likely to play, not only in the lobby:
- when the "Play solo" panel opens (solo games skip the lobby and start at once);
- when a direct room link (`/ABCD`) opens the join form;
- when the lobby is shown (create room, join by code).
The start screen itself loads nothing heavy. Loading is a single shared promise, so these entry
points never load twice, and the progress shows in the solo panel, the join form and the lobby. If a round
starts first, the client draws the collision boxes with a neutral material and swaps in the art
when ready. Failed downloads retry twice and then keep the fallback.

### D11. Kitchen pilot first (shared)
The kitchen pilot is task group 1 in all three changes: `redesign-house-level` (level data,
compiler subset and validator core for the kitchen), `add-solo-bots` (bots in the kitchen) and this
change (art). They share one gate. Its purpose is to replace guesses with measurements:
- the pipeline end to end (fetch, lock, build, provenance, size check) for the kitchen's assets;
- the pilot kitchen from the `redesign-house-level` data dressed with lighting, AO and the mouse
  character;
- the gap and sightline checks on the kitchen;
- measured frame time, draw calls, triangles and memory on both reference phones;
- bots navigating the kitchen (from `add-solo-bots`).
At the gate, the owner approves the style and the coordinator receives the measurements and a new
estimate for the remaining groups. Nothing after group 1 starts before that.

## Risks / Trade-offs

- **Pack styles may clash.** Mitigation: palette remap to one shared palette and the style gate at
  the prototype.
- **Dense clutter costs frames and memory.** Mitigation: zone visibility, instancing, draw
  distance per quality, measured budgets at the prototype.
- **Art suggesting false cover, or hiding mice the server can see.** Mitigation: the gap and
  sightline checks (D4).
- **AO seams between batches.** Mitigation: world-space bake per placed item and the seam test (D5).
- **Procedural characters may look plain.** Mitigation: the owner approves the mouse at the
  prototype; a CC0 rigged mouse can replace it later through the same manifest entry.

## Migration Plan

The new renderer ships behind a client setting `art=new` (dev default on, production off) until
the owner approves the playtest. The collision-box renderer stays as the loading fallback. The
only protocol change is the variant of a disguised hider in snapshots, which is optional, so older
clients ignore it.

## Decisions by the owner (2026-12-19)

- The seeker is a big ginger house cat in a nightcap with a butterfly net.
- Mice wear the player color on a scarf and a small backpack (not as body fur tint).
- The phone frame, memory and download budgets of D9 are approved as planned, to be revised at the
  pilot gate if the measurements prove them wrong.
