## MODIFIED Requirements

### Requirement: Leader pays more
The leader SHALL pay 50% more for every item, rounded up. Leaders are fixed only when every
player who takes turns as the seeker has had the same number of seeker turns, as those with the
top score in the room then (ties all count), and stay until the next such point. Before the first
one, and in a room with a fixed seeker, nobody pays more.

#### Scenario: Mid-rotation lead does not count
- **WHEN** a player leads only because they just had their seeker turn and others have not
- **THEN** they pay normal prices until everyone has had the same number of seeker turns

#### Scenario: Leader buys a mousetrap
- **WHEN** the leader fixed at the last completed rotation buys a mousetrap
- **THEN** it costs 6 coins instead of 4

#### Scenario: Two leaders
- **WHEN** two players share the top score at a completed rotation
- **THEN** both pay 6 coins for a mousetrap

#### Scenario: Bots that never seek
- **WHEN** two friends play with three bots that do not seek, and each friend has been the seeker once
- **THEN** the rotation is complete and the leader is fixed

#### Scenario: Always the same seeker
- **WHEN** the host is the seeker in every round
- **THEN** nobody pays more

### Requirement: Mousetrap
The seeker SHALL place a mousetrap on the floor in front of them, not within 2 m of a mouse hole on
the same storey. Every player sees it, the seeker only where the dark does not hide it. A hider in
play whose path crosses it is held in place for 4 seconds (a disguise ends, and none can begin) and
the seeker sees a marker, unless the dark hides that hider. The trap then disappears.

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
play within 5 m of it, through walls, except those the dark hides from the seeker. Every player
sees it pop, and no hider is told who was shown.

#### Scenario: Popper near two hiders
- **WHEN** a popper pops 3 m from one hider and 7 m from another
- **THEN** the seeker sees only the first hider's silhouette for 1 second

#### Scenario: Hider runs away in time
- **WHEN** a hider sees the popper land and moves more than 5 m away within the second before it pops
- **THEN** that hider is not revealed

## ADDED Requirements

### Requirement: The pause alone with bots waits for the shop
Alone with bots, the next round SHALL start by itself after the usual pause. While the player has
the shop open it SHALL wait, at most until 30 seconds after the round ended. When the shop is closed
after the usual pause is over, the next round SHALL start at once. With two or more humans the shop
SHALL NOT change the pause.

#### Scenario: Shop open
- **WHEN** the only human opens the shop 3 seconds after the round and closes it 12 seconds after the round
- **THEN** the next round starts 12 seconds after the round

#### Scenario: Shop forgotten
- **WHEN** the only human leaves the shop open
- **THEN** the next round starts 30 seconds after the round

#### Scenario: Shop not opened
- **WHEN** the only human does not open the shop
- **THEN** the next round starts after the usual pause

### Requirement: Items in the dark
In an evening round the seeker SHALL NOT be sent anything about a trap, a held hider or a hider near
a popper that the dark hides from the seeker. A trap that goes off there SHALL give no sign to the
seeker until the seeker can see its place. Other players SHALL be sent the same as in a lit room.

#### Scenario: Trap goes off in a dark room
- **WHEN** a hider steps on a trap in a dark room 8 m from the seeker
- **THEN** the seeker's client receives nothing about it, and the hider is held for 4 seconds

#### Scenario: Popper in a dark room
- **WHEN** a popper pops 2 m from a hider in a dark room beyond the seeker's lantern
- **THEN** the reveal sent to the seeker does not contain that hider

### Requirement: Places for a trap
A trap SHALL lie on a floor or a step the seeker could stand on, in reach in front of the seeker.
Without such a place the item SHALL stay with the seeker. Its reach and the 2 m around a mouse hole
SHALL count on one storey only.

#### Scenario: Facing a wall
- **WHEN** the seeker uses a mousetrap right in front of a wall
- **THEN** the trap is not placed and the seeker still has it

#### Scenario: Mouse hole on the storey below
- **WHEN** the seeker places a trap straight above a mouse hole of the storey below
- **THEN** the trap is placed

### Requirement: Wallets are private
Only a player's own client SHALL be sent that player's coins, reservations and items.

#### Scenario: Another player's coins
- **WHEN** a mouse earns coins
- **THEN** no other client receives a message with the amount
