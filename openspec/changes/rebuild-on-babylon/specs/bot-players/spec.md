## ADDED Requirements

### Requirement: Bot waypoints are tested
Each map definition SHALL include bot waypoints and links between them, tagged with the bodies that
may use them (mouse, carrier, cat). A unit test SHALL walk every link with the shared movement code
for each tagged body and SHALL check that every hiding spot, cheese spot and mouse hole has a waypoint
nearby. A map that fails this test SHALL not be merged.

#### Scenario: Broken link
- **WHEN** a map has a mouse link that the shared movement cannot traverse
- **THEN** the test fails and names the link

## REMOVED Requirements

### Requirement: Bots run only on a validated level
**Reason**: Replaced by a plain unit test of each map's waypoints; there is no runtime level contract
in the rebuild.
**Migration**: See "Bot waypoints are tested".

### Requirement: Level contract stamp
**Reason**: The stamp existed to bind a slow CI validator to the Worker; maps are now small and
checked by a fast unit test on every PR.
**Migration**: See "Bot waypoints are tested".
