# Spec Delta: player-controls

## ADDED Requirements

### Requirement: Use control for levers and call plates
When a walking player is within 0.8 m of a lever or a call plate, the game SHALL show a «Use»
control (the E key on a keyboard, a button of at least 48 px on touch). Standing on a call plate
for half a second SHALL call the lift without the control. Riding a mechanism SHALL need no
control at all.

#### Scenario: Calling the lift on a phone
- **WHEN** a phone player stands on the lift's call plate without pressing anything
- **THEN** the lift is called after half a second, and both thumbs stay on the joystick and the camera

#### Scenario: The trapdoor lever on a phone
- **WHEN** a hider on a phone walks up to the trapdoor lever
- **THEN** a «Use» button appears, and tapping it pulls the lever

### Requirement: Mobile performance with mechanisms
The mobile performance requirement SHALL hold on every public map, including its mechanisms: a
10-player round of 3 minutes on the reference phone keeps a median of 30 frames per second or
more, and fewer than 5% of frames take longer than 50 ms.

#### Scenario: Full room on the halt
- **WHEN** a 10-player round runs on the halt for 3 minutes on the reference phone
- **THEN** the median frame rate is 30 fps or higher and fewer than 5% of frames take longer than 50 ms
