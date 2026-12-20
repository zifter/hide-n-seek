# game-ui Specification

## Purpose

Gives Nooks one calm, clear interface that takes its look from the game's own art, with no theme
on top of the game, on phones and desktops, for every screen, round phase and transition.

## Requirements

### Requirement: One visual language from the game's art
Every screen, overlay and HUD element SHALL use one shared set of design tokens (colors, type,
shapes, motion) taken from the game's own art: warm ink surfaces, cream text, one cheese accent,
ginger for the cat and brick for danger; flat panels and rows with small corners and thin lines;
one OFL typeface shipped as Latin and Cyrillic subsets with a system fallback; and one icon set
drawn in the repository in the low-poly geometry of the models.

#### Scenario: Consistent look
- **WHEN** a player goes from the title screen through the lobby, a round and the results
- **THEN** every screen uses the same palette, typeface, flat panels, rows and icon set

#### Scenario: Player color
- **WHEN** a player picks the blue color on the join form
- **THEN** the player card shows a blue dot, and the same color marks the player in the lobby and results

### Requirement: No theme and no generic look
The interface SHALL NOT frame the game as a show or any other story, and SHALL NOT use pill
buttons, slanted panels, thick outlines, uppercase headlines, mascots or stock icons.

#### Scenario: Plain words of the game
- **WHEN** a player reads the title, the lobby, the HUD and the results
- **THEN** the texts speak of rooms, rounds, players, the cat and the mice in sentence case, with no studio, episode or broadcast words

### Requirement: Screen flow
The title screen SHALL offer "Play solo" (when the server has bots) and "Play with friends".
"Play with friends" SHALL offer creating a room and joining by a 4-letter code. Opening a room link
SHALL go straight to the join form of that room. The browser Back button SHALL close the top
overlay first, then return to the previous menu screen, and inside a room SHALL ask before leaving.

#### Scenario: Join by code
- **WHEN** a player taps "Play with friends", types a valid code of an existing room and confirms
- **THEN** the join form of that room opens

#### Scenario: Paste a link into the code field
- **WHEN** a player pastes a full room link into the code field
- **THEN** the four letters of the code are filled in

#### Scenario: Bad code
- **WHEN** a player types a letter that is not in the room code alphabet
- **THEN** the letter is rejected with a short shake and the hint that a code is four letters

#### Scenario: Back inside a room
- **WHEN** a player in a round presses the browser Back button
- **THEN** a confirmation to leave the room is shown and the round keeps running

#### Scenario: No bots on the server
- **WHEN** the server reports that bots are unavailable
- **THEN** the title screen shows only "Play with friends" as the primary action

### Requirement: Join form with name and color
The join form SHALL show the room code, the number of players, a name field, the 12 player colors
as swatches and a contestant card preview in the chosen color. It SHALL lock exactly the colors
the room lookup reports as taken and SHALL need no bot or owner data. When a round is running the
form SHALL say that the player will watch until the next round.

#### Scenario: Color taken meanwhile
- **WHEN** a player submits a color that another player took a moment earlier
- **THEN** the form stays open, marks that color as taken, selects a free one and says so

#### Scenario: Small phone
- **WHEN** the join form opens on a 360-pixel-wide phone
- **THEN** all 12 swatches fit without horizontal scrolling and each is at least 48 pixels wide

### Requirement: Lobby
The lobby SHALL show the room code in large letters, a copy-link button that confirms the copy, a
share button where the device supports sharing, and the player list with each player's color,
name and markers (you, host, bot, offline, leader). The host SHALL see the start button with the
reason when it is disabled and the host room controls; other players SHALL see that the host will
start. Art loading progress SHALL be visible in the lobby.

#### Scenario: Host alone
- **WHEN** the host is the only player in the lobby
- **THEN** the start button is disabled with the text that at least 2 players are needed, and adding bots is offered

#### Scenario: Copy link
- **WHEN** the host taps "Copy link"
- **THEN** the room link is copied and the button says it was copied for 2 seconds

### Requirement: Host room controls
The host SHALL see the same room controls in the lobby and on the results screen: the number of
bots within capacity, the bot difficulty and who seeks, as defined by solo play. Adding bots SHALL
be disabled with a reason while human reservations exist. Other players SHALL not see the controls.

#### Scenario: Host on the results screen
- **WHEN** the round ends and the host opens the results
- **THEN** the host can change the number of bots and who seeks before pressing "Next round"

#### Scenario: Reservations pending
- **WHEN** a human waits for a bot's place after the round
- **THEN** the host's add-bot control is disabled with the text that waiting players come first

### Requirement: Joining a room full of bots
A join that the server rejects as full, for any reason, SHALL show the "room is full" message. A
join that replaces a bot SHALL need no special form: the lobby shows the existing leave and join
notices, and a join during a round shows the restricted spectator view.

#### Scenario: Too many waiting
- **WHEN** 3 humans already wait for bot places and a fifth human tries to join
- **THEN** the "room is full" message is shown

#### Scenario: Full room in the lobby
- **WHEN** a human joins a lobby with 2 humans and 8 bots
- **THEN** the lobby shows the newest bot leaving and the new human joining

### Requirement: Host migration in the interface
When the host changes, the host controls and the start and next-round buttons SHALL move to the new
host at the next room state, open host menus on the old host's screen SHALL close, and every
player SHALL see who the host is now.

#### Scenario: Host leaves on the results screen
- **WHEN** the host's grace period expires while the results are shown
- **THEN** the earliest-joined connected player sees "Next round" and the host controls, and the others see the new host named

### Requirement: Role reveal
At the start of every round each player SHALL see who they are (cat or mouse) with the role emblem, a
one-line goal and the main controls for their current input device. The reveal SHALL last at most
1.6 seconds, SHALL be dismissable by any key, click or tap, and SHALL NOT block movement.

#### Scenario: Mouse on a phone
- **WHEN** a round starts and a phone player is a mouse
- **THEN** a plate "You’re a mouse" shows the goal and the touch icons for the mask, cheese and jump, and the player can already move

#### Scenario: Dismiss early
- **WHEN** a desktop player presses any key while the reveal shows
- **THEN** the reveal closes at once and the key press is not lost for movement

### Requirement: Hiding phase screens
During hiding, mice SHALL see a countdown and a line when the cat starts looking. The cat SHALL see
a dark screen with the countdown and the seeker shop, and a "Go" line when the kitchen appears at
the start of seeking.

#### Scenario: Cat wakes up
- **WHEN** the hiding countdown reaches zero
- **THEN** mice see "The cat is looking" and the cat's dark screen gives way to the kitchen with "Go"

### Requirement: Mouse HUD
During seeking a mouse SHALL see the time left, the mice left (caught ones marked), cheese
delivered out of 3, their coins, their disguise state (charges, time to the next charge, or the
remaining disguise time and a way back), cheese take progress and carrying state, and a trap hold
when caught in a mousetrap. Each state SHALL use an icon and a number, not text alone.

#### Scenario: Disguise charge refills
- **WHEN** a mouse has no disguise charge
- **THEN** the disguise control shows a ring filling toward the next charge and the seconds left

#### Scenario: Disguised
- **WHEN** a mouse turns into a mug
- **THEN** the disguise control changes to "back to mouse" with a draining ring for the remaining disguise time

#### Scenario: Carrying cheese
- **WHEN** a mouse picks up cheese
- **THEN** the HUD shows that the mouse carries cheese and hints to bring it to a mouse hole

### Requirement: Cat HUD
During seeking the cat SHALL see a net reticle that shows wind-up and cooldown, the time left, the
mice left, cheese delivered with a warning at 2 of 3, coins, and the bought items with counts and
how to use and switch them.

#### Scenario: Net cooldown
- **WHEN** the cat swings the net
- **THEN** the reticle shows the cooldown and returns to ready when the net can swing again

### Requirement: Ghost HUD
A ghost SHALL see that they are a ghost, the prank cooldown, the round time, mice left and cheese,
and on touch the up, down and prank controls.

#### Scenario: Prank cooldown
- **WHEN** a ghost pranks
- **THEN** the prank control shows a ring until the next prank is allowed

### Requirement: Touch controls per role
On touch devices the round SHALL show a floating joystick in the left part of the screen, camera
turning by dragging on the right, a pause button, and a cluster of icon buttons with short labels
on the right: for the mouse disguise, cheese and jump; for the cat net, jump and the item button
above the net; for the ghost prank, up and down. There SHALL be no crouch button.

#### Scenario: Mouse controls on a phone
- **WHEN** a mouse plays on a phone in landscape
- **THEN** the buttons are disguise, cheese and jump with icons and labels, and no crouch button exists

### Requirement: Touch target sizes and safe areas
Every touch target SHALL be at least 48 by 48 CSS pixels and the main action of each role at least
76, all inside the safe area. No HUD element SHALL overlap the joystick or button zones.

#### Scenario: Notched phone
- **WHEN** the round runs on a phone with a notch on the left in landscape
- **THEN** the joystick zone and the top-left HUD start inside the safe area

#### Scenario: Small phone
- **WHEN** a cat plays on a 640 by 360 pixel phone screen
- **THEN** the net button is 80 pixels wide and no HUD element covers any button

### Requirement: Catch and ghost moments
When the cat catches mice, every player still in play SHALL see a short line under the timer naming
everyone caught by that swing, how many mice are left and whether it was with cheese, without
points, and the mice pips SHALL drop. The caught player, who has no mouse body from the
catch on, SHALL see a freeze of at most 0.3 seconds, a replay and then the ghost view; ghost
controls SHALL be live within 1.6 seconds of the catch, and a tap SHALL make them live at once.

#### Scenario: The cat's catch
- **WHEN** the cat catches a mouse
- **THEN** the cat also sees a short aim mark at the center of the screen

#### Scenario: Caught mouse becomes a ghost
- **WHEN** a mouse is caught and the round goes on
- **THEN** the mouse sees the freeze, the replay and then the ghost view with ghost controls within 1.6 seconds

#### Scenario: Two mice in one swing
- **WHEN** one swing catches Pugovka and Max, and Max carried cheese
- **THEN** the line names both and says the catch was with cheese, no points are shown, and two mice pips go hollow

#### Scenario: Catches overlap
- **WHEN** a second swing catches another mouse while the first line is still showing
- **THEN** the same line shows the merged names

#### Scenario: Catch with cheese
- **WHEN** the server marks a catch as one with cheese because the mouse dropped a piece a moment earlier
- **THEN** the line says the mouse was caught with cheese and does not claim that a piece just fell

### Requirement: Catch replay from local data
The catch replay SHALL be built only from what this client rendered for its current seat and round,
under the permissions it had then, before results arrived, without interpolating across gaps in
the data (detected from the received snapshots, not the resampled frames) and with disguised
hiders shown as rendered. It SHALL use no extra server data or
messages, and SHALL be cleared on rejoin, seat change, round start and when the role ends.

#### Scenario: Cat keeps playing
- **WHEN** the cat catches a mouse and the round goes on
- **THEN** the cat sees the catch line and the aim mark only, and keeps full control with no replay

#### Scenario: Restricted spectator at the round end
- **WHEN** the last catch ends the round and a late joiner watched it
- **THEN** the late joiner sees the round-end line without a replay (owner decision)

#### Scenario: Disguised mouse in a replay
- **WHEN** the replay shows a mouse that was disguised as a mug at that moment
- **THEN** the replay shows the mug, never the mouse underneath

#### Scenario: Former spectator
- **WHEN** a late joiner who watched a round plays the next round and is caught
- **THEN** the replay contains only samples from the new round

### Requirement: Round end timing
The results SHALL open at most 1.6 seconds after the round ends, or at once on a tap. A final
moment replay SHALL play under the round-end banner within that time only when this client has
data for the deciding catch or delivery.

#### Scenario: Last catch during a freeze
- **WHEN** the catch that ends the round is the caught player's own catch
- **THEN** the freeze finishes, a shorter darkening and a shortened replay follow, and the results still open within 1.6 seconds of the round end

#### Scenario: Cheese victory replay
- **WHEN** the third piece is delivered and this client rendered the courier
- **THEN** the banner plays over the delivery replay and the results open within 1.6 seconds

### Requirement: Results take precedence over phase moments
When the round ends, the round end and results SHALL replace any phase moment in progress. A catch
that ends the round SHALL NOT open the ghost view: the caught player goes from the freeze straight
to the round end and results.

#### Scenario: Last mouse caught
- **WHEN** the cat catches the last mouse in play
- **THEN** that mouse sees the freeze and then the round end banner and results, never the ghost view or the ghost panel

#### Scenario: Results during a reveal
- **WHEN** the round ends while a banner or reveal is still showing
- **THEN** it is ended at once and the round end banner and results follow

### Requirement: Round end and results
When a round ends every player SHALL see a short banner for the outcome (cat wins, mice win,
cheese victory, all mice left, the cat left, round interrupted), then the results: their own
round total first, all players with role, status and time, cheese, round points and totals, and
the leader. Points SHALL be shown as the totals the server sends, without a made-up breakdown.
Participation coins SHALL be shown only to players who earned them.

#### Scenario: Results on a phone
- **WHEN** the results open on a phone
- **THEN** the scoreboard, the awards and the shop are three tabs, and the primary button is in reach of the thumb

#### Scenario: Interrupted round
- **WHEN** a round ends as interrupted after a server restart
- **THEN** the results say the round was interrupted, show no points and no coins

#### Scenario: Forfeited mouse and late spectator
- **WHEN** a mouse forfeited and a late joiner watched the round
- **THEN** neither sees a participation coin chip, and the spectator is listed apart without points

### Requirement: Trophy ceremony
The results SHALL show up to 3 awards computed by one shared rule set from the round results, the
same on every client: praise before teasing, at most one teasing award per player, none for
restricted spectators or forfeits. Awards that need statistics or measured times the results do not
contain, or that are marked partial, SHALL not be given.

#### Scenario: Cheese victory
- **WHEN** Sasha delivered 2 pieces and Max was the first caught
- **THEN** every client shows "Cheese Tycoon" for Sasha and "First in the Net" for Max

#### Scenario: Early win
- **WHEN** the mice win by cheese 60 seconds into a 150-second seeking phase and the cat caught nobody
- **THEN** "Retired Cat" is given only from the measured 60 seconds, and is not given when the measured time is missing

#### Scenario: Old results without statistics
- **WHEN** the results carry no per-player statistics
- **THEN** no "Most Useless Ghost", "Slipper Master" or "Butterfingers" award appears

### Requirement: Results buttons
The host SHALL see "Next round", "Back to lobby" and the host room controls on the results screen;
other players SHALL see that the host decides; in solo the player SHALL see "Next round" and
"Change settings".

#### Scenario: Guest on results
- **WHEN** a non-host player sees the results
- **THEN** no next-round button and no host controls are shown, only that the host decides

### Requirement: Shop between rounds
The shop SHALL show the coins, who the player is shopping for, every item for that role with
icon, effect, price (marked when the leader pays more), owned count and limit, the cat's per-round
cap, and reserved items. A disabled buy button SHALL say why.

#### Scenario: Not enough coins
- **WHEN** a player with 3 coins looks at a 5-coin item
- **THEN** its buy button is disabled with the text that coins are not enough

### Requirement: Settings
Settings SHALL be reachable from the title screen and from pause and SHALL include graphics
quality (Auto by default, Low, Medium, High), sound volume and mute, haptics (on by default, hidden where the device cannot vibrate), look sensitivity for the
current input and invert vertical look, language, and reduce motion (follow the system, on, off).
Changes SHALL apply at once and be remembered in the browser. There SHALL be no crouch option.

#### Scenario: Mute
- **WHEN** a player mutes sound in settings and reloads the page
- **THEN** no interface sound plays

#### Scenario: Haptics off
- **WHEN** a phone player turns haptics off and is caught
- **THEN** the phone does not vibrate

### Requirement: Pause
Pause SHALL say that the round keeps running and show the live time, and offer resume, settings,
the controls of the current role, and leaving the room with a confirmation. On a role or phase
change all held input SHALL be cleared; pause SHALL stay open through hiding to seeking and caught
to ghost with the controls of the new role, and SHALL close when the round ends.

#### Scenario: Leave from pause
- **WHEN** a player chooses to leave the room in pause
- **THEN** the game asks for confirmation and the round keeps running while it asks

#### Scenario: Phase change while paused
- **WHEN** a mouse holds forward, opens pause, and seeking starts and the mouse is caught before resuming
- **THEN** after resume the ghost does not move until a key is pressed again, and pause showed the ghost controls

### Requirement: Restricted spectator interface
A late joiner during a round SHALL see only what the restricted view carries: the timer, the
seeker, the delivery count and the scoreboard, with a note that they play from the next round. No
hider data, no role reveal and no feed lines about carriers SHALL appear.

#### Scenario: Late joiner
- **WHEN** a player joins during seeking
- **THEN** they see the timer, the scoreboard and "you play from the next round", and no mice-left heads with colors

### Requirement: Connection and error states
Reconnecting SHALL show a small non-blocking notice while the game stays visible. Blocking states
(game open in another tab, new version, room closed, connection lost, room not found, room full,
too many rooms created, bots unavailable) SHALL each show one clear message with the action that
resolves it.

#### Scenario: Another tab
- **WHEN** the game is opened in another tab with the same seat
- **THEN** this tab shows that the game is open elsewhere with a "Play here" button

### Requirement: Rejoin and expired seats
A page reload that still holds a valid token SHALL return to the room without the join form and
without replaying the role reveal of a running round. When the token has expired, the join form
SHALL open with a note that the seat was released and the last name and color filled in.

#### Scenario: Reload during seeking
- **WHEN** a mouse reloads the page during seeking within the grace period
- **THEN** a short "returning" card is followed by the mouse HUD of the same round, with no join form and no reveal

#### Scenario: Expired seat
- **WHEN** a player returns to the room link after the grace period
- **THEN** the join form opens with the note and the previous name and color

### Requirement: Loading
The page SHALL show a styled splash before the scripts run. Art loading SHALL show progress where
it starts: the solo setup, the join form opened by a direct link, and the lobby. A retry SHALL be
shown as such, a final failure SHALL say the game continues with simple boxes without blocking
play, and a round that starts first SHALL show a small progress notice.

#### Scenario: Slow network
- **WHEN** a player opens the game on a slow connection
- **THEN** a styled splash with the game's name appears before the title screen is ready

#### Scenario: Direct link with a failing download
- **WHEN** a player opens a room link and the art download fails three times
- **THEN** the join form showed the progress and each retry, then says the game uses simple boxes, and joining still works

### Requirement: Animated transitions
Screen changes and round phase changes SHALL be animated: screen transitions at most 240 ms and
phase moments at most 1.6 seconds, using only fading and short movements of at most 8 px, with no
overshoot, skew, rotation, shaking or looping. Any
transition SHALL be interruptible: a new navigation ends running transitions at once in their
final state. Transitions SHALL NOT block input except the caught moment.

#### Scenario: Double tap during a transition
- **WHEN** a player taps "Play with friends" and then "Back" during the transition
- **THEN** the title screen is shown with no leftover parts of the other screen

### Requirement: Reduced motion
When the system or the game setting asks for reduced motion, transitions SHALL be crossfades of at
most 150 ms without movement, shaking, pulsing or counting up. Vibration is controlled only by
the haptics setting.

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion and a round ends
- **THEN** the outcome line and results appear with short crossfades only

### Requirement: Debug overlays behind a flag
The FPS line, the graphics statistics line and their settings SHALL be hidden unless the debug
flag is on (a URL parameter remembered for the tab, or a development build), even if an earlier
saved setting asked for them.

#### Scenario: Old setting
- **WHEN** a player who had "Show graphics stats" saved opens the game without the debug flag
- **THEN** no statistics line and no developer settings are shown

#### Scenario: Debug flag
- **WHEN** a tester opens the game with the debug parameter
- **THEN** the developer settings with FPS and graphics statistics are available for that tab

### Requirement: Responsive layout
Menus SHALL work on phones in portrait and landscape, tablets and desktops, with content inside the
safe areas. Rounds on phones SHALL be played in landscape with a rotate hint in portrait. Long
names and the longer of the two languages SHALL never overflow buttons, marks or rows.

#### Scenario: Long name
- **WHEN** a player's name has 16 wide letters
- **THEN** it is shortened with an ellipsis in HUD lines and lists without moving other elements

### Requirement: Accessible interface
Text SHALL have a contrast of at least 4.5:1 against its background, including text over the 3D
view. Menus SHALL be fully usable with the keyboard with a visible focus. State SHALL never be shown
by color alone. Notices SHALL be announced politely to screen readers.

#### Scenario: Keyboard only
- **WHEN** a desktop player uses only Tab, Enter and Esc
- **THEN** they can create a room, join, change settings and start a round

### Requirement: Interface sound cues
The interface SHALL play short synthesized cues for taps, countdown ticks, the start of seeking,
catches, cheese and round end, at the volume set in settings, starting only after the player's
first interaction. Every cue SHALL accompany something also shown on screen.

#### Scenario: Last seconds of hiding
- **WHEN** the hiding countdown shows the last 5 seconds with sound on
- **THEN** a tick sounds once per second

### Requirement: Interface performance budget
The interface code SHALL be built into its own script chunk of at most 30 KB compressed, the style
sheet at most 10 KB, the HTML with the splash at most 3.5 KB, the title stills at most 130 KB and
the font files at most 44 KB, enforced by the size check in CI. On the reference phone the HUD SHALL cost at most
0.5 ms and a phase moment at most 1.0 ms of interface work per frame median, with at most 16
animated elements at once during a round.

#### Scenario: Bundle check
- **WHEN** CI runs the download size check
- **THEN** it fails if the interface chunk, the style sheet, the HTML, the title stills or fonts exceed their limits

#### Scenario: Catch on a phone
- **WHEN** a catch line with the aim mark plays on the reference phone during a round
- **THEN** the interface adds at most 1.0 ms per frame median and no frame over 50 ms

#### Scenario: Measuring on a phone
- **WHEN** a tester opens a production build with the debug flag on the reference phone
- **THEN** the HUD time and DOM writes are readable from the debug probe, which does not exist without the flag
