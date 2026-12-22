## ADDED Requirements

### Requirement: The heist explains itself
During seeking a hider SHALL see where free pieces lie, with the distance, also through walls and for the
nearest one also out of view, and which control takes the one in reach. A carrier SHALL see where the mouse holes are, also when they are out of
view. The role card and the rules SHALL name the goal and the control on every device. The seeker SHALL be
told what betrays a carrier, and SHALL be warned when one more piece loses the round.

#### Scenario: A new player in the first round
- **WHEN** a new hider's seeking phase starts
- **THEN** marks show the pieces in view and the way to the nearest one, with their distance, and the help says to go for the cheese when the cat is far

#### Scenario: Next to a piece
- **WHEN** a hider who is not disguised stands within reach of a free piece
- **THEN** the HUD names the control to hold, and shows the progress while it is held

#### Scenario: Carrying
- **WHEN** a hider carries a piece and no mouse hole is in view
- **THEN** marks at the edge of the screen show on which side the holes are

#### Scenario: The cat before the last piece
- **WHEN** two of three pieces are delivered
- **THEN** the seeker's HUD warns that one more piece wins the round for the mice, and shows no marks
