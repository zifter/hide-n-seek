# Design

## D1 A new cat is a seeker with `turnedAt`
A mouse that has turned gets the role `seeker`, so everything that asks "is this a cat" already works: movement, body, net, lantern,
cords, what it is sent. `turnedAt` says that it was a mouse and since when it is a cat. `RoomEngine.seeker()` is the first cat, and
`cats()` is all of them. The state of the mode, who turned by whom and who is last, is `RoomState.infection`; it is null in Hide and seek.

During the 3 s the cat is held as in a mousetrap (`heldUntil`), so the server refuses movement and swings by the rules there are.

## D2 Where one cat was assumed
| Place | One cat | Several |
|---|---|---|
| Who sees whom | a cat sees every mouse the dark does not hide | also every other cat, by its lantern |
| Darkness | one set of mice in the lantern, one list of hidden cheese | one for each cat |
| Echo | cat calls, cat is shown | the first cat alone; the others hear the wave as mice do |
| Items | cat uses them; popper shows mice to the cat | the first cat alone; traps and held mice all cats know |
| Shop | role by who is next | as before; no net gun for a round of Infection, a bought one is paid back |
| Cage, ghosts, pranks | caught mice go there | not in this mode; the cage does not stand in the house |
| Speed check | by the finale | the same times `newCatSpeed` for new cats |
| Hiding places | the cat that passed | each cat by itself, the nearest counts |
| Score | all catches of the round for the cat | counted for each cat |
| End | nobody free, third piece, time, cat gone | nobody free, time or end of the hunt, no cat left |
| A cat leaves | the round is over | it goes on while there is a cat |
| Reconnect, restart | role and pose | also the rest of the 3 s; a round of a mode that is switched off meanwhile ends without points |
| Bots: mind | made at the start of the round | a new one when the bot turns |
| Bots: what they know | crumbs seen by the cat, one cat to flee from, search on its own | crumbs by cat, flee from all cats, share the house |
| Client: body | the role changes to ghost or caged | from mouse to cat in the middle of the round |
| Client: the cat | first remote cat for the watcher's camera, the lantern's light, the gun in its paw, the swing sound | the nearest cat, or each |
| Client: HUD | mice left, "the cat" in texts | also cats, who is last, own texts |
| Client: sounds, music | steps by kind; the threat follows the cat | the nearest cat |

## D3 The end
`checkEnd` runs after every catch and when somebody leaves. With one mouse left it stores who that is and moves the deadline of the
round to at most 20 s from then. So the alarm, the timer on the page and a restart need nothing new. The finale begins with the hunt.

## D4 Hidden information
A new cat is sent what a cat may know from the moment it has turned: the cheese is sent again at once, mice in the dark are not in
its snapshots. What the player remembers from before is part of the game.

## D5 Hide and seek stays as it was
The new fields are absent there, not set to a default, so its messages are the same to the byte. A script plays seeded matches with
bots, three people who press keys at random, drop-outs, late joiners and restarts in all 18 houses, and compares a hash of
everything that was sent with the version before the change.

## D6 On the screen
- **Choosing.** The mode is a setting of the room, like the bots. The room takes one change of settings in two seconds; a mode chosen
  right after adding a bot is sent once more after that, else the click would be lost without a word.
- **Who is who.** Cats are all the same but for the scarf. Cats see each other's names; mice see the name of a new cat for its three
  seconds only, as a name over a hunting cat would warn them. It grows from the mouse and blinks meanwhile: it is no danger yet.
- **Close together.** A new cat stands where its catcher stands. A cat nearer than 0.8 m to one's own eyes fades, else one would look
  out from inside it.
- **Lanterns.** There is light for one lantern in the picture. It is the nearest cat's; it goes out before another one's lights up. One
  that is nearer by a little does not take it over, so it does not jump between two cats side by side.

## D7 Draw calls
A cat costs as many draws as a mouse, and one more for its lantern in the evening. All lanterns of other cats are now one draw, and a
scarf casts no shadow of its own, as the body's covers it: two draws less for each character, in Hide and seek too. With six
characters in view, five of them cats, 102 of 103 rooms stay at 150 or less. On two steps of the attic stairs in `big-attic` it is up
to 163 in the evening and 168 by day: seven rooms are seen there through open doors, and the house alone needs 143. That is so in
both modes and was more before this change (173 in the evening); it is a matter of the house, not of this mode.

## D8 Bots
- **Bot cats talk.** As friends in a call would, they tell each other where they are, where they go and which spots they have looked at;
  mouse bots share their spots in the same way. A cat picks spots at least 5 m from the others and their goals, and not one that another
  cat looked at in the last 20 s, as far as there are such. A place where a mouse was lost is the nearer cat's, and of two mice each cat
  takes one. One cat goes to a cord. In a small house with many cats nowhere may be free: then a cat takes a spot of its own that no other
  has just looked at, never the one it comes from. People's cats are only known while they are in view. In 108 rounds in all houses hunting cats were within 1.5 m of each other
  11 % of the time instead of 23 %.
- **A bot mouse** watches each cat by itself, as the distance to "the nearest" jumps when that is another one. It runs from the first that comes
  at it, by a way and to a spot clear of all it has seen in the last 5 s; it tells them apart by their scarves. Only the way from the cat it runs from is searched in the map, for
  the others the distance is enough: searches are limited in each tick. The last mouse does not go for cheese any more.
- **A bot that has turned** starts to search with an empty head: what was delivered before is no clue, and it does not use what it knew as a mouse. The same after a restart of the server.

## D9 Balance
Measured with rounds of bots alone, the person's place played by a bot too, in all 18 houses, half of them in the evening. The first figures are from
rounds with 30 s of hiding, the table is with the 15 s of today. Without
changes 19 % of the rounds on Normal were down to one mouse in the first third, with 10 players 31 %. Slower new cats alone (down to
65 % of the first cat's speed) left it at 11 % and at half of the time for the median with 10 players: bots win by finding mice, not by
running. So new cats run a little slower, and with each cat more every cat **bot** takes longer to notice, to swing and to look around
(`BOT_PACK.ease`). People play against people without that; there the speed is the only thing to turn.

| Rounds (Normal, 324) | one mouse left in the first third | one or two have won | three or more | one left after, share of the time (median) |
|---|---|---|---|---|
| 5 players | 5 % | 84 % | 16 % | 0.86 |
| 7 players | 3 % | 86 % | 14 % | 0.83 |
| 10 players | 2 % | 80 % | 19 % | 0.94 |

With 30 s, Hard (162 rounds): 5 % in the first third, 89 % one or two. Easy (162): 2 % and 77 %. Easy has its own, smaller figures, else with 10 players almost all would get away.
