# Design: finale

## D1 When it is on
Nothing is stored. The server works out the beginning from the deadline and the length of seeking, so a restart changes nothing. It
goes to everybody with the room as `finaleAt`; without the finale the field is absent. The client goes by that field alone, so page
and server cannot disagree about the switch.

## D2 The faster cat
Both sides ask the same function for the speed. A page that is a little ahead of the server's clock stays within the slack the
server gives every movement. Of the time a move may use, only the part in the finale counts at the new speed.

## D3 Coins
A mouse collects the extra coins beside its points and gets them with them at the end of the round, under the same conditions. A
wallet holds 15, as always; the results say how many coins went in. The extra coins are never points.

## D4 Notice
The timer turns golden, and red for the last ten seconds as before. The line under it says what is different; for the cat the
warning about the last piece of cheese goes first. Who comes back in the middle sees the timer and the line, not the notice. In a
room without coins there is no word of them. Whether a delivered piece counted double comes with its news from the server: the page
may hear of it on the other side of the beginning. A catch at the same moment stays on the screen, the second below the first.

## D5 Music
Made in code like all sounds, notes only: noise could be taken for a step. It begins at 118 beats a minute and ends at 172, with a
second voice in the last third. It is quieter than a step of the cat close by, follows the sound setting and stops with the round, by its own time if the
connection is gone.

## D6 Bots
A cat bot uses the extra speed: on easy half of it. A mouse bot waits less before it goes for cheese (not on easy) and runs from the
cat a little earlier.

## D7 Balance
`scripts/house/sim.ts --finale on|off` plays the same seeds with and without. The share of mice caught should rise by no more than
about 5 points for each size of the house, by day and in the evening.
