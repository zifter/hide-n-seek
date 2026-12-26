## ADDED Requirements

### Requirement: One person alone is waited for
A started round of one person with bots SHALL wait up to 2 minutes for that person to be ready, instead of 10 seconds.
When somebody else joins meanwhile, it SHALL begin at the latest 10 seconds after that. The hiding time SHALL be whole
when the round begins. When the last person is gone for good while a start waits, the start SHALL end with them.

#### Scenario: The phone is turned after a while
- **WHEN** a person alone starts a round with the phone upright and turns it 30 seconds later
- **THEN** the round begins at that moment with 15 seconds to hide

#### Scenario: The map does not come
- **WHEN** the phone is not upright and the map has not loaded after 10 seconds
- **THEN** the round begins

#### Scenario: The person leaves while the round waits
- **WHEN** the only person is gone for good before the round began, and somebody opens the room later
- **THEN** they find an ordinary lobby and no round starts by itself
