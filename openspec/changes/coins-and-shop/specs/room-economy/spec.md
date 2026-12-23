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
