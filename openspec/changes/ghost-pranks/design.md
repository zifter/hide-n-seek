# Design: ghost pranks

## D1 What is stored
`RoomState.pranks` has the pranked objects, each with what happens to it and since when, the time of the room's last prank and
when each ghost may prank again. Nothing is scheduled: how long a wobble, a fall or a dimming lasts is in `PRANK`, so server
and clients work out from the start time where an object is now, and a late joiner sees it lying in the same place. A prank
is saved at once, like a change of shape, so a restart keeps both limits and what lies.

## D2 Targets
`src/shared/pranks.ts` lists the targets of a map: every object a mouse could copy, and one per room with its lamps. The
server and the ghost's own client ask the same function which are in reach, so the control is disabled exactly when the server
would refuse. The list is made from the map. Players are never in it, so there is no mouse in disguise to be skipped. The shop
adds armed traps to the candidates with a kind of its own.

## D3 Wobble or fall
Where an object can fall (`fallWay` in `src/shared/topple.ts`: it stays on what it stands on and hits nothing) it does so half
of the time. That depends on the furniture alone, never on who sits there. Collision stays as it is: a lying object blocks
nothing new, and a net or a body passes through as before.

A wobble is drawn by the function that also draws the wobble of a disguise (`leanAt`), also with reduced motion, so on screen
there is no difference. It begins 300 ms after the prank: a wobble of a mouse is known to every client beforehand, and one that
arrived late and was cut short would look different.

## D4 What the cat is sent
Everybody but the cat gets all states. The cat gets those it could see by the rules of the dark: in a dark room only once
it is within the lantern's reach. It is sent nothing at all about others, not even that there was a prank. What it has been told
stays true until the object is as before, so nothing is taken back, and the room keeps what that was, also over a restart.
While the cat is away it is told nothing: what it may know is decided when it comes back. The state never says which ghost did
it. Lamps are only pranked in lit rooms, and the `lights` message tells everybody which those are.

## D5 The ghost's own answer
`prank` goes to the ghost alone: when it may prank again, and why a request was refused. A refusal because of the room or
because nothing is near does not use its own time.

## D6 Bots
A real object's wobble reaches the cat bot in the same form as that of a disguise, for as long and with a number that says
nothing, so the bot can be fooled like a person. One that falls is plainly an object. Half of the time the cat bot goes to look
where it saw one fall, or in its own room when the lamps go down. A ghost bot picks an object near the cat, whether or not mice
are around, floats above it a little way off any hiding mouse, and pranks after a rest of its own. If it comes near a hiding
mouse on its way it leaves and waits elsewhere. All ghost bots together leave longer breaks than
the room's limit, so that people can prank too.

## D7 Balance
`scripts/house/sim.ts --pranks on` plays the same seeds with and without. The share of mice caught should stay within 5 points
for each size of the house, by day and in the evening.

## D8 Drawing
The objects are pieces of the map view with matrices that do not change. A pranked one is thawed while it moves and frozen
again. A lamp's level is in the picture of light levels per room (lights-out D8), so dimming adds no draw call. With reduced
motion lamps dim less, and objects go straight to where they end.

The game's mouse model has no ghost prank clip, and a ghost plays in first person and is not drawn on its own screen. So the
ghost sees its prank as a short nod of its view, which reduced motion leaves out.
