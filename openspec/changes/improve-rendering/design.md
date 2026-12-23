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
them), contrast 1.25, exposure 0.9 and a slight cool-shadow, warm-highlight grade.

## D5. Ambient occlusion from the map, not from the screen

At load the client computes a coarse 3D grid (0.125 m cells, about 190 000 values) of how open the air is
around each point, from the collision boxes. Every physically based material, moving characters
included, reads it once and dims its environment light, down to 0.35 at most, and its direct light about
two thirds as much. Screen-space AO was the alternative; it needs an extra geometry pass and a blur, so it would run
on High only and make hiding places darker there than on Low. The grid is one texture read, the same on
every level, and has no noise. It costs about 0.1 s once at load on an M5 Max and 0.4 s with the CPU
slowed four times, while the downloads run. It does not see details smaller than a cell; the artist's lightmaps will add those.

## D6. Quality levels

| | Low | Medium | High |
|---|---|---|---|
| Device pixel ratio, at most | 1.25 | 1.5 | 2 |
| Sun shadow map | 1024 | 1024 | 2048 |
| Shadow filter (key / sun) | medium / low | medium / low | wide / medium |
| Anisotropic filtering | 4x | 8x | 16x |

Auto is the default. It starts at High on a desktop and at Medium on a phone, and steps down after two
1.5 s windows in a row with a median frame over 20 ms: to Low, then to 80 % and 65 % of Low's
resolution, which aims to keep weak phones above 30 fps. It never steps up during a session. If the last
step is no faster than the start, the graphics were not the cause (for example a 30 Hz power-saving
mode) and Auto returns to its start. Antialiasing is the canvas's own multisampling on every level.

## D7. Lightmaps

An asset entry in the manifest may name a `lightmap`: an image on the second UV set (`TEXCOORD_1`), sRGB
encoded, holding half of a multiplier M. It is drawn as the material's ambient occlusion colour with
range 2 and no effect on direct light, so it scales only the environment light. The files hold no key or
sun light. The map's shade grid (D5) keeps its full effect on the direct light of these surfaces and half
of its effect on the environment light, because the bake is coarser than the grid in room corners. A
missing or broken lightmap leaves the asset as it is without one.

## D8. Dust

About 140 slow specks, 1 to 2.4 cm, float only inside the sunlight between the windows and the floor. They
are off on Low and for players who reduce motion.

## D9. First screen

At 5 Mbit/s the menu stood over black because Babylon asks for its shaders and its GLB loader in small
parts when they are first needed, behind 4 MB of models. That code is now one part, asked for before the
models; the floor and walls have a higher priority than furniture and props. Until every asset is in and
compiled, a still picture of the same view (at most 60 KB) covers the canvas, then fades. The look
around the room starts from the picture's view, so nothing jumps. A round that begins earlier removes the
picture at once. The picture must be made again when the living room changes (scripts/bake-poster.md).

## D10. The menu does not wait for the room

After a deploy the first visitor reads every file from Cloudflare's store, not its edge cache: 0.27 to
1.5 s for the first byte of each file, measured on prod. The menu waited for 44 script files, then the
scene's small files one after another, then `/api/features`. Now it waits for the page, two script files
and the style sheet.

- The interface (`shell`) has no Babylon.js in it. `game/game.ts` is one dynamic import with the engine,
  the shaders, the scene and the session; the menus start it and go on.
- Babylon's own `import()` of the code that every visit needs is answered from that file by a build step
  (`scripts/scene-code-inline.ts`, list in `scene/scene-code.ts`), so nothing loads in a chain.
- The manifest and the room HDRI download beside the game file, not after it.
- A practice round is created only when the room is complete, because its clock starts with the room; the
  button shows the progress. A room with friends needs only the game file: people meet in the lobby
  while the models arrive.
- The practice button is there before the server has answered about bots, and goes if it says no.
- The models stay separate files. Their number does not hold up the menu, and packing them would make a
  change to one model a new download of all of them.

## D11. Shared materials

The manifest may list `materials` beside `assets`: a key with a `base` picture and, optionally, `normal` and
`orm`. A GLB asks for one with a material called `nooks/<key>` that has only factors. The keys are read from
the file before its import, because an imported model is drawn at once; the textures load once, with the
first model that needs them, and then every model uses the same material, also after another model goes. Paint
colours and baked occlusion come from vertex colours, so one material serves many colours. A model with a
lightmap gets its own material over the same textures. When the key is unknown or one of its files does not
come, the model keeps the flat material from its GLB.

## D12. Only the rooms that are seen

In the house most furniture is behind walls, but the camera still drew all of it. The openings between rooms
(doorways, mouse holes, stair wells) are found from the map's own walls and floors, on a 10 cm grid over each
side that two rooms share, so the level needs no extra data. Every frame the view goes from the camera's room
through the openings on the screen, each time through what is left of the one before; a piece is drawn when
one of its `rooms` is reached. An opening counts as a little larger than it is, furniture never closes one, and
an eye outside every room sees all of them: a mistake draws too much, not too little. The flat's pieces do not
name rooms and are always drawn.

## D13. The shadows of still things in one mesh

Each piece was drawn once more for each of the two shadow maps, which was more than the picture itself. When a
room has loaded, the shapes of its casters are copied into one mesh that only the shadow maps draw. It is drawn
while a room its shadows can reach is seen. Characters move and still cast by themselves.

## D14. One copy of each model

Every placement imported its own copy of its GLB. Now a model is imported once for all its pieces and each piece is
an instance, so ten jars on the screen are one draw for each of their materials. The model goes when no piece of the
current or the next map uses it. Its shaders are compiled for instances before the first piece is shown.

## D15. A light for each area of the house

The key light has no shadow from walls and floors, so that nobody in the flat hides in the dark; in the house it also
lit the cellar. More lamps would cost every material on every phone. Instead a second small grid (25 cm cells,
beside the shade grid and worked out by the same worker) holds two colours for each point: a factor of the soft light and a
factor of the direct light. They come from one table with the plan's light of each room. Two rooms run together
within 1.5 m of the opening between them, never through a wall. Rooms without windows keep little of the direct light. The
stove adds a glow to the points that it can see. Furniture and players read the same grid, and no room's soft light goes
below 0.6 of the flat's. Maps whose pieces name no rooms, like the flat, are unchanged.

Floors and ceilings now stop the sun, like walls. The key light still passes them, so things on a storey above the
eye cast no key shadow: otherwise a player upstairs would be seen as a shadow on the floor below. Someone who looks down
a stair well may still see shadows of the eye's own storey on the floor below.

## D16. Exact openings, and pieces seen through them

With the real models 31 of 103 rooms (all variants) needed more than 150 draw calls on Low, up to 221, mostly for rooms
of which no pixel was on the screen. D12 took an opening as a rectangle on the screen around a box 10 cm larger than it.
Now its edges are those of the walls and floors, plus 2 cm; it is a flat window that a straight look crosses one way; and it is clipped
by the view cone, whose planes run through the eye. The next room is seen in the cone that is left, and each piece in it is
drawn only when its box touches that cone. The sun's shadow map draws only what stands where the sun comes in:
the rest was drawn into it for nothing. The flat gains from that too.

## D17. Models are packed

Cloudflare compresses text on its way but not GLB files, and most of ours is plain geometry. The build puts a gzipped
copy beside each model; the browser unpacks it with `DecompressionStream`. This loses nothing and makes the models a third of
their size. Without that function, or without the packed file, the plain model is loaded as before. A development
server has only the plain files.
