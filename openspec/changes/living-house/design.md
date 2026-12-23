# Design

## D1. Movement in the vertex shader

Everything that moves is part of a model that is drawn anyway. When the model loads, a table (`scene/moves.ts`) says which of
its vertices move and how, by material, box and paint; each vertex gets four numbers, and a material plugin
(`scene/moving.ts`) moves it by them and the time. So nothing here costs a draw call, a download or work per frame on the
processor, and models need no change. Such a model has its own materials over the shared textures.

Rules for the table: no object a mouse can turn into, nothing that somebody can hide behind (the sheets on the line stay
still), nothing where a mouse walks, no path of a thing across a room. Shadows of still things (improve-rendering D13)
do not follow; the movements are a few centimetres. Periods are 3 s and longer.

Fire, flames behind the stove's side windows, light on the bathroom ceiling and the gleam on the bath are drawn in the
fragment shader. The light that the stove gives to the room does not change. The ceiling is as much darker as it is
brighter in other places.

All of it depends on the device's clock only. It never reacts to a player: that would give away a hider.
With reduced motion everything stands as it is in its model. On Low the light on the bathroom ceiling and on the bath is off;
the rest stays, because it costs no more than the still model.

## D2. A quiet background for each room

`game/background.ts` says which sounds belong to a room and how loud each is where the camera is: the listener's own room, and the
next ones through their openings, half as loud at the opening and gone 5 m from it. `ui/room-tone.ts` plays them: one
loop of soft noise made on the device, read by a few filters whose loudness wanders over 4 to 19 s. There is no knock and
no beat, only a rare soft drop in the cellar. Beds fade over about 2 s and are taken down when they have been silent for 5 s.

Loudness is measured by band: on average a bed is 10 dB below a mouse's step 2 m away (1 to 4 kHz) and a cat's 5 m away
(below 250 Hz), so it covers neither. It knows only where the listener is, follows volume and mute, ends with the
round, and stops while the page is out of sight.

## D3. One yard behind all glass

The panes draw what is outside themselves (`scene/yard.ts`): for each pixel of glass the line from the eye through the pane is
followed to a ring of trees 16 m away, a ring with the town at 50 m, the lawn or the sky. So near things pass before far
ones as one walks, each window shows its own side of the same yard, and it needs no mesh, no draw call and no new bake. The
light that a window gives to its room stays as it was. The rings are one picture of our own (`assets/blender/yard.py`, 85 KB, a
third of a round, three times around); sky, clouds, stars and moon are computed. Clouds go round in 720 s and stand still with reduced
motion. Without the picture the painted panes of the model show, as before.

Hours follow the light that is baked into the rooms: day, late afternoon in the attic, night in the bedroom. The stained
window over the stairs stays a picture. Nobody is ever seen outside, and the glass shows nothing of any player.
