## ADDED Requirements

### Requirement: Marks over the scene do not cover each other
Marks of every kind SHALL NOT cover each other, the touch buttons, the resting stick, the lines of the HUD or the notch.
The nearest SHALL be placed first and lie on top; a mark that finds no room SHALL NOT be drawn. A mark of the echo, of
cheese, of a mouse hole and of the cage SHALL show whether its place is at least 0.6 m higher or lower than the player,
and SHALL NOT tell more about the place than that.

#### Scenario: Five finds of one echo on the same side
- **WHEN** the echo finds mice 3, 6, 8, 9 and 12 m away, all out of view on one side
- **THEN** each has its own mark with its distance, and the one of 3 m is where the side is

#### Scenario: A low phone screen
- **WHEN** marks are shown on a screen of 800 x 300 px
- **THEN** none of them touches a button

#### Scenario: Cheese on another floor
- **WHEN** a piece lies one floor above a mouse
- **THEN** its mark has an arrow that points up

### Requirement: The lines of a round stay apart
News, the timer with its line, the lines of a moment, the card with the role and the key hints SHALL NOT lie on each
other, in both languages, and SHALL leave the player's own mouse in view. News that come while a card is shown SHALL be
shown after it for their whole time.

#### Scenario: An evening round begins
- **WHEN** a mouse gets its card at the start of an evening round
- **THEN** the line about the cords comes after the card, in its own column beside the timer

#### Scenario: Caught in the first seconds
- **WHEN** a mouse is caught while "The cat is looking" is shown
- **THEN** "You're in the net" takes its place

### Requirement: A second item is seen
When the cat has more than one kind of item, the touch button SHALL show the other one and that a slide changes it. The
first time on a device, a line SHALL say how to change, by touch or with keys, until it was done or 8 seconds have passed.

#### Scenario: A mousetrap and a net gun on a phone
- **WHEN** seeking starts for a cat that owns both for the first time
- **THEN** the button shows both and a line says to slide a finger over it
