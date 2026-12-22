## ADDED Requirements

### Requirement: Late movement is not refused
The server SHALL accept the movement of an honest client whose uploads arrive up to 200 ms late, jumps
included. It SHALL refuse a walker that is higher above the ground it left than a jump could have it, or
that rises again before it lands. A disguised mouse that leaves a ledge SHALL be held to a fall.

#### Scenario: A jump on a shaky connection
- **WHEN** one upload of a jump arrives 125 ms late
- **THEN** the server sends no correction

#### Scenario: A step, then a jump
- **WHEN** a mouse walks onto a low book and jumps from it between two uploads
- **THEN** the server sends no correction

#### Scenario: A second rise
- **WHEN** a client reports a body coming down and then higher again, still in the air
- **THEN** the server refuses it

#### Scenario: Hanging in the air
- **WHEN** a client keeps reporting the height of the top of its jump
- **THEN** the server refuses it before 0.75 seconds have passed since the takeoff
