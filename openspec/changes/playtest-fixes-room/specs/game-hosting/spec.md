## MODIFIED Requirements

### Requirement: Room deep links
A path made of exactly 4 letters (`/<CODE>`, any case) SHALL open the client with that room code
filled in. Punctuation and spaces behind the letters SHALL be dropped; what counts as a code SHALL not change
otherwise. Other unknown paths SHALL return 404: to a browser that asks for a page with the game's title, which says that
nothing is at this address, to everything else as plain text.

#### Scenario: Open a room link
- **WHEN** a visitor opens `https://nooks.zifter.dev/ABCD`
- **THEN** the client loads and shows the join form for room `ABCD`

#### Scenario: Link with the end of a sentence
- **WHEN** a visitor opens `/ABCD.` or `/ABCD/`
- **THEN** the join form for room `ABCD` opens and the address becomes `/ABCD`

#### Scenario: Unknown path
- **WHEN** a visitor opens `https://nooks.zifter.dev/wp-admin`
- **THEN** the response is 404
- **AND** the page is the game's title with a message and the ways to play

#### Scenario: Missing file
- **WHEN** the client asks for a script that a newer deploy removed
- **THEN** the response is 404 and not the game's page
