# seeker-tagging Specification

## Purpose

Defines how the seeker catches hiders: up close, by swinging a net in front of them, with the
room server confirming every catch so clients cannot simply claim them.

## Requirements

### Requirement: Net swing
During the seeking phase, the seeker SHALL be able to swing a net with the left mouse button
or E (desktop) or the large net button (touch). Pressing starts a swing at once: a short wind-up
(about 0.15 s, tunable), then a swing animation (about 0.25 s). The server resolves the swing
when the wind-up ends, using the seeker's facing at that moment.

#### Scenario: Seeker swings
- **WHEN** the seeker presses the net button during the seeking phase
- **THEN** the seeker's client sends a swing start to the server immediately and plays the wind-up and swing animation
- **AND** the server resolves the swing one wind-up after it received the start

#### Scenario: Holding the button
- **WHEN** the seeker holds the net button down
- **THEN** only one swing happens until the button is released and pressed again

### Requirement: Swing start is visible before it resolves
The server SHALL broadcast every swing start, before resolving it, to every player allowed to
see the seeker. Clients SHALL play the wind-up as soon as the start arrives, without the usual
interpolation delay. Hider positions accepted before resolution SHALL be used, so a quick dodge
during the wind-up counts.

#### Scenario: Hider dodges during the wind-up
- **WHEN** a hider next to the seeker sees the wind-up start and moves out of the swept volume, and the server accepts that move before the swing resolves
- **THEN** the hider is not caught

#### Scenario: Swing without a start
- **WHEN** a modified client sends a swing resolution without a swing start, or asks to resolve before the wind-up has passed
- **THEN** the server ignores the request and only resolves swings it scheduled itself

### Requirement: Swept volume
A swing SHALL catch every hider in play whose body (or disguise object) overlaps the swept volume: within 1.8 m
horizontally of the seeker's center, within a 90° cone (45° to each side) around the seeker's
facing, and within the seeker's reach height (from just below the seeker's feet to about 1 m
above them).

#### Scenario: Hider right in front
- **WHEN** a hider stands 1.2 m directly in front of the seeker and the seeker swings
- **THEN** the hider is caught

#### Scenario: Hider behind the seeker
- **WHEN** a hider stands 1 m directly behind the seeker and the seeker swings
- **THEN** the hider is not caught

#### Scenario: Hider too far
- **WHEN** a hider stands 3 m in front of the seeker and the seeker swings
- **THEN** the hider is not caught

#### Scenario: Two hiders in one swing
- **WHEN** two hiders stand side by side inside the swept volume and the seeker swings
- **THEN** both hiders are caught by that swing

### Requirement: Server validation of swings
The server SHALL decide every swing. It SHALL accept a swing only in the seeking phase, from the
seeker, and outside the cooldown. It SHALL catch only hiders in play (connected or in grace) that
overlap the swept volume, measured from server-accepted positions at the time the swing arrives,
with a small latency tolerance.

#### Scenario: Swing resolves after the round ended
- **WHEN** the seeker starts a swing 0.1 seconds before the seeking deadline and it resolves after the deadline
- **THEN** the server first ends the round as a timeout and the swing catches nobody

#### Scenario: Valid swing
- **WHEN** the seeker swings and a hider's last accepted position is inside the swept volume
- **THEN** the server marks the hider as caught and announces the catch to all players

#### Scenario: Hider just outside the edge
- **WHEN** a hider's last accepted position is 0.2 m beyond the 1.8 m reach because of latency
- **THEN** the latency tolerance still counts the hider as inside and the hider is caught

#### Scenario: Swing from a non-seeker
- **WHEN** a hider or ghost sends a swing
- **THEN** the server ignores it

#### Scenario: Disconnected hider
- **WHEN** the seeker swings at a hider who is in their grace period, at that hider's last accepted position
- **THEN** the server catches that hider as usual

### Requirement: Net does not pass through walls
A hider SHALL be caught only if at least one sample point of the hider's body (head, center,
left and right sides, feet) is inside the swept volume and the line from the seeker's net origin
to that point is not blocked by map geometry. The net origin is on the seeker's body axis at
chest height, never in front of the body, so it cannot be on the other side of a wall. A partly covered hider can be caught through
the uncovered part.

#### Scenario: Hider behind a thin wall
- **WHEN** a hider is 1 m in front of the seeker on the other side of a wall
- **THEN** the hider is not caught

#### Scenario: Seeker pressed against a thin wall
- **WHEN** the seeker stands touching a thin wall and a hider is right behind that wall within 1.8 m
- **THEN** the hider is not caught, because the line from the net origin crosses the wall

#### Scenario: Hider half behind a chair leg
- **WHEN** a hider's left side is behind a chair leg, their right side is inside the swept volume, and the net origin has a clear line to the right side
- **THEN** the hider is caught

#### Scenario: Visible part outside the sweep
- **WHEN** the only unblocked part of a hider is outside the swept volume and the parts inside it are behind a wall
- **THEN** the hider is not caught

#### Scenario: Hider under a table
- **WHEN** a hider sits under a table edge directly in front of the seeker with nothing between them
- **THEN** the hider is caught

### Requirement: Swing cooldown
After a swing that catches nobody, the seeker SHALL NOT be able to start another swing for 1
second. After a swing that catches someone, the next swing SHALL start no earlier than the end
of the swing animation (post-hit recovery). The server SHALL enforce both and ignore early
starts. The client SHALL show the cooldown on the net button and the HUD.

#### Scenario: Spam swinging
- **WHEN** the seeker misses and swings again 0.4 seconds later
- **THEN** the server rejects the second swing without checking it
- **AND** the client shows the cooldown as still active

#### Scenario: Instant second swing after a catch
- **WHEN** the seeker catches a hider and sends a new swing start 0.1 seconds after the first swing resolved
- **THEN** the server ignores the new start because the post-hit recovery has not ended

### Requirement: Catch feedback
When a catch is accepted, all players SHALL see a message naming who was caught and an updated
count of remaining hiders. The "poof" effect at the catch position SHALL be sent only to players
allowed to see that hider; restricted spectators get no catch position.

#### Scenario: Catch announced
- **WHEN** the server accepts a catch of player "Masha"
- **THEN** every client shows a message that Masha was caught and updates the remaining count
- **AND** Masha's client switches to ghost mode

#### Scenario: Restricted spectator during a catch
- **WHEN** a catch happens while a late joiner is watching as a restricted spectator
- **THEN** the late joiner sees the message and the count but receives no position or effect for the catch
