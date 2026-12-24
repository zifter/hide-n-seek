## ADDED Requirements

### Requirement: Bots in Infection
Bots SHALL play Infection by the same rules as people. A bot that has turned SHALL hunt. Several bot cats SHALL search different parts
of the house instead of following each other. A bot mouse SHALL flee from every cat it knows of, the nearest first.

#### Scenario: Three bot cats
- **WHEN** three bot cats search and none of them sees a mouse
- **THEN** they go to different places

#### Scenario: Between two cats
- **WHEN** a bot mouse sees a cat on each side
- **THEN** it does not run from one into the net of the other
