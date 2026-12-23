## ADDED Requirements

### Requirement: Record of the hiding places
While the cat seeks, the server SHALL keep in memory for each mouse in play its longest places, the object it looked like
there and the closest pass of the cat that did not notice it. The record SHALL be bounded in size and SHALL NOT cause
storage writes. It SHALL be sent to everybody in the room once the round has ended, and to whoever connects while the
results are shown. Nothing of it SHALL be sent before the end of the round.

#### Scenario: Nothing before the end
- **WHEN** a caught mouse, a spectator or the cat is in a round that is still on
- **THEN** its client has been sent nothing of the record

#### Scenario: Back in the same place
- **WHEN** a mouse hides under a sofa for 10 s, runs away and comes back for 5 s
- **THEN** the record holds one place under the sofa with 15 s

#### Scenario: The cat walks past
- **WHEN** the cat passes a mouse that sits still at 0.6 m in the same room and walks on without swinging the net
- **THEN** the record holds a pass at 0.6 m for that mouse

#### Scenario: The cat had noticed
- **WHEN** the cat comes near a mouse and swings its net there, or catches it
- **THEN** that is not a pass

#### Scenario: Still there at the end
- **WHEN** the round ends while the cat is still near a mouse
- **THEN** that is not a pass

#### Scenario: Restart in a round
- **WHEN** the server restarts in the middle of a round and the round goes on
- **THEN** the record starts anew and says that the beginning is missing

### Requirement: The pause alone with bots waits for the hiding places
In a room with one human and bots the next round SHALL wait while the human has the hiding places or the shop open, at most
until 30 seconds after the round ended. When they are closed after the usual pause is over, the next round SHALL start at
once. Otherwise the pause SHALL stay as it is.

#### Scenario: Left open
- **WHEN** the only human leaves the hiding places open
- **THEN** the next round starts 30 seconds after the last one ended

#### Scenario: From the shop to the hiding places
- **WHEN** the only human goes from the shop to the hiding places 12 seconds after the round
- **THEN** the next round still waits

#### Scenario: Restart while they are open
- **WHEN** the server restarts while the only human has the hiding places open
- **THEN** the next round still waits, and starts when they are closed or 30 seconds after the last one ended
