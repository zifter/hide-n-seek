# Spec Delta

## ADDED Requirements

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
