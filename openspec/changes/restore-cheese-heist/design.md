# Design: restore-cheese-heist

## Decisions

1. **One module of rules** (`src/shared/cheese.ts`) says which piece is in reach, whether a mouse still stands
   still, and which hole it is at. The server, the client and the bots all read it.
2. **The server keeps the take.** `take` starts it, `letGo` ends it, and the server finishes it one second later
   if the mouse, its connection and the piece's version are the same. The client only draws the progress. It
   moves as a carrier from the end of that second, so the answer does not pull it back.
3. **Pieces live in the room state** and are saved with every change, not with the position checkpoint. A
   delivered piece therefore stays delivered after a restart.
4. **Order inside one moment**: grace expiries, the deadline, disguises that ran out, returns, takes, swings.
5. **Crumbs are not sent.** Each client draws them behind the carriers it sees, by a shared step and lifetime.
   Whoever gets no carriers gets no crumbs. The bot cat's crumbs follow the same rule.
6. **Marks only for mice.** They show through walls, because the pieces are at random spots and the search is
   short. The cat gets none; its counter turns to a warning at two of three.
7. **Bots.** One mouse bot at a time runs for cheese; when it sees the cat look its way it lets go and flees. How
   long it stays put after seeing the cat depends on the difficulty (`BOT_LEVEL.cheeseCalmMs`), and so does the
   rest between two runs: bots help with the heist, they do not finish it for the players. The bot cat gets crumbs and spots only when they are on its screen, and never the position of a piece.

## Balance

60 simulated solo rounds per level, an idle person and six mouse bots against the bot cat. Share of the mouse
bots caught without and with cheese: easy 43% and 46%, normal 55% and 74%, hard 90% and 96%. Rounds won by
cheese: 0, 5 and 3 of 60; rounds with at least one piece delivered: 29, 46 and 43. Rounds the cat won: easy 0 and
0, normal 2 and 5, hard 30 and 48.

Six mouse bots against a person who stands in a corner as the cat take all three pieces in 129 s on
easy, 89 s on normal and 60 s on hard. Without the rest between runs a new player lost before seeing why.

## Risks

- A piece's change is saved at once, one storage write each. The test of bot costs counts them.
- Two pages of the same player: a take belongs to one connection, so the older page cannot finish it.
