# Proposal: Rich house art

## Why

The owner's verdict on the first version: "it runs but looks terrible". The playable MVP renders
grey and brown boxes with flat Lambert colors, no shadows, no textures, capsule avatars and an
attic with no roof (see "Current state" in design). The game needs a warm, cozy, toy-like look,
cute mice with simple animations, and much denser, readable rooms, while still running at 30 fps
on a mid-range phone.

The map layout itself (zones, clutter list, hiding spots, routes, spawns) is redesigned by
`redesign-house-level`, which also owns the level data format. This change defines how art
dresses any level described in that format.

## What Changes

- **Art direction**: low-poly stylized "toy diorama" look, warm palette, soft sun and warm lamp
  pools, chunky bevelled shapes, flat palette colors with few small textures.
- **Assets**: CC0 packs only (KayKit Furniture Bits and Restaurant Bits, Kenney Furniture Kit, Food
  Kit and Nature Kit, Quaternius Furniture Low Poly and nature packs, Poly Haven and ambientCG
  textures) plus procedural geometry and models made in this repository. License evidence is kept
  per file, from the locked source archive and its license text to every shipped output file, and
  CI checks the whole chain.
- **Asset pipeline**: source packs are kept out of the bundle; a build script converts the used
  models into compressed glTF (meshopt, quantized, shared palette texture, WebP or KTX2 textures),
  generates LODs, and writes a manifest with hashed file names.
- **Level dressing**: the client builds the scene from the level data's dressing entries (art id,
  transform, color variant) and zones. Static dressing is merged per zone and material; repeated
  clutter is instanced. Validation tooling checks the art against the level data: bounds against
  collision, gaps along navigation moves, false openings, and sightlines from hiding spots, so the
  art never hides a mouse the server can see or shows cover that is not there.
- **Lighting and shadows**: hemisphere plus a warm sun with a static shadow map baked once per
  level load, ambient occlusion baked in world space per placed item (so it stays the same with
  merging and instancing), emissive lamps with light pools, real
  point lights only on high quality, blob shadows under characters, tone mapping and fog per zone.
- **Characters**: a cute low-poly mouse (big ears, tail, player color on a scarf and ears, not on
  the whole body) with idle, run, jump, carry, caught and ghost animations (crouch clips removed by `remove-crouch`); a
  seeker character with a butterfly net and a swing animation; a ghost mouse look. Characters are
  generated in the repository from code (procedural mesh plus a small bone rig), so there are no
  license questions.
- **Props**: art for the five disguise props that matches their collision sizes, with color
  variants; a disguise copies the exact variant of the real prop it imitates. Also cheese pieces,
  mouse holes, doors, lamps, the net, crumbs, traps and poppers.
- **Quality settings**: Auto, Low, Medium, High in the pause menu, remembered per device. Auto
  picks a level from the device and steps down if the frame time stays high.
- **Loading**: art loads in the lobby with a progress bar; if a round starts first, collision boxes
  render as a simple fallback until the art arrives.
- **Budgets** for the reference phones: frame (draw calls, triangles, lights), memory measured on
  the devices (GPU textures, geometry, tab total, leak check), and a CI gate on every byte of the
  first visit (bundles, decoders, manifest, level assets).
- **Kitchen pilot first**: task group 1 in this change, `redesign-house-level` and `add-solo-bots`;
  it dresses the pilot kitchen end to end with bots navigating it, measures it on phones, and
  gates the remaining work and a new estimate.

## Capabilities

### New Capabilities
- `house-art`: art direction, asset licensing and pipeline, level dressing, lighting, characters and
  animation, props, quality settings, loading, rendering budget.

### Modified Capabilities
- `player-controls`: the mobile performance requirement now applies to the dressed level with
  characters, on Medium quality, with a stated rendering budget.
- `hider-disguise`: a disguise uses exactly the same model, variant and material as the real prop
  it copies, apart from the flaw.

## Impact

- New `assets/` directory (sources excluded from the bundle, source lock, license texts, provenance, manifest), `scripts/build-assets.mjs`
  (gltf-transform, MIT), `public/assets/` output, a size check in CI.
- `src/client/game/scene.ts` is replaced by a dressing builder; `avatar.ts` by character rigs and an
  animation mixer; new `quality.ts` and a stats overlay.
- New runtime dependency: three.js add-ons only (GLTFLoader, meshopt decoder, KTX2 loader). New dev
  dependencies: `@gltf-transform/*`, `meshoptimizer`, `three-mesh-bvh` for the AO bake (all MIT).
- Depends on the level data format and content of `redesign-house-level` for dressing entries,
  zones, lamp and window anchors.
- Small protocol change: snapshots of a disguised hider carry the variant of the copied prop
  (optional field). The Worker and Durable Object do not load art.

## Out of Scope

- The map layout, the list of locations, hiding spots, routes and clutter placement
  (`redesign-house-level`).
- Sound and music.
- New gameplay mechanics, new disguise prop kinds, or changes to body sizes and collision.
- Character customization beyond the player color, cosmetics shop, emotes.
- Day/night cycle, weather, post-processing beyond tone mapping and FXAA.
- Menus and HUD redesign beyond what the art needs (quality setting, loading bar, readable HUD on
  bright scenes).
