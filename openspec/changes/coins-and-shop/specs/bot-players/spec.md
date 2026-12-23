## ADDED Requirements

### Requirement: Bots use coins by the same rules
Bots SHALL earn coins, buy and use items through the same checks as humans, with prices, limits and
refunds alike. A bot SHALL decide from what it perceives and from its own purse only. A mouse bot MAY
go around a trap it has seen.

#### Scenario: Bot cat with coins
- **WHEN** a bot expected to seek next has 5 coins on the results screen
- **THEN** it may reserve items worth at most 5 coins, and is refunded if it does not become the seeker

#### Scenario: Bot cat throws a popper
- **WHEN** a bot cat uses a popper
- **THEN** it chooses the place without knowing where unseen mice are
