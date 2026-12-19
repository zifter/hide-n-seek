# cheese-heist Specification

## Purpose

Gives hiders a second goal besides surviving: stealing cheese and carrying it to a mouse hole,
which draws them out of hiding into risky, visible play.

## Requirements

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
A hider in play who is not disguised and carries nothing SHALL pick up a free piece within 0.7 m
and in line of sight by holding the take control for 1 second and staying still the whole time.
A take is bound to one round, one connection and one state of that piece, and expires 1.5 s
after it starts.

#### Scenario: Successful pickup
- **WHEN** a hider stands next to a free piece in clear sight and holds the take control for 1 second without moving
- **THEN** the hider carries the piece

#### Scenario: Interrupted pickup
- **WHEN** a hider starts taking cheese and moves more than 0.2 m after 0.5 seconds
- **THEN** the take is cancelled and must start again

#### Scenario: Piece changed during the take
- **WHEN** another hider picks up the same piece, or it returns to its spot, before the first hider's take completes
- **THEN** the first take is cancelled because it was bound to the earlier state of the piece

#### Scenario: Two hiders grab the same piece
- **WHEN** two hiders complete a take on the same piece at the same moment
- **THEN** exactly one of them gets it, decided by the server

#### Scenario: Reconnect or restart during a take
- **WHEN** the hider reconnects, or the room server restarts, while a take is in progress
- **THEN** the take is cancelled and the piece stays where it was

#### Scenario: Disguised hider
- **WHEN** a disguised hider tries to take cheese
- **THEN** the server rejects it

### Requirement: Carrying is risky
A hider carrying cheese SHALL move at 75% speed, SHALL NOT jump or disguise, SHALL show the
cheese above their head to every player who can see them (including the seeker), and SHALL leave
a crumb trail behind them that lasts 8 seconds and is shown to every player who can see the carrier.

#### Scenario: Carrier seen by the seeker
- **WHEN** a hider carrying cheese crosses the seeker's view
- **THEN** the seeker sees the cheese above the hider and the crumbs behind them

#### Scenario: Carrier tries to disguise
- **WHEN** a hider carrying cheese presses transform
- **THEN** the server rejects it and no charge is used

### Requirement: Dropping and returning cheese
A carrier SHALL be able to drop the piece where they stand. A caught carrier drops it at the
catch spot, and a disconnected carrier drops it at their last accepted position at once. A piece
left untouched for 20 seconds after a drop SHALL return to its spot. A pickup cancels a pending return.

#### Scenario: Carrier is caught
- **WHEN** the seeker catches a hider carrying cheese
- **THEN** the cheese drops at that spot and the seeker's catch counts as a cheese recovery

#### Scenario: Drop just before the catch
- **WHEN** a carrier drops the cheese and is caught 0.6 seconds later
- **THEN** the seeker still gets the cheese-recovery point, because the drop was less than 1 second before the catch

#### Scenario: Dropped cheese left alone
- **WHEN** nobody picks up a dropped piece for 20 seconds
- **THEN** the piece returns to its spawn spot

#### Scenario: Picked up just before the return
- **WHEN** a hider picks up a dropped piece 19 seconds after the drop
- **THEN** the piece stays with the hider and the pending return is cancelled

#### Scenario: Carrier disconnects
- **WHEN** a carrier's connection drops
- **THEN** the cheese drops at their last accepted position at once, even though their grace period runs

#### Scenario: Room server restarts while a hider carries cheese
- **WHEN** the room server restarts and a carrier has no live connection after reconcile
- **THEN** the cheese drops at the carrier's saved position, and its 20 s return starts then

### Requirement: Delivering cheese
A carrier who reaches one of the map's mouse holes SHALL deliver the piece. A delivered piece is
gone for the rest of the round, and every player sees the delivery count. Each piece SHALL count
at most once per round, also across a server restart.

#### Scenario: Delivery
- **WHEN** a carrier enters a mouse hole's delivery zone
- **THEN** the piece counts as delivered and all players see "1 of 3"

#### Scenario: Restart right after a delivery
- **WHEN** the room server restarts after a delivery but before the next position checkpoint, which still shows the piece as carried
- **THEN** the piece stays delivered, it is not restored as carried, and its points are not counted again

### Requirement: Cheese rewards
For each delivered piece, the courier SHALL get 3 points (and no team point for that piece), and
every other hider in play 1 point. These points SHALL stay pending until the round ends and
are credited by the normal scoring rules. A forfeiting hider loses their pending points. The
courier also gets one disguise charge at once.

#### Scenario: Second piece delivered
- **WHEN** a hider delivers the second piece while two other hiders are in play and one is a ghost
- **THEN** the courier gets 3 pending points and one disguise charge, the two hiders in play get 1 pending point each, and the ghost gets nothing

#### Scenario: Seeker leaves after a delivery
- **WHEN** a hider delivers a piece and the seeker's grace period later expires
- **THEN** the round ends with no winner, and the hiders in play keep their cheese points

#### Scenario: Courier forfeits
- **WHEN** a courier delivers a piece and later their grace period expires
- **THEN** the courier's pending 3 points are dropped, while the other hiders keep their pending 1 point

### Requirement: Cheese victory
When all 3 pieces are delivered, the round SHALL end at once as a hider win ("cheese victory").
Every hider still in play SHALL get the same survival points as if they had survived the whole
seeking phase, once, so stalling is never better than delivering. The seeker gets no all-caught bonus.

#### Scenario: Third piece delivered early
- **WHEN** the third piece is delivered 60 seconds into seeking
- **THEN** the round ends at once as a cheese victory
- **AND** each hider in play gets the full 6 survival points plus the survival bonus, exactly once, whatever the seeking length

### Requirement: Cheese and restricted spectators
Restricted spectators SHALL see only pieces lying at their spots and the delivery count. They
SHALL NOT receive carriers, crumb trails, dropped pieces or drop positions, because these would
show where hiders are or were caught.

#### Scenario: Spectator during a drop
- **WHEN** a carrier is caught while a late joiner watches as a restricted spectator
- **THEN** the late joiner sees the piece disappear from its spot and the count, but not where it was dropped
