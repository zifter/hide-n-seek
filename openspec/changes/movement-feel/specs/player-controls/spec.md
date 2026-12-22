## ADDED Requirements

### Requirement: Walking has weight
A walking player SHALL reach the walking speed in at most 0.15 s and stop in at most 0.1 s on the
ground, and SHALL never be faster than the walking speed. A jump pressed up to 0.13 s before landing SHALL
start on landing. The server SHALL accept jumps in quick succession.

#### Scenario: Jumping on the run
- **WHEN** a player keeps pressing jump while running
- **THEN** each landing is followed by the next jump and the server sends no correction

### Requirement: Steady camera
The hider's camera SHALL come closer at once when something is behind it and go back smoothly, SHALL
never be inside a wall or furniture, and SHALL ease the height of steps. The hider's own body SHALL NOT be
drawn when it would fill the view. With reduced motion the camera SHALL NOT dip on landings.

#### Scenario: Past a chair leg
- **WHEN** a mouse runs past a chair and a leg gets between it and the camera
- **THEN** the camera comes in front of the leg and moves back out over a fraction of a second

### Requirement: The seeker's net on screen
The seeker's own net SHALL be down in front of the view at the moment the server judges the catch, and
SHALL stay down a little longer after a catch than after a miss.

#### Scenario: A swing
- **WHEN** the seeker presses the net button
- **THEN** the net lifts back and is down, opening to the floor, when the wind-up of the swing is over
