# Spec Delta

## Purpose

Gives hiders a second goal besides surviving: stealing cheese and carrying it to a mouse hole,
which draws them out of hiding into risky, visible play.

## ADDED Requirements

### Requirement: Cheese placement
At the start of each seeking phase, the server SHALL place 3 cheese pieces at 3 different spots
chosen at random from the map's cheese spots. There SHALL be no cheese during the hiding phase,
and no new pieces appear during the round.

#### Scenario: Seeking starts
- **WHEN** the hiding phase ends
- **THEN** 3 cheese pieces appear at 3 different cheese spots, the same for every player

#### Scenario: Hiding phase
- **WHEN** a hider looks at a cheese spot during the hiding phase
- **THEN** there is no cheese there

### Requirement: Picking up cheese
A hider in play who is not disguised and carries nothing SHALL pick up a cheese piece within
0.7 m by holding the take control for 1 second without moving. The server SHALL decide who gets
a piece when several hiders try at once.

#### Scenario: Successful pickup
- **WHEN** a hider stands next to a cheese piece and holds the take control for 1 second
- **THEN** the hider carries the piece

#### Scenario: Interrupted pickup
- **WHEN** a hider starts taking cheese and moves after 0.5 seconds
- **THEN** the pickup is cancelled and the piece stays

#### Scenario: Two hiders grab the same piece
- **WHEN** two hiders finish holding on the same piece within the same moment
- **THEN** exactly one of them gets it, decided by the server

#### Scenario: Disguised hider
- **WHEN** a disguised hider tries to take cheese
- **THEN** the server rejects it

### Requirement: Carrying is risky
A hider carrying cheese SHALL move at 75% speed, SHALL NOT jump or disguise, SHALL show the
cheese above their head to every player who can see them (including the seeker), and SHALL leave
a crumb trail that every player who can see the map sees for 8 seconds.

#### Scenario: Carrier seen by the seeker
- **WHEN** a hider carrying cheese crosses the seeker's view
- **THEN** the seeker sees the cheese above the hider and the crumbs behind them

#### Scenario: Carrier tries to disguise
- **WHEN** a hider carrying cheese presses transform
- **THEN** the server rejects it and no charge is used

### Requirement: Dropping and returning cheese
A carrier SHALL be able to drop the piece where they stand. A caught carrier drops it at the
catch spot. A piece that lies dropped and untouched for 20 seconds SHALL return to its spawn
spot. Any hider in play can pick up a dropped piece.

#### Scenario: Carrier is caught
- **WHEN** the seeker catches a hider carrying cheese
- **THEN** the cheese drops at that spot and the seeker earns the cheese-recovery point

#### Scenario: Dropped cheese left alone
- **WHEN** nobody picks up a dropped piece for 20 seconds
- **THEN** the piece returns to its spawn spot

#### Scenario: Carrier disconnects
- **WHEN** a carrier's connection drops
- **THEN** the cheese drops at their last accepted position at once, even though their grace period runs

### Requirement: Delivering cheese
A carrier who reaches one of the map's mouse holes SHALL deliver the piece. A delivered piece is
gone for the rest of the round, and every player sees the delivery count.

#### Scenario: Delivery
- **WHEN** a carrier enters a mouse hole's delivery zone
- **THEN** the piece counts as delivered, all players see "1 of 3", and the rewards are applied

### Requirement: Cheese rewards
For each delivered piece, the deliverer SHALL earn 3 points and get their disguise charge
refilled at once, and every other hider in play SHALL earn 1 point.

#### Scenario: Second piece delivered
- **WHEN** a hider delivers the second piece while two other hiders are in play and one is a ghost
- **THEN** the deliverer gets 3 points and a full disguise charge, the two hiders in play get 1 point each, and the ghost gets nothing

### Requirement: Cheese victory
When all 3 pieces are delivered, the round SHALL end at once as a hider win ("cheese victory").
Every hider still in play earns the survival bonus, and the seeker does not earn the all-caught
bonus.

#### Scenario: Third piece delivered
- **WHEN** the third piece is delivered with 40 seconds of seeking left
- **THEN** the round ends at once as a cheese victory for the hiders and the results screen shows it
