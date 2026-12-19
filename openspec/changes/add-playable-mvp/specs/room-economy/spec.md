# Spec Delta

## Purpose

Turns points into an evening currency: players spend coins on one-round items, with limits and
catch-up rules that keep the game fun instead of letting the leader run away.

## ADDED Requirements

### Requirement: Score and wallet
Every player SHALL have an evening score and a coin wallet. Every point earned SHALL be added to
both. Purchases SHALL spend only coins and never lower the score. The wallet holds at most 15
coins; points beyond that go to the score only. Both exist only in the room, with no accounts.

#### Scenario: Earning
- **WHEN** a hider with 4 coins and score 10 earns 3 points
- **THEN** the hider has 7 coins and score 13

#### Scenario: Buying does not change rank
- **WHEN** the leader spends 5 coins
- **THEN** the leader's score and place on the leaderboard stay the same

#### Scenario: Wallet cap
- **WHEN** a player with 14 coins earns 3 points
- **THEN** the wallet becomes 15 and the score grows by 3

### Requirement: Shop timing
The shop SHALL be open to every player on the results screen, selling items for that player's
role in the next round. The seeker SHALL also be able to buy during their own hiding phase.
Items last one round; unused items are lost when the round ends.

#### Scenario: Buying for the next round
- **WHEN** the results screen shows and player B will seek next
- **THEN** B sees the seeker shop and the other players see the hider shop

#### Scenario: Seeker shops while blind
- **WHEN** the seeker opens the shop during the hiding phase
- **THEN** the purchase is accepted and the item is ready when seeking starts

#### Scenario: Unused item
- **WHEN** the round ends with an unused mousetrap
- **THEN** the mousetrap is gone and its coins are not refunded

### Requirement: Item catalog and limits
The first version SHALL sell to the seeker a mousetrap (4 coins, up to 2 per round) and a
popper (5 coins, 1 per round), and to hiders a spare disguise charge (3 coins, 1 per round). The
seeker SHALL spend at most 10 coins per round. The server SHALL enforce prices and limits.

#### Scenario: Over the limit
- **WHEN** the seeker tries to buy a third mousetrap in one round
- **THEN** the server rejects the purchase and no coins are spent

#### Scenario: Not enough coins
- **WHEN** a player with 2 coins tries to buy a spare charge
- **THEN** the server rejects the purchase

### Requirement: Leader pays more
The player with the highest evening score SHALL pay 50% more for every item, rounded up. If
several players share the top score, all of them pay the higher price.

#### Scenario: Leader buys a mousetrap
- **WHEN** the current leader buys a mousetrap
- **THEN** it costs 6 coins instead of 4

### Requirement: Catch-up coins
At the start of each round, every player on the side that lost the previous round SHALL get 2
extra coins (wallet only, not score). After a round with no winner, nobody gets them.

#### Scenario: Hiders lost
- **WHEN** the seeker caught everyone last round
- **THEN** each player who was a hider in that round gets 2 coins at the next round start

### Requirement: Mousetrap
The seeker SHALL place a bought mousetrap on the floor in front of them. It is visible to every
player. A hider in play stepping on it is held in place for 4 seconds (no movement, no
disguise, a disguise ends), and the seeker sees a marker above them. The trap then disappears.

#### Scenario: Hider steps on a trap
- **WHEN** a hider walks onto an armed mousetrap
- **THEN** the hider cannot move for 4 seconds and the seeker sees a marker above them
- **AND** the hider is not caught unless the seeker swings the net at them

#### Scenario: Ghost disarms a trap
- **WHEN** a ghost prank picks an armed mousetrap as its target
- **THEN** the trap snaps shut harmlessly and disappears

### Requirement: Popper
The seeker SHALL throw a bought popper up to 10 m ahead. Its flight is visible to every player. One
second after landing it pops and shows the seeker, for 1 second, the silhouettes of all hiders
in play within 5 m of it, through walls. Hiders see nothing special when it pops.

#### Scenario: Popper near two hiders
- **WHEN** a popper pops 3 m from one hider and 7 m from another
- **THEN** the seeker sees only the first hider's silhouette for 1 second

#### Scenario: Hider runs away in time
- **WHEN** a hider sees the popper land and moves more than 5 m away within the second before it pops
- **THEN** that hider is not revealed

### Requirement: Spare disguise charge
A hider who bought a spare charge SHALL start the next round with two disguise charges, and the
charge limit for that hider is two for that round.

#### Scenario: Two quick disguises
- **WHEN** a hider with a spare charge transforms, returns, and transforms again within 20 seconds
- **THEN** both transforms are accepted
