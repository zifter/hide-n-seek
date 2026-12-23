# Design: lights out

## D1 The server keeps the lamps
`RoomState.lamps` holds which rooms are dark until when, which cords rest, and the fuse box. Clients get all of it in a
`lights` message with every change and when they join. A light that comes back by itself is an event of `advance()`, like a
piece of cheese that goes back, so it is in time order with catches.

## D2 Which room somebody is in
`roomAt(map, pos)` is the one answer for server, client and bots: the open room whose floor is nearest. In a doorway it
changes in the middle of the wall. On stairs it is the nearer storey.

## D3 What the cat is sent
In a dark room a mouse is in the cat's snapshots only within the lantern's reach, in a straight line. A mouse that is
in them stays until 0.4 m beyond it, so nobody flickers at the edge. The room of the mouse counts, not that of the cat: from
a lit hall the cat does not see into a dark kitchen either. Mice, ghosts and the restricted spectator are sent what they are
sent by day. Things that give a mouse away go by the same rule: the place where a piece of cheese was dropped, the name in the news of a delivery, steps, crumbs
and the hops of an object. The net reaches 2.4 m at most, so a swing never catches a mouse the cat was not sent.

A disguised mouse is withheld like any other. So that it does not appear out of nothing where a real mug would have been
seen from afar, the picture shows the cat real objects in a dark room only within the same distance, with the same fade.

## D3a The fuse box
It is a time of its own beside the cords: `fuse` is `ready`, `out` or `used`. While it is out, `dark` lists every open room,
so that whoever draws or asks for a dark room needs no second rule. A cord's own time runs on meanwhile: when it ends in
the dark, nobody is told of a click, and a room whose cord lasts longer stays dark after the others. No cord does anything
until the light is back, for the cat neither: it has its lantern, and 15 s.

## D4 The click
Everybody gets the event with the id of the cord, and the client plays it at the cord, quieter with distance. It carries
through the whole house: whoever is told which room is dark may as well hear it. A line in the feed names the room.

## D5 Bots
The cat bot's percept has only mice it would be sent, and the dark limits its own view to the same distance for objects,
cheese and crumbs. It hears the click like a person. If it is not chasing anybody and the way is short enough, it goes there,
switches the light on and searches that room. A mouse bot near a cord uses it now and then: when the cat comes into its room,
before it goes for cheese, or on the run past one. The fuse box is one more cord to a mouse bot. The cat bot goes to look at the
box when it hears it, and waits for the light instead of going to cords.

## D6 Balance
Darkness helps the mice, and larger houses are hard for the cat already. `scripts/house/sim.ts --light evening` plays the
same seeds with and without the mechanic. The share of mice caught should stay within 5 points of a round by day for each
size. Duration, rest and the reach of the lantern are what may be tuned for that.

## D7 Who draws
`EveningView` (`src/client/scene/evening.ts`) draws all that is new, from what the session tells it. Cords and box are in
`map.cords` and `map.fuseBox`, not among the placements, so a round by day has no cord that does nothing.

## D8 How a dark room is drawn
The light grid of a map (improve-rendering) has an evening version: the lamps' light per room, dusk by the windows, the number
of each cell's room, and how much of a neighbour's lamp gets in. Which lamps are on is a picture of 16 x 3 values that every
material reads, so a switch changes no material and adds no draw call. Only the light that spills into next rooms is written
into the grid anew, in eight steps while a lamp fades. The sun is off, and its shadows are drawn once. Pictures are never what
keeps a mouse hidden: that is D3.
