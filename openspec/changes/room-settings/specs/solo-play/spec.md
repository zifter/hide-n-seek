## MODIFIED Requirements

### Requirement: Solo rounds continue on the results screen
After a solo round, the results screen SHALL offer "Next" and "Change settings". "Change
settings" SHALL show the solo panel with the mode, the role, the bots and the rules of the round as the room has them; confirming SHALL send the new
settings and the start of the next round as one request, which the room applies together or rejects as a whole. The next round SHALL
wait while the panel is open, at most until 30 seconds after the round ended. This holds while the player is alone with bots.

#### Scenario: Harder next round
- **WHEN** the player wins a round, chooses "Change settings" and switches to hard
- **THEN** the next round starts in the same room with hard bots and the scores carried over

#### Scenario: A friend joins
- **WHEN** a friend joins the practice room during the results
- **THEN** the results have the settings and "Next" of a room with friends, and nobody starts the round for the others

#### Scenario: Changed with a friend
- **WHEN** the host has changed a rule while a friend was there, and opens "Change settings" after the friend has left
- **THEN** the panel shows the changed rule, and confirming keeps it

#### Scenario: Choosing takes a while
- **WHEN** the panel is open for 12 s after the round and is then closed
- **THEN** the next round has not started before, and starts at once
