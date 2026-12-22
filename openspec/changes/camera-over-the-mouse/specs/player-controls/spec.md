## ADDED Requirements

### Requirement: The hider's view with no room behind
When there is little room behind a hider, their camera SHALL rise over them as far as the headroom allows
and SHALL come back down when there is room again, without a jump of the view, without entering a wall or
furniture and without changing the view direction. Cover a hider can walk under SHALL NOT raise the camera. A hider's own disguise SHALL NOT be drawn when it would
fill the view; the change of a disguise SHALL still play its effect.

#### Scenario: Back to the wall
- **WHEN** a disguised hider stands with their back to a wall in an open room
- **THEN** the camera looks over their object into the room and the object does not cover the view

#### Scenario: Under a low table
- **WHEN** a disguised hider backs against a wall under a table with no headroom
- **THEN** the camera stays under the table and the object is not drawn while it would fill the view

#### Scenario: A chair leg passes
- **WHEN** a mouse runs past a chair and a leg is behind it for a moment
- **THEN** the camera rises only a little and comes back down

#### Scenario: Backing under a table
- **WHEN** a mouse walks backwards under a coffee table
- **THEN** the camera stays low and follows without a jump
