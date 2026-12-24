## ADDED Requirements

### Requirement: Caught hiders go into the cage
A hider that is caught for the first time in a round SHALL go into the cage while another hider is in play. Every player in the round
SHALL see who is in it. A hider that is caught for the second time SHALL become a ghost.

#### Scenario: First catch
- **WHEN** the seeker catches one of three hiders
- **THEN** it sits in the cage and the round goes on

#### Scenario: Second catch
- **WHEN** a hider that was freed from the cage is caught again
- **THEN** it becomes a ghost where it was caught

### Requirement: The place of the cage
Every map SHALL have one cage in a fixed place on the floor, with at least two ways to come and go for a hider. No hider SHALL start
within 2.5 m of it. It SHALL stop bodies, but not lines of sight and nets.

#### Scenario: Every house
- **WHEN** a round begins in any of the 18 houses
- **THEN** the cage stands in its place and all ways through the house are open

#### Scenario: A round from before the cage
- **WHEN** a round goes on after an update that brings the cage, and a player stands where it is now
- **THEN** that player stands at the nearest free place beside it and can walk away

### Requirement: A friend opens the cage
A hider in play next to the cage SHALL open it by holding a control for 4 seconds. That SHALL free everybody in it. It SHALL stop when
the hider lets go, moves away, is held or is caught, and then begin from nothing. A hider in disguise, with cheese or in the air
SHALL NOT open it.

#### Scenario: Rescue
- **WHEN** two hiders are in the cage and a third one holds the control beside it for 4 s
- **THEN** both are in play again beside the cage

#### Scenario: Letting go
- **WHEN** the hider lets go after 3 s and holds the control again
- **THEN** the cage opens 4 s after the second press

### Requirement: Freed hiders are safe for a moment
A hider SHALL NOT be caught for 2 seconds after it was freed. Everybody SHALL see that.

#### Scenario: The cat waits at the door
- **WHEN** the seeker swings at a freed hider after 1 s
- **THEN** the hider is not caught

### Requirement: The seeker hears the cage
From the beginning of an opening to its end the seeker SHALL hear the cage creak wherever it is, and see where the cage is. It SHALL
NOT be told who opens it or who has opened it.

#### Scenario: On another floor
- **WHEN** a hider begins to open the cage and the seeker is on another floor
- **THEN** the seeker hears it and has a mark that points to the cage

### Requirement: In the cage
A hider in the cage SHALL see what a hider in play may see, SHALL look around and SHALL do nothing else. After 30 seconds there it MAY
become a ghost, and then nobody can free it. The echo and the popper SHALL NOT show it. A restricted spectator SHALL learn nothing
of the cage.

#### Scenario: Tired of waiting
- **WHEN** a hider has been in the cage for 30 s and holds the control
- **THEN** it becomes a ghost

#### Scenario: Too early
- **WHEN** it holds the control after 20 s
- **THEN** it stays in the cage

### Requirement: Points and coins for a rescue
The hider that opens the cage SHALL get 2 points and 2 coins for each opening, however many it frees. The results SHALL say so.

#### Scenario: Three at once
- **WHEN** a hider frees three others with one opening
- **THEN** it gets 2 points and 2 coins
