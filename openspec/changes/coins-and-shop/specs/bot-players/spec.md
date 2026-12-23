## ADDED Requirements

### Requirement: Bots use coins by the same rules
Bots SHALL earn coins, buy and use items through the same checks as humans, with prices, limits and
refunds alike. A bot SHALL decide from what it perceives and from its own purse only. A bot cat knows
of mice through a popper or a trap only what the seeker's client is sent, after its reaction time. A
mouse bot MAY go around a trap once it has had it in view for its reaction time.

#### Scenario: Bot cat with coins
- **WHEN** a bot expected to seek next has 5 coins on the results screen
- **THEN** it may reserve items worth at most 5 coins, and is refunded if it does not become the seeker

#### Scenario: Bot cat throws a popper
- **WHEN** a bot cat uses a popper
- **THEN** it chooses the place without knowing where unseen mice are

#### Scenario: Popper shows a mouse to a bot cat
- **WHEN** the popper of a bot cat shows a mouse behind a wall
- **THEN** the bot goes to look at that place after its reaction time, and gets no word of where the mouse goes after that

#### Scenario: Bot mouse sees a trap
- **WHEN** a mouse bot sees a trap on its way and there is another way that is little longer
- **THEN** it takes the other way
