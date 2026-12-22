# Proposal: Better light and rendering for the flat

## Why

The picture on nooks.zifter.dev looks flat: one hemispheric fill lights every surface the same, the
ceiling is brown, metal and the net are black because nothing reflects in them, the windows give no
light, and corners have no shade.

## What Changes

Shipped as three small pull requests, the most visible first:

1. **Light**: fill and reflections from a small prefiltered room HDRI (Poly Haven, CC0, 33 KB), a warm
   key light with soft shadows that do not crawl, low sun that enters only through the windows, neutral
   tone mapping with light grading, linear colours everywhere, anisotropic texture filtering.
2. **Ambient occlusion and quality levels**: shade in corners and under furniture, and Auto, Low,
   Medium and High with Auto as the default, which steps down when frames are slow.
3. **Baked light and air**: an optional second-UV lightmap per room asset, supplied by the artist
   later, and dust in the window light.

## Out of scope

- Models, textures and lightmap files: the asset artist owns them.
- Night or lamp moods, changes to rules, map collision, characters or the interface style.
- Measurements on real phones: they are the owner's playtest (rebuild-on-babylon 7.2). This change
  measures on a desktop and in an emulated phone, which is not a real phone.

## Impact

`src/client/scene`, `src/client/settings.ts`, the settings sheet, `windows` in the map definition
(drawing only), `public/assets/env/room.env`. No protocol, server or physics change. The cold download
grows by about 0.1 MB and stays under 8 MB.
