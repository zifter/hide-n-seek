# Spec Delta

## Purpose

Gives Nooks one cozy, cute and clear interface, matching the house and its characters, on phones
and desktops, for every screen, round phase and transition.

## ADDED Requirements

### Requirement: One cozy visual style
Every screen, overlay and HUD element SHALL use one shared set of design tokens (colors, type,
radii, shadows, motion) and one icon and mascot set that matches the game's characters: mice in
scarves of the player's color, a ginger cat in a nightcap with a butterfly net, and a ghost mouse.
The interface SHALL ship no web fonts, and icons and mascots SHALL be drawn in the repository
under the project license.

#### Scenario: Consistent look
- **WHEN** a player goes from the title screen through the lobby, a round and the results
- **THEN** every screen uses the same colors, button shapes, card style and icon set

#### Scenario: Player color on the mascot
- **WHEN** a player picks the blue scarf on the join form
- **THEN** the mouse mascot on that form wears a blue scarf, and the same color marks the player in the lobby and results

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

### Requirement: Join form with name and scarf color
The join form SHALL show the room code, the number of players, a name field, the 12 player colors
as scarf swatches with taken colors disabled, and a live mouse preview in the chosen color. When a
round is running it SHALL say that the player will watch until the next round.

#### Scenario: Color taken meanwhile
- **WHEN** a player submits a color that another player took a moment earlier
- **THEN** the form stays open, marks that color as taken, selects a free one and says so

### Requirement: Lobby
The lobby SHALL show the room code in large letters, a copy-link button that confirms the copy, a
share button where the device supports sharing, and the player list with each player's color,
name and markers (you, host, bot, offline, leader). The host SHALL see the start button with the
reason when it is disabled and the bot controls of solo play; other players SHALL see that the
host will start. Art loading progress SHALL be visible in the lobby.

#### Scenario: Host alone
- **WHEN** the host is the only player in the lobby
- **THEN** the start button is disabled with the text that at least 2 players are needed, and adding bots is offered

#### Scenario: Copy link
- **WHEN** the host taps "Copy link"
- **THEN** the room link is copied and the button says it was copied for 2 seconds

### Requirement: Role reveal
At the start of every round each player SHALL see who they are (cat or mouse) with the mascot, a
one-line goal and the main controls for their current input device. The reveal SHALL last at most
1.6 seconds, SHALL be dismissable by any key, click or tap, and SHALL NOT block movement.

#### Scenario: Mouse on a phone
- **WHEN** a round starts and a phone player is a mouse
- **THEN** a card "You are a mouse!" shows the goal and the touch icons for disguise, cheese and jump, and the player can already move

#### Scenario: Dismiss early
- **WHEN** a desktop player presses any key while the reveal shows
- **THEN** the reveal closes at once and the key press is not lost for movement

### Requirement: Hiding phase screens
During hiding, mice SHALL see a countdown that marks the last 5 seconds and a banner when the cat
wakes up. The cat SHALL see a night "nap" screen with the sleeping cat, the countdown and the
seeker shop, and a "Seek!" banner when seeking starts.

#### Scenario: Cat wakes up
- **WHEN** the hiding countdown reaches zero
- **THEN** mice see "The cat woke up!" and the cat's nap screen opens into the kitchen with "Seek!"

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
- **THEN** the net button is at least 76 pixels wide and no HUD pill covers any button

### Requirement: Catch and ghost moments
When the cat catches a mouse, the cat SHALL see a short confirmation with the mouse's name and the
points, and every player SHALL see the mice-left count drop and a notice. The caught player SHALL
see a short "caught" moment that turns into the ghost view with an explanation of what ghosts do.
The caught moment SHALL stop the player's input for at most 0.7 seconds and SHALL hand over to
ghost controls within 1.6 seconds; a tap SHALL skip it.

#### Scenario: Caught mouse becomes a ghost
- **WHEN** a mouse is caught
- **THEN** the mouse sees the caught moment and then the ghost view with ghost controls within 1.6 seconds

#### Scenario: Seeker sees the catch
- **WHEN** the cat catches Pugovka
- **THEN** the cat sees "Pugovka is in the net! +3" and the mice-left count drops by one

### Requirement: Round end and results
When a round ends every player SHALL see a short banner with the outcome (cat wins, mice win,
cheese victory, no winner), followed by the results: the player's own points first with how they
were earned, all players with role, status and time, cheese, round points and totals, the leader,
and participation coins. The host SHALL see "Next round" and "Back to lobby"; other players SHALL
see that the host decides; in solo, "Next round" and "Change settings".

#### Scenario: Results on a phone
- **WHEN** the results open on a phone
- **THEN** results and shop are two tabs, and the primary button is in reach of the thumb

### Requirement: Shop between rounds
The shop SHALL show the coins, who the player is shopping for, every item for that role with
icon, effect, price (marked when the leader pays more), owned count and limit, the cat's per-round
cap, and reserved items. A disabled buy button SHALL say why.

#### Scenario: Not enough coins
- **WHEN** a player with 3 coins looks at a 5-coin item
- **THEN** its buy button is disabled with the text that coins are not enough

### Requirement: Settings
Settings SHALL be reachable from the title screen and from pause and SHALL include graphics
quality (Auto by default, Low, Medium, High), sound volume and mute, look sensitivity for the
current input and invert vertical look, language, and reduce motion (follow the system, on, off).
Changes SHALL apply at once and be remembered in the browser. There SHALL be no crouch option.

#### Scenario: Mute
- **WHEN** a player mutes sound in settings and reloads the page
- **THEN** no interface sound plays

### Requirement: Pause
Pause SHALL say that the round keeps running and show the live time, and offer resume, settings,
the controls of the current role, and leaving the room with a confirmation.

#### Scenario: Leave from pause
- **WHEN** a player chooses to leave the room in pause
- **THEN** the game asks for confirmation and the round keeps running while it asks

### Requirement: Connection and error states
Reconnecting SHALL show a small non-blocking notice while the game stays visible. Blocking states
(game open in another tab, new version, room closed, connection lost, room not found, room full,
too many rooms created, bots unavailable) SHALL each show one clear message with the action that
resolves it.

#### Scenario: Another tab
- **WHEN** the game is opened in another tab with the same seat
- **THEN** this tab shows that the game is open elsewhere with a "Play here" button

### Requirement: Loading
The page SHALL show a styled splash before the scripts run. Art loading SHALL show progress where
the player waits (solo setup, lobby), and a round that starts before the art is ready SHALL show a
small progress notice over the simplified view without delaying the round.

#### Scenario: Slow network
- **WHEN** a player opens the game on a slow connection
- **THEN** a styled splash with the game's name appears before the title screen is ready

### Requirement: Animated transitions
Screen changes and round phase changes SHALL be animated: screen transitions at most 240 ms and
phase moments at most 1.6 seconds, using only movement, scaling, fading and clipping. Any
transition SHALL be interruptible: a new navigation ends running transitions at once in their
final state. Transitions SHALL NOT block input except the caught moment.

#### Scenario: Double tap during a transition
- **WHEN** a player taps "Play with friends" and then "Back" during the transition
- **THEN** the title screen is shown with no leftover parts of the other screen

### Requirement: Reduced motion
When the system or the game setting asks for reduced motion, transitions SHALL be crossfades of at
most 150 ms without movement, shaking, pulsing, counting up or vibration.

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion and a round ends
- **THEN** the outcome banner and results appear with short crossfades only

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
names and the longer of the two languages SHALL never overflow buttons, pills or rows.

#### Scenario: Long name
- **WHEN** a player's name has 16 wide letters
- **THEN** it is shortened with an ellipsis in HUD pills and lists without moving other elements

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
The interface SHALL add at most 30 KB of compressed script and keep its style sheet at most 10 KB
compressed, with no fonts. During a round the HUD SHALL cost at most 0.5 ms per frame median on the
reference phone and make at most 30 DOM changes per second without input.

#### Scenario: Bundle check
- **WHEN** CI runs the download size check
- **THEN** the interface stays within its script, style sheet and font budgets
