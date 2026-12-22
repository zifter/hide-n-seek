## ADDED Requirements

### Requirement: A searching seeker bot keeps moving
A seeker bot that searches SHALL stop at a hiding spot only for a short look, at most 1.5 seconds, and
SHALL go on looking to both sides while it walks to the next one. It SHALL not stop again for a spot that was
near and in its view during that look. Over whole rounds it SHALL stand still less than a third of the time.

#### Scenario: Two spots side by side
- **WHEN** a seeker bot has looked at a spot and a second one was in view next to it
- **THEN** it walks on to another place

#### Scenario: Whole rounds
- **WHEN** 12 rounds with bot mice are simulated on each difficulty
- **THEN** the seeker bot stands still less than a third of the seeking time on each
