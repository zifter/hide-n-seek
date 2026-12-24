## ADDED Requirements

### Requirement: Hints for the cage and the net gun
Until a player has done it once on their device, the game SHALL say in one line what the cage is for and what the net gun does,
at the moment they can use it, also after their first rounds.

#### Scenario: A friend is in the cage
- **WHEN** a mouse in play has never opened the cage and somebody is in it
- **THEN** the line under the timer says to open it while the cat is far, with the control for the current input device

#### Scenario: The cat's first prisoner
- **WHEN** a player is the cat, somebody is in the cage, and they have never heard it being opened
- **THEN** the line under the timer says what a creak means

#### Scenario: The first net gun
- **WHEN** the cat has the net gun in hand and has never shot one
- **THEN** a prompt says how to shoot, how long the net holds, and that the hand net has to catch the mouse
