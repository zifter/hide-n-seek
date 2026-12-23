## ADDED Requirements

### Requirement: Hiding places on the results
The results SHALL offer the hiding places of the round as a tab beside the scores; the scores SHALL come first and the shop
SHALL stay where it is. The tab SHALL show a plan of every floor where a mouse hid, the mice with their longest places, time
and object, and at most two lines about the round. A number SHALL join a mouse in the list and on the plan, so that colour is
not the only sign.

#### Scenario: On a phone
- **WHEN** a player opens the hiding places on a phone, upright or on its side
- **THEN** the plan and the list fit the width, and every control is at least 44 px high

#### Scenario: One mouse
- **WHEN** a player presses a mouse in the list
- **THEN** the plan shows the places of that mouse alone, and all again after another press

#### Scenario: Nobody told
- **WHEN** the server has sent no hiding places for this round
- **THEN** the results look as they did without them
