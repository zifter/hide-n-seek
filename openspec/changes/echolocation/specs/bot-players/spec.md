## ADDED Requirements

### Requirement: Bots and the echo
A seeker bot SHALL call the echo by the same rules as a person and SHALL learn from it only what a person's client is sent: for a
disguised hider the blurred spot, never the true place or which object it is. Hider bots SHALL react only to a wave that they
would hear. When a seeker bot calls, how likely it swings at an object in a spot and how likely hider bots run SHALL depend on the difficulty.

#### Scenario: Bot cat goes to a spot
- **WHEN** the echo of a seeker bot shows it one blurred spot
- **THEN** it goes to the middle of the spot and may swing at any object inside it, a real one included

#### Scenario: Mouse bot was shown
- **WHEN** the wave went over a mouse bot in its own shape
- **THEN** it sometimes runs to another hiding place, more often on hard than on easy
