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

### D2. Asset sources and licensing
Allowed sources: CC0 packs, plus models and textures made in this repository (MIT). Planned packs:
- KayKit Furniture Bits and Restaurant Bits (Kay Lousberg, CC0): furniture, kitchen.
- Kenney Furniture Kit, Food Kit, Nature Kit (CC0): furniture, food including cheese, garden.
- Quaternius Furniture Low Poly and nature packs (CC0): extra furniture, plants, trees.
- Poly Haven and ambientCG (CC0): a few tileable textures (floorboards, wallpaper, brick,
  soil), downsized to 256-512 px.
- Characters, net, mouse holes, crumbs and the disguise props: made in the repository from code
  (D6), so they match collision sizes exactly.

`assets/LICENSES.md` and `assets/ledger.json` list every shipped file with source pack, URL,
author, license and the date it was fetched. `npm run assets:check` (in CI) fails when a file in
`public/assets/` has no ledger entry or the entry's license is not CC0 or "own". Raw packs are
downloaded by a script into a git-ignored `assets/src/` directory, with pinned URLs and SHA-256
checksums; nothing from them ships unless it is referenced by the manifest.

### D3. Pipeline
`npm run assets:build` (gltf-transform, MIT):
1. read the art catalog (`assets/catalog.json`: art id -> source file, node, scale, pivot,
   collision proxy kind, LOD settings, palette remap);
2. dedupe, prune, weld, join meshes per material, quantize, `EXT_meshopt_compression`;
3. LODs for items over 500 triangles (meshoptimizer simplify at 50% and 20%);
4. textures to WebP (palette and UI) or KTX2/ETC1S (larger tileable textures) at most 512 px;
5. write `public/assets/<name>.<hash>.glb` and `manifest.json` (art id -> file, bounds, LODs).
Output files are committed only through the build (CI checks that a rebuild gives the same
hashes). The client loads the manifest, then the glTF files needed by the level, through
`GLTFLoader` with the meshopt decoder.

### D4. Dressing a level from level data
The level data format (owned by `redesign-house-level`) supplies, per item: art id, transform,
optional color variant, zone, and whether it is solid (linked to collision boxes) or decor only.
It also supplies zones (bounds, neighbours, lighting mood), lamp anchors and window openings.
Placeholder names here are aligned in task 1.1.

The client builds:
- **static batches**: for each zone, all static solid and decor items that share a material are
  merged into one mesh (one draw call per zone per material);
- **instanced clutter**: items repeated at least 8 times (books, cans, crumbs, socks, plants) are
  `InstancedMesh` per art id and zone;
- **interactive objects** (disguise props, doors, lamps) stay separate objects so pranks animate
  them;
- **zone visibility**: the current zone and its neighbours are drawn; other zones are hidden. The
  garden and the house exterior are drawn from inside only through windows and doors as a
  low-detail exterior batch.

**Art and collision agree.** For every solid item, the bounding box of its art must lie within
5 cm of the union of its collision boxes, and gaps that the collision leaves open (under a sofa,
behind a cupboard) must look open. `npm run assets:check-level` renders nothing; it compares the
manifest bounds with the level collision data and fails on mismatches. Decor-only items must be
small (under the mouse step height) or attached to walls, so they never look like cover that is
not there.

### D5. Lighting and materials
- Materials: `MeshLambertMaterial` with vertex colors for AO on Low and Medium;
  `MeshStandardMaterial` (roughness only, no metalness maps) on High. Tone mapping: ACES Filmic;
  output sRGB.
- **Baked AO**: the asset build bakes per-vertex ambient occlusion into the merged zone geometry
  (raycasting with three-mesh-bvh against the level, 32 rays, at build time for the shipped level).
  No lightmap UVs needed.
- **Sun**: one directional light. Medium: 1024 px shadow map rendered once after the level loads
  (`autoUpdate = false`), static objects only. High: 2048 px, re-rendered when an interactive object
  moves, characters cast real shadows. Low: no shadow map, the AO bake and blob shadows only.
- **Characters**: blob shadow decals (one instanced mesh for all) on Low and Medium.
- **Lamps**: emissive bulb plus a soft additive light-pool decal on floor and walls. High also uses
  up to 4 real point lights, chosen nearest to the camera. Lamp flicker pranks drive both.
- **Fog and sky**: per-zone fog color (warm indoors, blue in cellar and garden); a gradient sky dome
  with a low sun and soft clouds texture.
- **Antialiasing**: FXAA on Medium, MSAA (renderer `antialias`) on High; none on Low.

### D6. Characters and animation
Made in the repository by `scripts/build-characters.ts`: a procedural low-poly mesh (about 1,500
triangles for the mouse, 2,500 for the seeker) with a small bone rig (root, spine, head, two ears,
tail with 3 bones, four legs), keyframed animation clips written in code, exported to glTF by
gltf-transform.
- **Mouse**: big round ears, pink nose, whiskers as 2 quads, a long tail; grey-brown body; the player
  color on the scarf, ear insides and a small backpack, so a mouse reads as a mouse and the owner is
  still recognizable. Clips: idle (breathing, ear twitch), run, crouch idle, crouch walk, jump,
  carry (cheese held above the head), caught (tumble into the net), ghost (floating, translucent,
  sheet-like tail).
- **Seeker**: a chunky character of the seeker body size holding a butterfly net; idle, walk,
  wind-up and swing clips. The seeker character's identity (for example a big ginger cat in a
  nightcap) is a design choice for the owner.
- **Net**: wooden handle, metal hoop, a cloth bag mesh with a simple vertex wobble shader.
- Animation runs on the client from the interpolated state (speed, posture, carrying, swing
  events); remote characters beyond 15 m update animation at half rate.

### D7. Props, cheese, holes
The five disguise props (mug, slipper, cactus, book, jar) are made in the repository to the exact
`PROP_SIZE` boxes, with two or three color variants each. Real props and disguised hiders use the
same model and material; only the existing flaw (wobble, tail tip, slight hue shift) differs, and
the tail tip uses the mouse tail mesh. Cheese: a wedge with holes; mouse holes: an arch cut-out in
the baseboard with a dark interior and a small doormat; crumbs: an instanced crumb mesh.

### D8. Quality settings
`Settings.quality`: `auto` (default), `low`, `medium`, `high`, in the pause menu.

| | Low | Medium | High |
|---|---|---|---|
| Render scale | 0.75 | 1.0 (DPR capped at 1.5) | DPR capped at 2 |
| Shadows | none (AO + blobs) | static 1024 | 2048 + characters |
| Point lights | 0 | 0 | up to 4 |
| Clutter draw distance | 8 m | 14 m | 25 m |
| Antialiasing | none | FXAA | MSAA |
| LOD bias | far LODs early | default | near LODs longer |

Auto starts at Medium on phones and High on desktops, and steps down one level if the median frame
time over 5 s stays above 30 ms (at most twice, never up during a round).

### D9. Budget on the reference phones (Medium)
- Draw calls: at most 150 per frame (Low: 100).
- Visible triangles: at most 300k (Low: 150k); characters at most 3k each.
- GPU texture memory: at most 48 MB.
- Download for the first round: at most 8 MB compressed (code plus art), with art loading in the
  lobby; Worker static assets stay far below the 25 MiB per-file limit.
- Shadow-casting lights: one. Real-time point lights: none on Medium.
- Frame time: the `player-controls` mobile performance requirement (median at least 30 fps, fewer
  than 5% of frames over 50 ms) with 10 players.
The dev stats overlay (extends the existing FPS meter) shows draw calls, triangles, textures and
geometries from `renderer.info`. A CI check fails if the total of `public/assets/` grows over the
download budget.

### D10. Loading and fallback
The lobby starts loading the manifest and the level's glTF files and shows progress. If the round
starts before loading finishes, the client draws the level's collision boxes with a neutral
material (today's look) and swaps in the art when it arrives. Failed asset downloads retry twice
and then keep the fallback, so a bad network never blocks play.

## Risks / Trade-offs

- **Pack styles may clash** (KayKit vs Kenney vs Quaternius). Mitigation: palette remap in the
  pipeline to one shared palette, a style board review with the owner before dressing all zones.
- **Dense clutter costs frames**. Mitigation: zone visibility, instancing, draw distance per
  quality, budget overlay, and testing on the reference phones before adding more.
- **Art suggesting false cover**. Mitigation: the art-collision check (D4).
- **Procedural characters may look plain**. Mitigation: the style frame (task 2.2) is approved by
  the owner before animation work; a CC0 rigged mouse can replace it later through the same
  manifest entry if one fits.
- **Build-time AO bake time** on a dense level. Mitigation: bake per zone, cache by zone hash.

## Migration Plan

The new renderer ships behind a client setting `art=new` (dev default on, production off) until
the owner approves the playtest. The fallback renderer (collision boxes) stays as the loading
fallback. No server or protocol change.

## Open Questions

- Who is the seeker? Proposed: a big ginger house cat in a nightcap with a butterfly net (fits the
  1 m seeker body); alternatives: a grandma's grandchild, a toy robot.
- Should mice wear the player color on a scarf and backpack (proposed) or as body fur tint?
