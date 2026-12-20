# Spec Delta

## ADDED Requirements

### Requirement: No gray-box fallback in production
Production clients and servers SHALL never show or use the gray-box MVP map. A room view without a
level SHALL be shown as the default level. Furniture the art does not cover yet SHALL be drawn as
its collision boxes, so nothing that blocks a player is invisible.

#### Scenario: Lobby preview
- **WHEN** a player opens a room's lobby on the production site
- **THEN** the background shows grandma's house, dressed with the art where it exists

#### Scenario: Furniture without art
- **WHEN** the house is dressed and a piece of furniture has no art yet
- **THEN** it is drawn as its collision boxes in a placeholder color
