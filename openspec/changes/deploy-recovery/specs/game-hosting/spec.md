## ADDED Requirements

### Requirement: Recovery from missing files
When a script, the stylesheet or a later part of the client code does not load, or the start hangs, the page
SHALL reload itself after a wait that grows, a limited number of times. After that it SHALL show a message
with a reload button in the player's language. It SHALL NOT depend on the built code for this, and SHALL
NOT treat a slow connection as a failure.

#### Scenario: A file is missing once
- **WHEN** a script of a new build answers 404 on the first load and is there a moment later
- **THEN** the page reloads itself and the menu appears

#### Scenario: A file stays missing
- **WHEN** a script keeps answering 404
- **THEN** the reloads stop and the player sees a message with a "Reload" button

### Requirement: Build files around a deploy
A 404 answer SHALL NOT be cacheable. A deploy SHALL keep the build files of the last two days available, and
SHALL report success only when the site serves the new page and all files of the new build.

#### Scenario: A tab opened before the deploy
- **WHEN** a tab opened on the previous build asks for a part of its code after a deploy
- **THEN** it gets the file
