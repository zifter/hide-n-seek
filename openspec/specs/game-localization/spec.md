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

### Requirement: Russian-first copy
Russian SHALL be the main language of the interface: Russian texts are written first, short and
plain, in sentence case, with light humour only where there is a pause, and with fixed game terms (cat, mouse, ghost, mouse hole, cheese, disguise, net, shop,
coins, points), and English texts SHALL carry the same meaning. Texts about a player SHALL avoid
gendered word forms, because the game does not know the player's gender.

#### Scenario: Same terms everywhere
- **WHEN** a Russian player reads the role reveal, the HUD, the results and the shop
- **THEN** the seeker is always called «кот» and the hiders «мыши», never «ловец»

#### Scenario: Catch notice in Russian
- **WHEN** a human player named Sasha is caught and the interface is Russian
- **THEN** the notice names Sasha without a gendered verb form

### Requirement: Plural forms
Texts with counts SHALL use the plural rules of the language: in Russian the one, few and many
forms, in English one and other.

#### Scenario: Mice left in Russian
- **WHEN** 1, 2 and 5 mice are left
- **THEN** the Russian interface says «1 мышь», «2 мыши» and «5 мышей»

### Requirement: Text fits in both languages
Every screen SHALL fit the longest text of either language without clipping or overlapping, on
phones and desktops.

#### Scenario: Russian on a small phone
- **WHEN** the interface is Russian on a 360-pixel-wide phone
- **THEN** no button label, mark or row text is clipped or overlaps another element
