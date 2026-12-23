## ADDED Requirements

### Requirement: Bots use the net gun by the rules of everybody
A seeker bot SHALL buy and shoot the net gun with the coins, limits, reach and pause a person has, only at a hider it sees and has
followed for a moment. A hider bot SHALL know of a net only once it had it in view for its reaction time. How well seeker bots
aim and how often hider bots step aside SHALL depend on the difficulty.

#### Scenario: Seeker bot sees a hider run
- **WHEN** a seeker bot with a net gun chases a hider between 2.2 m and 7 m away with nothing solid between them
- **THEN** after a moment it shoots, and on Hard it aims at where the hider will be

#### Scenario: Hider bot sees the net come
- **WHEN** a net flies at a hider bot that is not in disguise
- **THEN** it may step aside to where it has room, more often on a harder level
