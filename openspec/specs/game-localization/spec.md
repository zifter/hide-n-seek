# game-localization Specification

## Purpose

Shows the whole game interface in Russian or English so both Russian- and English-speaking
friends can play together.

## Requirements

### Requirement: Bilingual interface
Every user-facing text in the game (start screen, lobby, HUD, hints, results, errors) SHALL be
available in Russian and English. Player names are shown exactly as entered.

#### Scenario: Russian interface
- **WHEN** the interface language is Russian
- **THEN** no interface text appears in English

### Requirement: Language detection and switch
The game SHALL pick Russian when the browser's preferred languages put Russian before English,
and English otherwise. A language switch on the start screen and in the pause overlay SHALL
change the language at once and remember it in the browser.

#### Scenario: First visit from a Russian browser
- **WHEN** a visitor whose browser prefers Russian opens the game for the first time
- **THEN** the interface is in Russian

#### Scenario: Manual switch is remembered
- **WHEN** a player switches to English and reloads the page
- **THEN** the interface is in English

### Requirement: Per-player language
Each player's language choice SHALL affect only their own screen. Server messages that players
see SHALL be sent as message codes with parameters and shown in each player's own language.

#### Scenario: Mixed-language room
- **WHEN** one player uses Russian and another English and a hider is caught
- **THEN** each player sees the catch message in their own language
