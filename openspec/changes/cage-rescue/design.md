# Design: the cage

## D1 The place
`src/shared/cage.ts` has one place for each house, on the floor where many ways meet: the living room, under the stairs, the landing or the
attic. `mapWithCage` gives a map with the cage in it: one more box, 1 × 1 × 1.4 m, and without the start places nearer than 2.5 m. The
server and the pages make it with the same switch, so both move bodies the same way. A test walks every link of every house with the
box in it, and checks that no single point closes the way to the cage.

The box has `bars`: bodies stop at it, lines of sight, nets and the camera inside do not. The camera of a mouse outside stops at it, or it
would look from inside the cage.

## D2 A role of its own
`caged` is neither `hider` nor `ghost`. So everything that asks for mice in play (the net, traps, echo, popper, cheese, cords, the end
of the round) leaves the caged out without a change, and what a caged mouse may see is written down in one place. A
restricted spectator is told that it is a `hider`, as with ghosts, and gets no message about the cage.

## D3 Opening
The page sends `open` and later `letGo`. The server keeps who opens since when and checks with every movement, catch, trap and
tick that they still may. The cage opens at the server's time. It is not stored: a restart ends an opening, and whoever holds
the button begins again. Who sits in the cage and since when is stored.

It counts from the message `open`, also when the room comes to it late. A page that goes out of sight lets go at once, because it draws
no frame that would notice it.

All players in the round are told when an opening begins and ends. The cat's messages have no name in them, also when the cage is open.
Only a mouse in play gets an answer to `open`. A page that comes back is told who cannot be caught yet.

## D4 What a page shows
The model stands in its place from the beginning of the round. Its brass fish turns as far as the cage is opened. The door creaks every
0.8 s, heard in the whole house and not muffled by walls, louder the closer. The cat also gets a line under the timer and a mark that
points to the cage; free mice get the mark while a friend is inside.

A catch is shown as before, with its replay; then the mouse sits on a cushion in the cage. The camera looks past the pole in the
middle. If the cage opens during the replay, the replay ends.

## D5 Bots
A mouse goes to the cage when it has not seen the cat for a while, knows of no cat near the cage and has the time. It goes sooner when it is
the last one or several wait, and later in rooms with many mice, where a rescue frees more. One bot at a time goes, with a rest
after it. It holds on if the door opens before the cat can be there, by what it last saw of the cat.

A cat hears the door with everybody. It goes to look with a chance that depends on its level, but does not leave a mouse it is
after. While somebody is in the cage it likes places near it a little more. It does not swing at a mouse that was just freed.

A longer opening (6 s) hardly changed the balance; how often the mice dare did. So the numbers for that are in `BOT_LEVEL` and
`BOT_ROOM.cage`, and the rule stays at 4 s.
