# Spec Delta

## Purpose

Turns points into an evening currency: players spend coins on one-round items, with limits and
catch-up rules that keep the game fun instead of letting the leader run away. This capability is
separable: the rest of the game works without it.

## ADDED Requirements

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

### Requirement: Catch-up coins come before the shop
When a round ends with a winner, every player on the losing side SHALL get 2 coins (wallet only)
as the results screen opens, before the shop opens. After a round with no winner, nobody gets them.

#### Scenario: Hiders lost
- **WHEN** the seeker caught everyone
- **THEN** each player who was a hider gets 2 coins when the results screen opens and can spend them right away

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
Every player whose evening score equals the highest score SHALL pay 50% more for every item,
rounded up. Ties at the top all pay the higher price.

#### Scenario: Leader buys a mousetrap
- **WHEN** the current leader buys a mousetrap
- **THEN** it costs 6 coins instead of 4

#### Scenario: Two leaders
- **WHEN** two players share the top score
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
