# Spec Delta

## MODIFIED Requirements

### Requirement: Mobile performance
The game SHALL keep at least 30 frames per second, sustained over a full round, with 10 players
on a mid-range phone (the reference devices are named in design), on the fully dressed level with
animated characters at the Medium quality level. On Medium, a frame SHALL stay within the rendering
budget stated in the `rich-house-art` design: at most 150 draw calls, at most 300,000 visible
triangles and one shadow-casting light. GPU memory (textures by their uploaded format with mipmaps,
geometry after decoding, render targets and shadow maps) and total tab memory measured on the
reference phones SHALL stay within the budget in that design, and the minute-3 sample SHALL be at
most 10% above the minute-1 sample.

#### Scenario: Full room on the reference phone
- **WHEN** a 10-player round runs for 3 minutes on the reference phone at Medium quality
- **THEN** the median frame rate is 30 fps or higher and fewer than 5% of frames take longer than 50 ms

#### Scenario: Budget in the busiest zone
- **WHEN** the camera stands in the most cluttered zone of the level with 10 characters in view at Medium quality
- **THEN** the stats overlay shows at most 150 draw calls and at most 300,000 triangles

#### Scenario: Low quality on a weak phone
- **WHEN** a player switches to Low quality
- **THEN** shadow maps and antialiasing are off, the render scale drops, and the frame budget falls to at most 100 draw calls and 150,000 triangles

#### Scenario: Memory over a round
- **WHEN** memory is sampled every 10 s on the reference phones during a 10-player round at Medium that runs for at least 190 s
- **THEN** texture, geometry, render-target and total tab memory are within the budget, and the median of the samples from 170-190 s is at most 10% above the median from 50-70 s
