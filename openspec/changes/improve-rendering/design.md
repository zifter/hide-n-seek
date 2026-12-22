# Design: Better light and rendering for the flat

## D1. Fill from a room HDRI

`public/assets/env/room.env` is Lebombo (Poly Haven, CC0) as a 64 px prefiltered cube with spherical
harmonics. It replaces the hemispheric fill and gives metal and glaze something to reflect. It is turned
so that its bright side faces the walls the key light does not reach. It loads before the map is drawn,
because the static materials are frozen with the lights they were compiled with; if it fails or takes
over 5 seconds, a hemispheric fill of similar brightness takes its place.

## D2. Key light and sun

- The **key** light reaches every room, so no room is dark. Its shadow map is 1024 on every level with a
  wide PCF filter: the large texels make the edge soft.
- The **sun** is low and enters only through the windows. The kit paints its windows on solid walls, so
  the sun's shadow map draws the map's wall boxes with `windows` cut out of them, plus a roof, on a layer
  the camera does not draw. If the art moves a window, `windows` in the map definition moves with it.
- Both shadow frusta are fitted once to the map bounds. Fitting them to the casters each frame, as
  before, moved the shadow texels whenever somebody walked, and the edges crawled.

Contact-hardening shadows were tried and dropped: about 4.3 ms per frame at 1600 x 900 on an M5 Max
against about 1 ms with wide PCF, for a small difference in this scene.

## D3. Same brightness on every level

Light intensities, exposure, contrast and grading do not depend on the quality level. Levels change
only resolution, shadow edge quality, texture filtering and extra shading whose strength is capped, so a
hider is not harder to see on one level than on another.

## D4. Materials and colour

Materials made in code are physically based like the GLBs, with linear colours. Image processing runs in
the materials: Khronos neutral tone mapping (keeps the player colours recognisable, where ACES dulled
them), contrast 1.12 and a slight cool-shadow, warm-highlight grade.
