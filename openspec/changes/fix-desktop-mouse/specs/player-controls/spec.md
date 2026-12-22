## ADDED Requirements

### Requirement: The game view takes the mouse
On desktop, a mouse press on the game view SHALL request pointer lock, even when another layer has cancelled the press. With the pointer locked, mouse movement SHALL turn the view and the left button SHALL be the action.

#### Scenario: First click in a round
- **WHEN** a desktop player clicks the game view during a round
- **THEN** the pointer is locked and moving the mouse turns the view

#### Scenario: Cat swings with the mouse
- **WHEN** the cat presses the left button with the pointer locked
- **THEN** the net swings

### Requirement: Losing pointer lock pauses
When the browser releases pointer lock during a round (Esc, which the page may not see), the pause sheet SHALL open, unless the lock was lost within 300 ms of being granted. Resuming SHALL ask for pointer lock again.

#### Scenario: Esc with the pointer locked
- **WHEN** the player presses Esc while the pointer is locked
- **THEN** the pointer is released and the pause sheet opens

#### Scenario: Resume
- **WHEN** the player chooses Resume
- **THEN** the pause sheet closes and the game view takes the pointer again
