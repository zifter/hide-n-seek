# Spec Delta: player-controls

## ADDED Requirements

### Requirement: Use control for mechanisms
When a walking player is within reach of a lever, a call plate or a cage panel, the game SHALL
offer a use control: its own key on a keyboard, separate from the net and cheese key, and on touch
a button of at least 56 px that never replaces another role button. Standing on a call plate SHALL
call once, and the plate SHALL call again only after the player has stepped off.

#### Scenario: Calling the lift on a phone
- **WHEN** a phone player stands on a landing plate without pressing anything
- **THEN** the lift is called once, and both thumbs stay on the joystick and the camera

#### Scenario: Use while carrying cheese
- **WHEN** a hider carrying cheese stands at the cage panel
- **THEN** the use control and the cheese control are both available, in separate places
