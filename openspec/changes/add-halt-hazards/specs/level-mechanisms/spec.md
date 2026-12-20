# Spec Delta: level-mechanisms

## ADDED Requirements

### Requirement: See-saws
A see-saw SHALL tip only when more weight stands on its high half than on its low half for 0.3
seconds, with the cat counting as three mice, SHALL ignore new weight while it tips, and SHALL keep
its state on a tie. Riders SHALL move with it.

#### Scenario: A mouse tips the plank
- **WHEN** a mouse stands on the high end of the platform see-saw for half a second
- **THEN** the plank tips, and the mouse can step up onto the timetable shelf

#### Scenario: The cat on the other end
- **WHEN** a mouse stands on the high end while the cat stands on the low end
- **THEN** the plank does not tip

### Requirement: Trapdoors and levers
A lever SHALL be pulled with the use control by any walker in reach. A trapdoor SHALL show a
countdown of at least 1.2 seconds, then open for 3 seconds, then lock for 25 seconds. A fall
through it SHALL not stun, a carrier SHALL keep the cheese, and its landing SHALL have two ways
out. A trapdoor SHALL open into the room directly below it.

#### Scenario: The trapdoor under the cat
- **WHEN** a mouse pulls the lever while the cat stands on the trapdoor
- **THEN** the countdown starts, and the cat can step off before the trapdoor opens

#### Scenario: Lever locked
- **WHEN** a mouse pulls the lever 10 seconds after the trapdoor closed
- **THEN** nothing happens, and the lever shows that it is locked

### Requirement: Mouse-sized mechanisms
The dumbwaiter and the mail chute SHALL take mice and carriers only. The cat and disguised hiders
SHALL not fit, and a hider SHALL not transform inside them. A rider at a dumbwaiter stop SHALL be
within the cat's net reach through the open hatch.

#### Scenario: The cat at the dumbwaiter
- **WHEN** the cat tries to enter the dumbwaiter
- **THEN** the cat is blocked, and can net the mouse through the open hatch while it waits at the stop

#### Scenario: Sliding the chute with cheese
- **WHEN** a carrier enters the mail chute in the parlour
- **THEN** the carrier slides down into the ticket office with the cheese
