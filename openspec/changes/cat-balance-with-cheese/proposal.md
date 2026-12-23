# Cat balance with cheese

## Why
The cheese changed who gets caught. A Hard bot cat caught 85% of the mice instead of the 75 to 80% it is meant to,
because mice leave their spots, and Easy and Normal were under their marks in small rooms.

## What changes
- `BOT_LEVEL` only. Hard: the cat searches and reacts a little slower, and mouse bots wait 13 s without the cat before
  they go for cheese (8 s before). Easy and Normal: the cat reacts a little sooner; Easy sees 0.5 m farther.
- Each level reacts and aims at least as well as the one below it.

## Impact
- Spec: bot-players (one new requirement). No change to rules, messages or movement.

## Numbers
All mice in a room, one person and the bot mice, 2 to 5 players. The person hides and disguises in half of the rounds
and also fetches cheese in the other half. 960 simulated rounds and 2400 mice a level, seeds not used for tuning.

| | 2 | 3 | 4 | 5 players | all | before (480 rounds) |
|---|---|---|---|---|---|---|
| Easy | 32% | 35% | 33% | 44% | 38% | 32% |
| Normal | 48% | 50% | 59% | 64% | 58% | 50% |
| Hard | 66% | 74% | 78% | 85% | 79% | 84% |
