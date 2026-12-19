# Spec Delta

## Purpose

Lets one person start a game alone against bots in a few taps, as the seeker or as a mouse.

## ADDED Requirements

### Requirement: Play solo from the start screen
The start screen SHALL offer "Play solo". It SHALL open a panel with the role (seeker, mouse, or
take turns), the number of bots (1 to 9, default 5) and the difficulty (easy, normal, hard,
default normal). Confirming SHALL create a room, add the bots and start the first round without the
lobby step. The panel SHALL remember the last choice on the device.

#### Scenario: Solo as seeker
- **WHEN** a player chooses "Play solo", role seeker, 5 bots, normal, and confirms
- **THEN** a room is created, five mouse bots join, and the hiding phase starts with the player as the seeker

#### Scenario: Solo as mouse
- **WHEN** a player chooses role mouse with 3 bots
- **THEN** the first round starts with a bot seeker and the player and two bots as mice

#### Scenario: Take turns
- **WHEN** a player chooses take turns with 3 bots and plays four rounds
- **THEN** the player and each bot seek once

#### Scenario: Remembered settings
- **WHEN** the player opens "Play solo" again on the same device
- **THEN** the panel shows the role, bot count and difficulty chosen last time

### Requirement: Solo rounds continue on the results screen
After a solo round, the results screen SHALL offer "Next round" and "Change settings". "Change
settings" SHALL show the solo panel and apply the new settings to the same room before the next
round.

#### Scenario: Harder next round
- **WHEN** the player wins a round, chooses "Change settings" and switches to hard
- **THEN** the next round starts in the same room with hard bots and the scores carried over

### Requirement: Solo works on phones
The solo panel and solo rounds SHALL work with touch controls and both UI languages, with the same
mobile performance requirement as multiplayer rounds.

#### Scenario: Phone solo
- **WHEN** a player starts a solo round on a phone in Russian
- **THEN** the panel, bot names and HUD are in Russian and the touch controls work as in multiplayer

### Requirement: Solo rooms stay normal rooms
A solo room SHALL be an ordinary room with a code and link. A friend who opens the link SHALL join
under the normal capacity rules and take a bot's place.

#### Scenario: Friend joins a solo game
- **WHEN** a friend opens the link of a solo room on the results screen
- **THEN** the friend joins, the newest bot leaves, and the next round includes the friend
