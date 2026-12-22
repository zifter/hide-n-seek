## ADDED Requirements

### Requirement: Mouse look without pointer lock
On desktop, while the game view does not hold the pointer, dragging with the left button SHALL turn
the view, and every press SHALL ask for pointer lock again. After a refusal, a click without a drag
SHALL also be the role action.

#### Scenario: The browser refuses the lock
- **WHEN** the browser refuses pointer lock and the player drags across the game view
- **THEN** the view turns with the drag, and the next click asks for the lock again

#### Scenario: Cat without pointer lock
- **WHEN** the lock was refused and the cat clicks the game view without dragging
- **THEN** the net swings

### Requirement: The hint says how to look around
On desktop, the controls hint in a round SHALL start with how to look around with the mouse until the
pointer is locked: by clicking, or by dragging once the browser has refused the lock.

#### Scenario: First round on desktop
- **WHEN** a round starts and the player has not clicked the game view yet
- **THEN** the hint starts with "Click to look around with the mouse"
