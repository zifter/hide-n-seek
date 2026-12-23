## ADDED Requirements

### Requirement: Mice in the dark are not sent to the cat
While a room is dark, the server SHALL NOT send the seeker the state of a mouse in that room that is farther from the seeker
than its lantern reaches, disguised or not, nor the place of a piece of cheese that was dropped there. This SHALL hold for
every message with player states. A mouse the seeker was sent MAY stay visible a little beyond that, so that it does not come
and go at the edge. Other players SHALL be sent what they are sent in a lit room.

#### Scenario: Far mouse in a dark room
- **WHEN** a mouse is 5 m from the cat in a dark room, in a straight line of sight
- **THEN** the cat's snapshots contain nothing about it, and the other mice's snapshots do

#### Scenario: Near mouse in a dark room
- **WHEN** that mouse is 2 m from the cat
- **THEN** the cat's snapshots contain it

#### Scenario: Reconnecting in the dark
- **WHEN** the cat's player reloads the page while a mouse is far away in a dark room
- **THEN** the rejoin payload does not contain that mouse

#### Scenario: Mouse in a lit room
- **WHEN** the cat stands in a dark room and a mouse in a lit one
- **THEN** the cat is sent that mouse as by day
