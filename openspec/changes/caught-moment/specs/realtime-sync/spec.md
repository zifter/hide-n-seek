## ADDED Requirements

### Requirement: Late movement is not refused
The server SHALL accept the movement of an honest client whose uploads arrive up to 200 ms late, jumps
included. It SHALL refuse a walker that is higher above the ground it left than a jump could have it.

#### Scenario: A jump on a shaky connection
- **WHEN** one upload of a jump arrives 125 ms late
- **THEN** the server sends no correction

#### Scenario: Hanging in the air
- **WHEN** a client keeps reporting the height of the top of its jump
- **THEN** the server refuses it before 0.75 seconds have passed since the takeoff
