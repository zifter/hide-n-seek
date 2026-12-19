# Spec Delta

## Purpose

Server-side bot players that fill seats in a room and play any role under the same rules as
humans, so one person can play alone and small groups get a fuller game.

## ADDED Requirements

### Requirement: Bots are room players without a connection
The room server SHALL be able to run bot players. A bot SHALL have a name, color, role, score and
coins like a human player, SHALL be marked as a bot in every player list, and SHALL never be host.
Bots SHALL be created and removed only by the room server on the host's request or by the
capacity rules.

#### Scenario: Bot in the lobby list
- **WHEN** the host adds two bots in the lobby
- **THEN** every client shows two more players with a bot badge and localized bot names

#### Scenario: Host leaves a room with bots
- **WHEN** the host's grace period expires and only bots and one other human remain
- **THEN** the other human becomes host, never a bot

### Requirement: Bots follow the same rules as humans
Every bot action SHALL go through the same server checks as the equivalent human message:
movement sanity and collision, the seeker freeze, net wind-up, cooldown and swept volume, disguise
charges and overlap, cheese take tickets and carry limits, prank cooldowns. A bot action that would
be rejected for a human SHALL be rejected for the bot.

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

### Requirement: Bots only use information their role could see
A bot SHALL base its decisions only on the state a human client of the same role receives, further
limited to what a human would see on screen: a seeker bot sees a hider only inside its view cone,
within its view range and with line of sight, after its reaction time; a disguised hider looks like
a prop to it until it notices a flaw. Every simplification of this rule SHALL be listed in the
design document.

#### Scenario: Hider behind a wall
- **WHEN** a hider stands 3 m from a seeker bot on the other side of a wall
- **THEN** the seeker bot does not treat the hider as seen

#### Scenario: Hider behind the seeker bot
- **WHEN** a hider stands 2 m behind a seeker bot, outside its view cone
- **THEN** the seeker bot does not turn toward the hider because of that hider's position

#### Scenario: Disguised hider standing still
- **WHEN** a disguised hider stands still among real props and does not wobble while in view
- **THEN** the seeker bot does not treat it as a hider

#### Scenario: Seeker bot follows crumbs
- **WHEN** a carrier's crumb trail is inside the seeker bot's view
- **THEN** the seeker bot may follow the trail, as a human seeker could

### Requirement: Bot navigation uses the level data
Bots SHALL move along the navigation graph and pick hiding spots from the tagged hiding spots of
the level data. Every navigation edge SHALL be traversable with the shared movement rules by the
bodies allowed on it, and carriers SHALL not use edges that need a jump.

#### Scenario: Edge walk check
- **WHEN** the level data is loaded in tests
- **THEN** a simulated body of each allowed kind traverses every edge with the shared physics

#### Scenario: Stuck bot
- **WHEN** a bot makes no progress toward its next node for 1.5 s
- **THEN** it replans from its nearest node and does not keep pushing into the obstacle

### Requirement: Seeker bot behaviour
A seeker bot SHALL search hiding spots in an order based on spot exposure, distance and its memory
of spots already checked, SHALL chase and swing at hiders it sees, and SHALL react to clues a human
seeker could notice: crumb trails, a visible carrier, a missing cheese piece and ghost pranks.

#### Scenario: Searching a room
- **WHEN** the seeking phase starts and no hider is in view
- **THEN** the seeker bot visits hiding spots, checking each one, instead of standing still or walking randomly

#### Scenario: Chasing a seen mouse
- **WHEN** a seeker bot sees a mouse within reach range and angle
- **THEN** it swings at it, with the aim error of its difficulty

### Requirement: Mouse bot behaviour
During hiding, mouse bots SHALL each choose a different hiding spot and get there; they SHALL
crouch in low spots and MAY disguise next to matching props when they have a charge. During
seeking they SHALL stay still while unseen, flee along mouse routes when the seeker comes close,
and attempt cheese runs when the seeker has not been seen for a while.

#### Scenario: Spread out
- **WHEN** five mouse bots hide in one round
- **THEN** no two of them choose the same hiding spot

#### Scenario: Seeker approaches
- **WHEN** the seeker comes closer than a mouse bot's flee distance and keeps approaching with line of sight
- **THEN** the mouse bot runs to another hiding spot that is far from the seeker along the seeker's paths

#### Scenario: Cheese run
- **WHEN** the seeker has not been seen by a mouse bot for its calm time and a cheese piece is reachable
- **THEN** the mouse bot may take the piece and carry it to a mouse hole

### Requirement: Ghost bots
A caught bot SHALL become a ghost and MAY prank objects near the seeker, within the normal prank
cooldowns. A ghost bot SHALL not stay next to a hiding hider in a way that points at it.

#### Scenario: Caught bot pranks
- **WHEN** a mouse bot is caught and the round continues for another minute
- **THEN** the ghost bot pranks at most as often as the prank cooldowns allow

### Requirement: Bot difficulty
A room SHALL have one bot difficulty: easy, normal or hard. The difficulty SHALL change reaction
time, view range and view cone, aim error, search memory, disguise detection, hiding-spot quality,
flee distance and cheese boldness, using tunable shared constants.

#### Scenario: Easy seeker
- **WHEN** an easy seeker bot sees a mouse appear in view
- **THEN** it reacts later and aims worse than a hard seeker bot in the same situation

### Requirement: Bots never keep a room alive
Room emptiness, room expiry, host succession, grace periods and the all-offline rules SHALL count
humans only. When no human is connected, bots SHALL do nothing. When the last human's grace expires
during a round, the round SHALL end with no winner and the bots SHALL be removed.

#### Scenario: Solo player closes the tab
- **WHEN** the only human leaves a round against bots and does not return within the grace period
- **THEN** the bots stop acting, the round ends with no winner at the grace expiry, and the room expires as an empty room

#### Scenario: Solo player reloads the page
- **WHEN** the only human reloads the page during a round
- **THEN** the bots freeze while the human is disconnected and resume when the human rejoins

### Requirement: Bot cost limits
Bot logic SHALL run only inside the existing room tick during active phases with a human connected.
With 9 bots, bot logic SHALL take at most 3 ms median per tick in the Workers test runtime. Bots
SHALL cause no more storage writes than human players doing the same actions.

#### Scenario: Idle lobby with bots
- **WHEN** a lobby with 5 bots sits idle for 5 minutes
- **THEN** the room sends no snapshots and runs no bot logic

#### Scenario: Write count with bots
- **WHEN** a full round with one human and 9 bots is simulated in tests
- **THEN** the storage writes stay within the counts required for the same round with human players
