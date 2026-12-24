## ADDED Requirements

### Requirement: The game takes the pointer back by itself
On desktop, while a round is played and nothing lies over the game view, the game SHALL ask for the
pointer without waiting for a press: for a mouse when the round begins, for the cat when seeking
starts, and for everyone in play with any key of the game. After a refusal it SHALL ask once more by
itself after the time for which a browser gives no lock after Esc. It SHALL NOT take the pointer in
the pause, under a menu, in the results, or while the cat waits in the dark.

#### Scenario: The second round
- **WHEN** a mouse player held the pointer in one round and the next round begins
- **THEN** moving the mouse turns the view without another press

#### Scenario: Resume right after Esc
- **WHEN** the player presses Esc and Resume within a second, and the browser refuses the lock
- **THEN** moving the mouse turns the view again within two seconds, without another press

#### Scenario: The cat's first Go
- **WHEN** seeking starts, the cat's last press is long ago and it presses a key to walk
- **THEN** the pointer is locked and moving the mouse turns the view

### Requirement: One request for the pointer at a time
The game SHALL have at most one request for the pointer waiting for the browser's answer. A lock that
arrives after the pause, a menu, the cat's shop or the results have opened SHALL be given back.

#### Scenario: Two keys at once
- **WHEN** the player presses two keys to walk before the browser has answered the first request
- **THEN** the pointer is locked and the pause stays shut

#### Scenario: The pause opens before the answer
- **WHEN** the player opens the pause while a request waits, and the browser then grants the lock
- **THEN** the pointer is free for the pause

### Requirement: A mouse press ends touch mode
Where a finger turned on the touch controls, the next press of a mouse SHALL hide them and take the
pointer, unless the touch controls were asked for in the address.

#### Scenario: Laptop with a touch screen
- **WHEN** the player touches the screen once and then presses the mouse on the game view
- **THEN** the touch controls are gone and moving the mouse turns the view

### Requirement: Keys on a focused button
A button that has the focus SHALL keep only Space and Enter for itself; the other keys SHALL go on
working in the game.

#### Scenario: Ready to run after the shop
- **WHEN** the cat has bought something and holds the key to walk before seeking starts
- **THEN** it walks when seeking starts
