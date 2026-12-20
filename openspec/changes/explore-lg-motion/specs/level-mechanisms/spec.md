# Spec Delta: level-mechanisms

## ADDED Requirements

### Requirement: Rotating and swinging parts
A turning platform SHALL carry its riders round without turning their camera, SHALL support a
rider anywhere on its deck at every angle, and SHALL keep a rider out of the seeker's reach for no
more than 4 seconds. A swinging platform SHALL move without rotating and SHALL never pinch a rider
against a wall. Anyone who steps off a turning platform SHALL have a way out.

#### Scenario: Riding the turntable
- **WHEN** a mouse stands on the turntable deck while it turns 90 degrees
- **THEN** the mouse is carried round on the deck, its camera keeps its direction, and the deck aligns with a walkway 3 seconds later

#### Scenario: Stepping off mid-turn
- **WHEN** a mouse steps off the deck while it turns
- **THEN** the mouse lands in the pit and walks out by the steps

### Requirement: Experimental mechanisms have static alternatives
A mechanism marked experimental SHALL be off unless its map turns it on, and the map SHALL be fully
playable with it off through a static alternative that reaches the same places.

#### Scenario: Motion off
- **WHEN** the goods yard is played with experimental motion off
- **THEN** a fixed bridge crosses the turntable pit and crate steps reach the shed loft
