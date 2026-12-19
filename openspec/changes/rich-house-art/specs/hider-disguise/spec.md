# Spec Delta

## MODIFIED Requirements

### Requirement: The disguise is slightly wrong
A disguised hider SHALL look almost, but not exactly, like the real object: it SHALL use the same
model (`artId`), single `variant`, scale and material as the real prop instance it copied, so that the only
differences are the flaw. The main clue SHALL not depend on color: a short wobble every few seconds at random intervals
and the tip of a mouse tail peeking out, using the mouse character's tail. A slight tint is only an
extra hint. An attentive seeker can spot the difference.

#### Scenario: Seeker compares two mugs
- **WHEN** the seeker looks at a real mug and a disguised hider as a mug side by side for 10 seconds
- **THEN** the disguised mug wobbles at least once and shows a tail tip, so a color-blind seeker can also spot it

#### Scenario: Same art as the real prop
- **WHEN** a hider disguises next to a real cactus and stands still between wobbles
- **THEN** the disguise and the real cactus have the same model, pot color and shading, apart from the tail tip and the slight tint

#### Scenario: Variant copied
- **WHEN** a hider disguises next to a blue-striped mug while a cream mug stands farther away
- **THEN** the disguise is a blue-striped mug on every client
