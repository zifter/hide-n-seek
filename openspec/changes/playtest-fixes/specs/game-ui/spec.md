## ADDED Requirements

### Requirement: Held movement at the start of seeking
When seeking starts, movement that a player holds, on keys or on the touch stick, SHALL go on without
being pressed again, also for a cat that held it before it may walk. A click or a jump pressed before
that moment SHALL be dropped. This does not apply while pause is open.

#### Scenario: Mouse on the run
- **WHEN** a mouse runs with a held key and seeking starts
- **THEN** it runs on without slowing down

#### Scenario: Thumb on the stick before Go
- **WHEN** a cat on a phone pushes the stick before seeking starts and keeps it pushed
- **THEN** it walks as soon as seeking starts

### Requirement: Nothing to press in the replay
While the replay of the own catch plays, the interface SHALL show no key hints and no actions. After the
catch that ends the round it SHALL not show the round's timer or counter of mice either.

#### Scenario: Caught in mid-round
- **WHEN** the replay plays and the round goes on
- **THEN** the timer stays, and the key hints and the mask button are gone until the ghost view

## MODIFIED Requirements

### Requirement: Pause
Pause SHALL say that the round keeps running and show the live time, and offer resume, settings,
the goal and controls of the current role, and leaving the room with a confirmation. While pause is open,
and on a change of role, all held input SHALL be cleared; pause SHALL stay open through hiding to seeking and
caught to ghost, on the page that was open, with the controls of the new role, and SHALL close when the round ends.

#### Scenario: Leave from pause
- **WHEN** a player chooses to leave the room in pause
- **THEN** the game asks for confirmation and the round keeps running while it asks

#### Scenario: Phase change while paused
- **WHEN** a mouse holds forward, opens pause, and seeking starts and the mouse is caught before resuming
- **THEN** after resume the ghost does not move until a key is pressed again, and pause showed the ghost controls
