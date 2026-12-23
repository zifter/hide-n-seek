# The bot cat fits its level to the room and the map

## Why
`BOT_LEVEL` is tuned for 2 to 5 players on the flat. With more players there the cat catches too many (Hard 89% with 6 to
8 players), and in the house it catches too few: with 4 players on the small variants 26 to 43% on Normal and 37 to 63%
on Hard for eight of the ten, on the medium ones 16 to 29% and 21 to 40%, and there cheese ends 42 to 80% of the rounds.

## What changes
- The level of a round is worked out from its difficulty, the mice per hiding spot and the way a cat walks to look at
  every hiding spot of the map (`worker/bots/level.ts`; the numbers are in `BOT_ROOM` next to `BOT_LEVEL`).
- Many mice in few places: the cat's reaction and swing are up to 30% slower.
- A long way round: the cat reacts, aims, walks and notices disguises better, and mouse bots wait longer without the cat
  before they fetch cheese. It still runs slower than a mouse and sees no farther.
- On the flat with two or three players nothing changes.

## Impact
- Spec: bot-players (three new requirements). Bot tuning only: no change to rules, messages, movement or the maps.

## Numbers
Share of all mice caught, one person and the bots, in simulated rounds on seeds not used for tuning. The person hides and
disguises in half of the rounds and also fetches cheese in the other half. 40 rounds per map, level and number of
players, so one cell of a single room size is good to about 8 points. Marks: about 40, 55 to 60 and 75 to 80%.

| small, 2 to 5 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| garden-flat | 42% | 68% | 74% | 0% |
| pantry-flat | 53% | 59% | 71% | 1% |
| garden-stairs | 45% | 68% | 78% | 2% |
| pantry-stairs | 42% | 55% | 68% | 1% |
| cellar | 35% | 60% | 67% | 1% |
| balcony | 37% | 46% | 57% | 9% |
| chimney | 28% | 63% | 73% | 7% |
| bedrooms | 46% | 48% | 58% | 2% |
| gallery | 47% | 54% | 72% | 3% |
| attic | 43% | 59% | 74% | 1% |
| **all** | **42%** | **58%** | **69%** | |

| medium, 6 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| ground | 42% | 48% | 74% | 7% |
| kitchen-cellar | 37% | 58% | 73% | 13% |
| garden-upper | 36% | 60% | 70% | 13% |
| attic-nursery | 48% | 60% | 68% | 9% |
| long-chute | 24% | 43% | 54% | 25% |
| **all** | **37%** | **54%** | **68%** | |

| medium, 8 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| ground | 46% | 56% | 69% | 9% |
| kitchen-cellar | 41% | 60% | 68% | 9% |
| garden-upper | 34% | 54% | 68% | 18% |
| attic-nursery | 42% | 51% | 65% | 11% |
| long-chute | 28% | 44% | 54% | 28% |
| **all** | **38%** | **53%** | **65%** | |

| large, 10 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| big-cellar | 31% | 47% | 66% | 23% |
| big-upper | 33% | 48% | 63% | 33% |
| big-attic | 24% | 41% | 49% | 32% |
| **all** | **29%** | **45%** | **59%** | |

| flat, 2 to 5 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| flat | 38% | 56% | 78% | 0% |
| **all** | **38%** | **56%** | **78%** | |

| flat, 6 and 8 players | Easy | Normal | Hard | rounds won by cheese |
|---|---|---|---|---|
| flat | 36% | 61% | 72% | 3% |
| **all** | **36%** | **61%** | **72%** | |

## Known limits
- `balcony`, `bedrooms` on Hard and `long-chute` stay more than 10 points under the marks, and so do the large variants.
- On the longest maps the cat reacts in about 0.15 s on Normal and Hard, faster than a person.
- Nobody has played these levels by hand yet.
