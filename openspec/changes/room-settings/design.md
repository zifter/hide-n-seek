# Design

## D1. One pause, one deadline
`RoomEngine.setPause` is the only place that sets the deadline of the results. It is called when a round ends, when somebody comes
or goes, when a setting changes, and when somebody opens or closes something to read. It works out:
- no round possible: no deadline, and nobody is ready any more;
- otherwise the chosen length (`pauseMs`) from the end of the round, or from the moment a round became possible. The later of this
  and what it was before wins, so it never gets shorter;
- one person alone who is reading: at least `ECONOMY.openShopMs` from the same moment.

The message `shop` keeps its name and now means "I am reading something": the shop, the hiding places or the settings.

"Next" is kept with the player. A short drop does not lose it, but while they are away they are not counted at all. Going away can
therefore start the round, if everybody else is ready.

## D2. Only what is different is stored and sent
`src/shared/room-rules.ts` has the rules, their defaults and the check of what comes in. A room stores and sends only the values that
are not the default, and nothing if there are none. So a room with the defaults sends the messages it sent before.

The switches of the server (`CAGE_ON`, `ECHO_ON`, ...) stay above the rules: a rule can switch something off, not on.

## D3. Limits against spam
A change of the number of bots stays limited to one in 2 s and ten in a minute, because it changes who is in the room. The other
settings take ten changes in 10 s, so that a host can press through them. The client no longer has to ask for a mode twice.

## D4. Where it is on screen
The lobby shows the mode and the bots, and the rules of the round behind one line that names what is not as usual. On the results
everything is in a tab "Settings", so the scores have their place and reading it works as for the shop. Solo has the same rows in
its sheet. On a phone the tab is only its sign, so that four tabs fit in one line.

## D5. Length of short and long seeking
0.75 and 1.5 times the usual time, in whole 5 s. Bots on Normal, 96 rounds for each line, the share of mice caught:

| Rule | Small | Middle | Large | Mean |
|---|---|---|---|---|
| usual | 69 | 63 | 63 | 65 |
| short seeking | 56 | 54 | 56 | 56 |
| long seeking | 76 | 73 | 65 | 71 |
| always evening | 67 | 68 | 64 | 66 |
| always day | 77 | 64 | 65 | 69 |
| no cage | 69 | 70 | 66 | 68 |
| no echo | 65 | 61 | 54 | 60 |
| no shop | 68 | 61 | 68 | 65 |

One line is good to about 5 points. No setting is out of the range between Easy (47) and Hard (73), so none was dropped.

## D6. Check that nothing else changed
Seeded matches with bots and people who press keys at random, drop out, come back and join late, with restarts in the middle, on the
server before and after. A hash of every message and position is compared per round. The deadline of the pause and who is ready are
left out.
