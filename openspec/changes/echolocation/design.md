# Design: echolocation

## D1 What is stored
`RoomState.echo` has when the cat may call again, the wave that is spreading, the mice the last one has reached, and what the cat
still sees. It is saved with every call, so a restart keeps the rest. What a wave finds
causes no write of its own: a restart in that second may show the cat the same mice again. A
round begins with an echo that is ready.

## D2 The wave
It runs from the cat's mouth, 0.6 m over its feet, to 12 m in 1.2 s, straight through everything, also up and down. The
server looks at every tick which mice the front has got to since the last one. A mouse counts as what it is at that moment, and
the picture of it stays where it was: it does not follow the mouse.

## D3 What the cat is sent
Everybody gets the wave: where it began and when. The cat alone gets `echoed`: mice with place and facing, and for each mouse in
disguise the middle of a spot. That middle is up to 0.8 m off over the floor and 0.3 m in height, evenly over that circle, so the
mouse is always inside the spot. There are no ids in it and nothing that says which object it is; finds of
the same moment come in the order of their places, not of the players. Every random number comes
from a random string of its own: one number, which might be guessed from the height of a floor, tells nothing about the others.

The server also says how a wave went, so no page has to work it out: a mouse gets `echoHit` when the front gets to it, with whether
it showed as a spot, and the cat an empty `echoed` when the wave is over and has reached nobody. Whoever comes back while a wave
spreads is told of it, the cat also of what it still sees.

By day the cat's page gets the places of all mice in the snapshots, disguises included, as before this change: it has to
draw them. So the echo adds nothing a changed page could not read there. In the dark the snapshots leave mice out, and there
the spot is all such a page gets.

## D4 Drawing the wave
The materials of the rooms already read the lamps from one small picture (lights-out D8). Two unused pixels of it hold the wave, and
the shader lights the surfaces: a bright front with rings and a cool wake behind it, less with distance. So the wave bends over
furniture and floors, goes through walls, works by day too, and costs no draw call. A real object and a mouse in disguise light
up alike. With reduced motion nothing runs: a soft glow around the cat comes and goes.

The figures are the ones of the popper, the spots flat pictures that face the camera; each kind is one draw call for its one second.
What is out of view shows at the edge of the screen on its side.

## D5 Sound
Made in code like all others: a call with a low purr under it. It is heard 40 m far and not muffled by walls, louder the closer. When the
front passes a mouse, it hears that. For the cat every find answers from its side.

## D6 Controls
R was free on the keyboard. The touch button stands left above the net; the cord's button, which stood there with an item in hand,
moves above the item. Tile and button show the seconds left.

## D7 Bots
A cat bot calls while it searches, after a wait of its own, and where enough places are around that it has not looked at;
a hard one at once when it has lost a mouse. When the wave is over it goes to the nearest thing it was shown. Inside a spot it thinks about each object once and may swing at it; it cannot tell the mouse from
the others. Beside a mouse shown in its own shape it suspects no object: that mouse is none. A mouse bot the wave went over mostly runs to another place once the wave is past, more likely on harder levels. In
disguise it stays, but for a rare one on hard.

## D8 Balance
`scripts/house/sim.ts --echo on|off` plays the same seeds with and without. The share of mice caught should rise by no more than
about 5 points for each size of the house, by day and in the evening.

With echo and finale together the average over the sizes should stay at about 65% on normal and 50% on easy. The bots are tuned for
that, not the numbers for people: a normal cat lets 15 to 35 s go by before it uses a ready echo, an easy one 30 to 60 s, a hard
one 4 to 14 s.

What makes the difference is how the cat uses the echo. A bot that remembers a second find, or swings at everything near the middle
of a spot, gains about 5 to 10 points more. A person who does that well will gain more than the Normal bot.
