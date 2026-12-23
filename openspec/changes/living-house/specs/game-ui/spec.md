## ADDED Requirements

### Requirement: Background sound of the rooms
In a round each room of the house SHALL have a quiet background sound that depends only on where the listener is. It SHALL stay clearly
below steps and the other signals of the game, SHALL have no regular knocks, and SHALL follow the sound settings.

#### Scenario: From the stove to the casks
- **WHEN** a mouse walks from the boiler room into the vault
- **THEN** the rumble of the stove fades and the hollow air of the vault grows, without a jump

#### Scenario: A cat comes near
- **WHEN** a cat walks 5 m away from a mouse that sits in the garden
- **THEN** its steps are louder than the leaves

#### Scenario: Muted
- **WHEN** a player has muted the sound
- **THEN** nothing is heard
