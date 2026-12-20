# bot-players Specification

## Purpose

Server-side bot players that fill seats in a room and play any role under the same rules as
humans, so one person can play alone and small groups get a fuller game.

## Requirements

### Requirement: Bots are room players without a connection
The room server SHALL be able to run bot players. A bot SHALL have a name, color, role, score and
coins like a human player, SHALL be marked as a bot in every player list, and SHALL never be host,
in grace or forfeited. Bots SHALL be created and removed only by the room server, on the host's
request or by the capacity rules.

#### Scenario: Bot in the lobby list
- **WHEN** the host adds two bots in the lobby
- **THEN** every client shows two more players with a bot badge and localized bot names

#### Scenario: Host leaves a room with bots
- **WHEN** the host's grace period expires and only bots and one other human remain
- **THEN** the other human becomes host, never a bot

### Requirement: Bots follow the same rules as humans
Every bot action SHALL be expressed as the same client message a human would send and SHALL go
through the same server checks: movement sanity and collision, the seeker freeze, net wind-up,
cooldown and swept volume, disguise charges and overlap, cheese take tickets and carry limits,
prank cooldowns. A bot action that would be rejected for a human SHALL be rejected for the bot.

#### Scenario: Bot seeker during hiding
- **WHEN** the hiding phase runs and the seeker is a bot
- **THEN** the bot seeker stays at the seeker spawn and cannot swing

#### Scenario: Bot swing cooldown
- **WHEN** a bot seeker misses a swing
- **THEN** its next swing is not accepted before the miss cooldown has passed

#### Scenario: Dodging a bot swing
- **WHEN** a human mouse sees a bot seeker's wind-up and moves out of the swept volume before it resolves
- **THEN** the human is not caught

#### Scenario: Bot carrying cheese
- **WHEN** a mouse bot carries a cheese piece
- **THEN** it moves at carrier speed, cannot jump or disguise, and leaves a crumb trail like a human carrier

### Requirement: Bot perception is screen-filtered
A bot SHALL perceive only what a human player in the same role would have on screen: it SHALL start
from the data the server sends a human client of that role, then keep only objects inside the
role's camera view, with line of sight to at least one sample point, at least 6 px tall at the
reference resolution, within the range for the zone's lighting, and visible for the difficulty's
reaction time. Every simplification of this rule SHALL be listed in the design and covered by a
test.

#### Scenario: Hider behind a wall
- **WHEN** a hider stands 3 m from a seeker bot on the other side of a wall
- **THEN** the hider is not in the seeker bot's percept

#### Scenario: Hider behind the seeker bot
- **WHEN** a hider stands 2 m behind a seeker bot, outside its camera view
- **THEN** the hider is not in the seeker bot's percept and the bot does not turn toward it because of it

#### Scenario: Brief glimpse
- **WHEN** a mouse crosses a normal seeker bot's view for 0.3 s
- **THEN** the mouse does not enter the percept, because the reaction time is 0.5 s

#### Scenario: Seeker bot during hiding
- **WHEN** the hiding phase runs
- **THEN** a seeker bot's percept contains no mice, cheese or crumbs

### Requirement: Bot perception is anonymous
A bot's percept SHALL contain observations (kind, pose, posture, carrying, a local track number),
never player ids, roles beyond what is visible, disguise states, charges or take tickets. A
disguised hider SHALL be observed exactly like a real prop of the same kind. Bot decision code SHALL
not be able to import room state or visibility modules, enforced by a test.

#### Scenario: Disguised hider standing still
- **WHEN** a disguised hider stands still among real props and does not wobble while in view
- **THEN** its observation is identical in form to the real props' observations and the seeker bot does not treat it as a hider

#### Scenario: Mouse leaves view and returns
- **WHEN** a mouse leaves the seeker bot's view for 2 s and comes back
- **THEN** it gets a new track number, and the bot cannot tell from the percept that it is the same player

#### Scenario: Import restriction
- **WHEN** a change makes a bot brain module import the room state module
- **THEN** the test suite fails

### Requirement: Shared disguise flaw schedule
The disguise wobble SHALL follow one shared deterministic schedule of 150 ms windows, used both by
clients to animate the wobble and by bot perception. A seeker bot MAY notice a disguise only from a
wobble window during which the disguised prop is visible to it, from a visible tail tip within 3 m,
or from a prop observation that does not match any original prop place.

#### Scenario: Wobble out of view
- **WHEN** a disguised hider wobbles while it is outside the seeker bot's view
- **THEN** the bot gets no wobble event

#### Scenario: One event per window
- **WHEN** a disguised hider in view wobbles once while a seeker bot's percept refreshes twice and the tick runs four times
- **THEN** the bot gets exactly one wobble event for that window, and the window is computed once for the room

#### Scenario: Same wobble for everyone
- **WHEN** a human seeker and a seeker bot both look at the same disguised hider
- **THEN** the human sees the wobble in the same 150 ms windows in which the bot may notice it

### Requirement: Bots react only to observable clues
Bot clues SHALL be limited to what a human in the role could observe: visible crumbs or carriers, a
cheese spot seen empty after it was seen occupied, a change in the HUD counters, and pranks on
objects visible at the time of the prank.

#### Scenario: Prank out of view
- **WHEN** a ghost pranks a door the seeker bot cannot see
- **THEN** the seeker bot does not react to it

#### Scenario: Missing cheese not yet seen
- **WHEN** a mouse picks up a cheese piece from a spot the seeker bot has never looked at
- **THEN** the seeker bot does not know the piece is missing until it sees the spot or the delivered counter changes

### Requirement: Bots run only on a validated level
Bots SHALL read level data only after it passes the bot level contract: navigation nodes on
walkable ground, every navigation move traversed by a simulated body of each allowed kind with the
shared physics, reachability of hiding spots, cheese spots and mouse holes (carrier routes without
jumps), hiding spots with known tags, exposure, capacity and a nearby node, and symmetric zone
neighbours. If the contract fails, bots SHALL be unavailable and the UI SHALL say so.

#### Scenario: Broken move
- **WHEN** the level data contains a mouse move that a simulated mouse cannot traverse
- **THEN** the contract check fails in CI and names the move

#### Scenario: Invalid level at start
- **WHEN** the Worker starts with level data that fails the contract
- **THEN** the solo button and the lobby bot controls show that bots are unavailable, and no bot is created

### Requirement: Level contract stamp
The physics checks of the bot level contract SHALL run in CI and produce a stamp of the level data
hash, the shared physics hash and the contract version. The Worker SHALL compare the stamp with the
level and physics it bundles and run the structural checks at start; on a mismatch, bots SHALL be
unavailable.

#### Scenario: Physics changed without a new stamp
- **WHEN** a change alters the shared movement constants but not the contract stamp
- **THEN** CI fails, and a Worker built anyway finds the physics hash different from the stamp and disables bots

### Requirement: Bounded bot work
Bot path searches, line-of-sight tests, candidate lists and memories SHALL have fixed caps per tick
and per bot, so a single tick's bot work is bounded whatever the level and the bots' state. When a
cap is reached, a bot SHALL keep its current plan instead of searching further.

#### Scenario: Unreachable goal
- **WHEN** a bot asks for a path to a goal that is unreachable for its body
- **THEN** the search stops at the expansion cap and the bot picks another known goal

### Requirement: Seeker bot behaviour
A seeker bot SHALL search hiding spots in an order based on spot exposure, distance and its memory
of spots it has checked, SHALL chase and swing at mice it perceives, and SHALL react only to the
observable clues of the shared clue rules.

#### Scenario: Searching a room
- **WHEN** the seeking phase starts and no mouse is perceived
- **THEN** the seeker bot visits hiding spots, checking each one, instead of standing still or walking randomly

#### Scenario: Chasing a perceived mouse
- **WHEN** a seeker bot perceives a mouse within reach range and angle
- **THEN** it swings at it, with the aim error of its difficulty

### Requirement: Mouse bot behaviour
During hiding, mouse bots SHALL each choose a different hiding spot and get there; they MAY
disguise next to matching props when they have a charge (there is no crouching: remove-crouch). During
seeking they SHALL stay still while they do not perceive the seeker, flee along mouse routes when
the seeker comes close, and attempt cheese runs after the seeker has not been perceived for a
while.

#### Scenario: Spread out
- **WHEN** five mouse bots hide in one round
- **THEN** no two of them choose the same hiding spot

#### Scenario: Seeker approaches
- **WHEN** a mouse bot perceives the seeker closer than its flee distance and approaching
- **THEN** it runs to another hiding spot that is far from the seeker along the seeker's paths

#### Scenario: Cheese run
- **WHEN** a mouse bot has not perceived the seeker for its calm time and a cheese piece is reachable
- **THEN** it may take the piece and carry it to a mouse hole by a route without jumps

### Requirement: Ghost bots
A caught bot SHALL become a ghost and MAY prank objects near the seeker, within the normal prank
cooldowns. A ghost bot SHALL not stay within 1 m of a hiding hider for more than 2 s.

#### Scenario: Caught bot pranks
- **WHEN** a mouse bot is caught and the round continues for another minute
- **THEN** the ghost bot pranks at most as often as the prank cooldowns allow

### Requirement: Bot difficulty
A room SHALL have one bot difficulty: easy, normal or hard. The difficulty SHALL change reaction
time, view range, aim error, search memory, flaw notice chances, hiding-spot choice, flee distance
and cheese boldness, using tunable shared constants. The camera field of view SHALL not depend on
difficulty.

#### Scenario: Easy seeker
- **WHEN** an easy seeker bot and a hard seeker bot face the same mouse appearing in view
- **THEN** the easy bot reacts later and aims worse

### Requirement: Deterministic bots
Given the same stored room state and the same recorded inputs (human messages with arrival times,
connection events, and every timer event with its firing time), the room SHALL produce the same
state and the same bot intents after every tick. Bot intents SHALL be recorded separately from the
inputs as an expected trace. Bot randomness SHALL come only from seeds derived from the room code,
round and bot id.

#### Scenario: Replay
- **WHEN** a recorded round with one human and five bots is replayed from its inputs
- **THEN** the state hash and the regenerated bot intents after every tick equal the recorded state hashes and the expected intent trace

#### Scenario: Divergence report
- **WHEN** a brain change alters one bot's decision in a replayed round
- **THEN** the replay test fails and names the first diverging tick and bot

### Requirement: Bots never keep a room alive
Room emptiness, room expiry, host succession, grace periods and the all-offline rules SHALL count
humans only. When no human is connected, bots SHALL do nothing.

#### Scenario: Solo player reloads the page
- **WHEN** the only human reloads the page during a round
- **THEN** the bots freeze while the human is disconnected and resume when the human rejoins

#### Scenario: Idle lobby with bots
- **WHEN** a lobby with 5 bots sits idle for 5 minutes
- **THEN** the room sends no snapshots and runs no bot logic

### Requirement: Bot cost limits
With one human and 9 bots, a whole room tick (deadlines, bots, snapshot building and sending) SHALL
take at most 5 ms median and 12 ms at the 99th percentile in the Workers test runtime, measured on a
real room with a socket client over a full round, with at most 3 ms median spent on bots. Bots SHALL
cause no more storage writes than human players doing the same actions.

#### Scenario: Full-loop benchmark
- **WHEN** the full-loop benchmark runs a full round with one socket client and 9 bots on the current level
- **THEN** the measured tick times are within the limits and the DO wall time per round is reported

#### Scenario: Write count with bots
- **WHEN** a full round with one human and 9 bots is simulated in tests
- **THEN** the storage writes stay within the counts of the same actions by human players
