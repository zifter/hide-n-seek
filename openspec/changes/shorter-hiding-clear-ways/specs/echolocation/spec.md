## ADDED Requirements

### Requirement: What the echo found fades
What an echo shows the seeker SHALL stay for 3 s from the moment the wave reached it, not 1 s: clear for the first second, then
fading smoothly to nothing. This holds for figures, for blurred spots and for their marks at the edge of the screen. A find SHALL
stay where the wave reached the hider and SHALL NOT follow it.

#### Scenario: A mouse that runs on
- **WHEN** the wave reaches a hider in its own shape and the hider runs away
- **THEN** its figure stays where it was reached, is clear for 1 s, then fades, and is gone after 3 s

#### Scenario: A mouse in disguise
- **WHEN** the wave reaches a disguised hider
- **THEN** its blurred spot fades in the same 3 s

### Requirement: The room keeps a find as long as the screen does
The room server SHALL keep what an echo found for the same 3 s, for a seeker that reconnects and for a seeker bot, and no longer.

#### Scenario: The seeker comes back late
- **WHEN** the seeker reconnects 3 s after the wave reached a hider
- **THEN** it is not sent that find again

#### Scenario: The seeker comes back at once
- **WHEN** the seeker's connection drops and is back 1 s after the wave reached a hider that the seeker was already shown
- **THEN** it still sees that find once, with one mark, and does not hear it again
