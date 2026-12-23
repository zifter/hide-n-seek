## MODIFIED Requirements

### Requirement: Item and cheese visibility
Cheese at its spots and the delivery count SHALL go to everyone. Carriers, crumbs and dropped
pieces SHALL go only to players who may see hiders, never to restricted spectators. Traps and
poppers in flight go to everyone, reveals and markers of held hiders only to the seeker, a hold to
its hider. What the dark hides from the seeker SHALL NOT go to the seeker. For a restricted
spectator a trap that held a hider SHALL stay as it was.

#### Scenario: Spectator and a carrier
- **WHEN** a hider carries cheese while a restricted spectator watches
- **THEN** the spectator receives no carrier, no crumbs and no dropped-piece position

#### Scenario: Popper reveal
- **WHEN** a popper reveals two hiders
- **THEN** only the seeker receives the reveal, and the hiders' own messages do not say they were revealed

#### Scenario: Held hider at the edge of the lantern
- **WHEN** the dark hides a trap from the seeker but not the hider it holds
- **THEN** the seeker gets the marker of that hider and hears nothing of the trap
