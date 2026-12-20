# Spec Delta

## MODIFIED Requirements
### Requirement: Keyboard and mouse controls
On devices with a fine pointer, the game SHALL use WASD or arrow keys to move, the mouse to look
(with pointer lock after a click on the game view) and Space to jump. There SHALL be no crouch
key: Shift does nothing for walking players (ghosts use it to fly down). Esc SHALL release pointer
lock and open a pause overlay without pausing the round.

#### Scenario: Enter the game view
- **WHEN** a desktop player clicks the game view
- **THEN** the pointer is locked and mouse movement turns the camera

#### Scenario: Press Esc during a round
- **WHEN** the player presses Esc
- **THEN** pointer lock is released and an overlay with settings and "Leave room" is shown
- **AND** the round keeps running

#### Scenario: Shift while walking
- **WHEN** a hider or the seeker holds Shift while walking
- **THEN** nothing changes: the body keeps its height and its walking speed

## ADDED Requirements
### Requirement: Touch controls without crouch
On touch devices, the game SHALL show a virtual joystick on the left side for movement, use
drags on the right side to turn the camera, and show a pause button and a jump button, plus a
large net button for the seeker, a transform button with a charge indicator and a cheese button
for hiders, and "Up"/"Down" and "Prank" for ghosts. There SHALL be no crouch button and no crouch
setting. Touch controls SHALL ship in the same release as keyboard controls.

#### Scenario: Phone player moves and looks
- **WHEN** a phone player drags the left joystick and drags a finger on the right side at the same time
- **THEN** the avatar moves in the joystick direction while the camera turns with the drag

#### Scenario: Hider buttons on a phone
- **WHEN** a hider plays on a phone
- **THEN** the buttons shown are pause, jump, transform and cheese, and none of them is a crouch button

#### Scenario: Old crouch setting
- **WHEN** a phone player whose browser still stores the old "crouch button toggles" setting opens the game
- **THEN** the setting is ignored and the pause overlay does not show it

#### Scenario: Pause on a phone
- **WHEN** a phone player taps the pause button
- **THEN** the same overlay as Esc on desktop opens, and the round keeps running

#### Scenario: Ghost on a phone
- **WHEN** a ghost on a phone holds "Up" or "Down"
- **THEN** the ghost flies up or down

#### Scenario: Hider transforms on a phone
- **WHEN** a hider with a charge taps the transform button next to a mug
- **THEN** the hider becomes a mug, and the button shows the charge timer and turns into "back to mouse"

#### Scenario: Seeker on a phone
- **WHEN** the seeker presses the net button
- **THEN** the seeker swings the net in their facing direction, the same as a desktop swing

### Requirement: Walking movement with one body height
Walking players SHALL have a fixed walking speed, one body height per role (there is no
crouching), gravity, and a single jump that only starts from the ground. Seeker and hiders SHALL
use the same speeds. A mouse SHALL enter a gap under furniture only if the gap is at least as high
as the mouse.

#### Scenario: Gap lower than the mouse
- **WHEN** a mouse walks into a gap under furniture that is lower than the mouse
- **THEN** the mouse is stopped at the edge of the gap

#### Scenario: Under a table
- **WHEN** a mouse walks under a table or cabinet whose gap is at least as high as the mouse
- **THEN** the mouse walks in at its full height, and the seeker, who is taller, cannot follow

#### Scenario: Double jump attempt
- **WHEN** a player presses jump while already in the air
- **THEN** nothing happens

## REMOVED Requirements
### Requirement: Touch controls
**Reason**: Crouching is removed from the game (owner decision of 2026-12-19).
**Migration**: Replaced by "Touch controls without crouch" in this change.

### Requirement: Movement rules
**Reason**: Crouching is removed from the game (owner decision of 2026-12-19).
**Migration**: Replaced by "Walking movement with one body height" in this change.
