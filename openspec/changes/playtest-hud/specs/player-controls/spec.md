## ADDED Requirements

### Requirement: The phone is turned before the round
Between rounds an upright phone SHALL be asked to turn by a line that covers nothing. While a round starts, and during
one, the message SHALL cover the screen, also the card with the role; pause SHALL stay in reach. With other people in the
room nobody SHALL wait for an upright phone, and its message SHALL show the time left. Turning a phone upright during a
round SHALL NOT stop it. One tap SHALL let a device that does not turn play upright.

#### Scenario: In the lobby with friends
- **WHEN** a player holds the phone upright in the lobby
- **THEN** a line at the bottom asks to turn it, and the round starts without waiting for that

#### Scenario: A device that does not turn
- **WHEN** the player taps "It doesn't turn? Play like this"
- **THEN** the round is played upright, and the message does not come back in this tab
