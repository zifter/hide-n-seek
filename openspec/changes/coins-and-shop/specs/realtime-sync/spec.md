## MODIFIED Requirements

### Requirement: Item and cheese visibility
Cheese at its spots and the delivery count SHALL go to everyone. Carriers, crumb trails and
dropped pieces SHALL go only to players who may see hiders, never to restricted spectators. With
the room economy, traps and poppers in flight go to everyone, and reveals and trap markers only to
the seeker; a held hider learns of its own hold. What the dark hides from the seeker SHALL NOT go to
the seeker. A restricted spectator SHALL NOT be told that a trap went off.

#### Scenario: Spectator and a carrier
- **WHEN** a hider carries cheese while a restricted spectator watches
- **THEN** the spectator receives no carrier, no crumbs and no dropped-piece position

#### Scenario: Popper reveal
- **WHEN** a popper reveals two hiders
- **THEN** only the seeker receives the reveal, and the hiders' own messages do not say they were revealed
