## MODIFIED Requirements

### Requirement: Host room controls
The mode, the bots, who seeks and the rules of the round SHALL be together in one panel, in the lobby and on the results screen. In
the lobby the rules SHALL be behind one line that names what is not as usual; on the results the panel SHALL be a tab. The host SHALL
see controls, everybody else the values. Adding bots SHALL be disabled with a reason while human reservations exist.

#### Scenario: Host on the results screen
- **WHEN** the round ends and the host opens the settings on the results
- **THEN** the host can change the number of bots, who seeks and the rules before the next round

#### Scenario: Guest
- **WHEN** the host switches the echo off
- **THEN** the others see in the lobby that the rounds have no echo, and can open all values

#### Scenario: Reservations pending
- **WHEN** a human waits for a bot's place after the round
- **THEN** the host's add-bot control is disabled with the text that waiting players come first

### Requirement: Results buttons
Everybody SHALL see "Next" on the results screen, with the number of people who are ready when there is more than one, and the time
until the round starts by itself. Who has pressed it SHALL see that the others are waited for. The host SHALL also see "Back to
lobby"; in solo the player SHALL also see "Change settings". With too few players "Next" SHALL be disabled with the reason.

#### Scenario: Guest on results
- **WHEN** a non-host player sees the results of a room with three people, one of whom is ready
- **THEN** the button says "Next 1/3", and there is no "Back to lobby"

### Requirement: Host migration in the interface
When the host changes, the host controls and the start and "Back to lobby" buttons SHALL move to the new
host at the next room state, open host menus on the old host's screen SHALL close, and every
player SHALL see who the host is now.

#### Scenario: Host leaves on the results screen
- **WHEN** the host's grace period expires while the results are shown
- **THEN** the earliest-joined connected player sees "Back to lobby" and the host controls, and the others see the new host named
