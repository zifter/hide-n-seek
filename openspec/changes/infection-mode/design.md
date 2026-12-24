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
