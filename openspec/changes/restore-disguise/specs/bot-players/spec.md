## ADDED Requirements

### Requirement: Hider bots disguise themselves
A hider bot SHALL disguise itself only at its hiding spot, with a charge, an allowed object near and no
seeker close by, and SHALL return to mouse form before it runs. How often it does SHALL depend on the
difficulty.

#### Scenario: The cat comes too near
- **WHEN** a disguised hider bot sees the seeker come nearer than its nerve allows
- **THEN** it returns to mouse form and only then runs

### Requirement: Seeker bots suspect only what gave itself away
A seeker bot SHALL suspect an object only
for what it perceived: the object moved, wobbled or showed its tail in view, or it stands where a hider the
bot was watching disappeared. One swing that catches nothing SHALL end the suspicion for a while. How much it
notices SHALL depend on the difficulty.

#### Scenario: A real mug
- **WHEN** a seeker bot swings at an object and nothing is caught
- **THEN** it goes on searching and leaves that object alone for a while

#### Scenario: Turning into a book in front of the cat
- **WHEN** a hider turns into a book while a seeker bot watches it
- **THEN** the bot may go for the book, because it saw the hider vanish there

#### Scenario: A still disguise behind the cat's back
- **WHEN** a hider changed shape out of the bot's view and nothing gives it away while in view
- **THEN** the bot does not treat it differently from a real object
