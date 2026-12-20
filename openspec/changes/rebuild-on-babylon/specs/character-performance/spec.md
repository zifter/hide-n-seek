## MODIFIED Requirements

### Requirement: Mobile presentation
Each character SHALL stay within the character class budget of the `game-assets` spec, including
the attached net and bot marker, and SHALL switch to its reduced LOD at distance. The reduced LOD
SHALL retain role, player colour, contact beats and net silhouette. The cold download SHALL remain
within 8,000,000 bytes and a round with 6 players on Low SHALL sustain 30 fps on Galaxy A52 and
iPhone 11. External sources SHALL be CC0 with per-file provenance.

#### Scenario: Crowded room
- **WHEN** a round with 6 players is played on both reference phones on Low
- **THEN** the frame rate, budget and download limits hold and distant characters still show the swing and catch beats
