# room-economy Specification

## Purpose

Turns points into an evening currency: players spend coins on one-round items, with limits and
catch-up rules that keep the game fun instead of letting the leader run away. This capability ships
in the first playable version and is separable: the rest of the game works without it.

## Requirements

### Requirement: Score and wallet
Every player SHALL have an evening score and a coin wallet. Every point credited SHALL be added to
both. Purchases SHALL spend only coins and never lower the score. The wallet holds at most 15
coins; points beyond that go to the score only. Both exist only in the room, with no accounts.

#### Scenario: Earning
- **WHEN** a hider with 4 coins and score 10 is credited 3 points
- **THEN** the hider has 7 coins and score 13

#### Scenario: Buying does not change rank
- **WHEN** the leader spends 5 coins
- **THEN** the leader's score and place on the leaderboard stay the same

#### Scenario: Wallet cap
- **WHEN** a player with 14 coins is credited 3 points
- **THEN** the wallet becomes 15 and the score grows by 3

### Requirement: Participation coins come before the shop
When a round ends and the results screen opens, every player who took part in it as seeker or
hider (ghosts included, restricted spectators not) SHALL get 2 coins (wallet only), before the
shop opens. A cold-aborted round gives none.

#### Scenario: Round ends
- **WHEN** a round with a seeker and three hiders ends, whoever won
- **THEN** all four players get 2 coins when the results screen opens and can spend them right away

#### Scenario: Late joiner
- **WHEN** a player watched the round as a restricted spectator
- **THEN** they get no participation coins for it

### Requirement: Shop timing and reservations
On the results screen every player SHALL be able to reserve items for their expected next-round
role, paying at once. At round start the server SHALL confirm reservations that match the actual
role and refund the rest. The seeker can also buy during their hiding phase. Items last one round.

#### Scenario: Buying for the next round
- **WHEN** the results screen shows and player B is expected to seek next
- **THEN** B sees the seeker shop and the other players see the hider shop

#### Scenario: Role changes before the round
- **WHEN** B reserved a mousetrap, then disconnected, so C becomes the seeker and B sits the round out
- **THEN** B's mousetrap is refunded at round start

#### Scenario: Unused item
- **WHEN** the round ends with an unused mousetrap
- **THEN** the mousetrap is gone and its coins are not refunded

### Requirement: Items are used only while seeking
Seeker items SHALL be usable only during the seeking phase of the round they were bought for. Any
delayed effect SHALL take effect only if that round is still in its seeking phase at that moment.

#### Scenario: Popper pops after the round ended
- **WHEN** a popper lands 0.5 seconds before the seeking deadline and would pop after it
- **THEN** it does not pop and reveals nothing

#### Scenario: Item in the hiding phase
- **WHEN** the seeker tries to place a mousetrap during the hiding phase
- **THEN** the server rejects it

### Requirement: Item catalog and limits
The first version SHALL sell to the seeker a mousetrap (4 coins, up to 2 per round) and a popper
(5 coins, 1 per round), and to hiders a spare disguise charge (3 coins, 1 per round). The seeker
SHALL spend at most 10 coins per round. The server SHALL enforce prices and limits.

#### Scenario: Over the limit
- **WHEN** the seeker tries to buy a third mousetrap in one round
- **THEN** the server rejects the purchase and no coins are spent

#### Scenario: Not enough coins
- **WHEN** a player with 2 coins tries to buy a spare charge
- **THEN** the server rejects the purchase

### Requirement: Leader pays more
The leader SHALL pay 50% more for every item, rounded up. Leaders are fixed only when every
player has had the same number of seeker turns, as those with the top score then (ties all
count), and stay until the next such point. Before the first one, nobody pays more.

#### Scenario: Mid-rotation lead does not count
- **WHEN** a player leads only because they just had their seeker turn and others have not
- **THEN** they pay normal prices until everyone has had the same number of seeker turns

#### Scenario: Leader buys a mousetrap
- **WHEN** the leader fixed at the last completed rotation buys a mousetrap
- **THEN** it costs 6 coins instead of 4

#### Scenario: Two leaders
- **WHEN** two players share the top score at a completed rotation
- **THEN** both pay 6 coins for a mousetrap

### Requirement: Mousetrap
The seeker SHALL place a mousetrap on the floor in front of them, not within 2 m of a mouse hole.
Every player sees it. A hider in play whose path crosses it is held in place for 4 seconds (a
disguise ends) and the seeker sees a marker. The trap then disappears.

#### Scenario: Hider steps on a trap
- **WHEN** a hider walks onto an armed mousetrap
- **THEN** the hider cannot move for 4 seconds and the seeker sees a marker above them
- **AND** the hider is not caught unless the seeker swings the net at them

#### Scenario: Fast move across a trap
- **WHEN** two consecutive position updates of a hider lie on opposite sides of a trap
- **THEN** the trap still triggers, because the path between them is checked

#### Scenario: Trap at a mouse hole
- **WHEN** the seeker tries to place a trap 1 m from a mouse hole
- **THEN** the placement is rejected and the item is not used

#### Scenario: Ghost disarms a trap
- **WHEN** a ghost prank picks an armed mousetrap as its target
- **THEN** the trap snaps shut harmlessly and disappears

#### Scenario: Second trap for the same ghost
- **WHEN** a ghost that already disarmed a trap this round pranks near another armed trap
- **THEN** the second trap is not a possible target for that ghost, and the prank picks another object or nothing

### Requirement: Popper
The seeker SHALL throw a popper up to 10 m ahead. Its flight is visible to every player. One
second after landing it pops and shows the seeker, for 1 second, the silhouettes of all hiders in
play within 5 m of it, through walls. Hiders see nothing special when it pops.

#### Scenario: Popper near two hiders
- **WHEN** a popper pops 3 m from one hider and 7 m from another
- **THEN** the seeker sees only the first hider's silhouette for 1 second

#### Scenario: Hider runs away in time
- **WHEN** a hider sees the popper land and moves more than 5 m away within the second before it pops
- **THEN** that hider is not revealed

### Requirement: Spare disguise charge
A hider who bought a spare charge SHALL start the round with two charges and a cap of two for that
round. If the hider does not end up a hider, it is refunded.

#### Scenario: Two quick disguises
- **WHEN** a hider with a spare charge transforms, returns, and transforms again within 20 seconds
- **THEN** both transforms are accepted

### Requirement: Item controls
The seeker SHALL pick a bought item with 1-5 or the mouse wheel and use it with Q or the right
mouse button. On touch, an item button above the net button uses the current item when tapped
and switches items when swiped; a swipe SHALL never use an item.

#### Scenario: Seeker uses a mousetrap
- **WHEN** the seeker selects the mousetrap with 1 and presses Q during seeking
- **THEN** the mousetrap is placed on the floor in front of the seeker

#### Scenario: Swipe on a phone
- **WHEN** the seeker swipes across the item button
- **THEN** the next item is selected and nothing is used
