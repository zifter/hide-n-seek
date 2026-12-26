# Proposal: Play test fixes: room, lobby, links and results

## Why

Five people played a friends' room on 2026-12-26. Who pressed "Leave room" was still counted for 30 s, so rounds
went on with nobody in them. Quick presses on the "+" for bots got lost and the button moved away. A room link
with the full stop of the chat behind it said "Not found", and a mistyped code could not be typed over. The host had to
scroll for "Start". Two friends who had touched no colour kept each other out. The results called a mouse
that was caught and freed "never caught", and two bots had the same name.

## What Changes

- **Leaving on purpose counts at once**, in both modes and for every role. A lost connection, a reload and a
  closed tab keep the 30 s.
- **Bots + and −**: every press counts and shows at once, the buttons stay under the finger, and a start
  takes the number shown along, so it waits for nothing. The limits of the server for changes stay as they are.
- **Links**: punctuation and spaces behind the code are dropped. An unknown address shows the game's title with
  a message, still with status 404.
- **Room code**: typing or pasting after a wrong code replaces it.
- **Results**: "caught, then rescued" for a mouse that was freed; the status is never cut.
- **Bot names** are different within a room.
- **Lobby**: the code, the players and "Start" (or the waiting line) are in sight without scrolling.
- **Colours**: a colour nobody picked is only a suggestion. A picked one that is taken is said at the top of the form.

## Impact

`engine.ts`, `room.ts`, `index.ts` of the Worker; the socket, the session, the lobby, the join form, the friends screen
and the results of the client. `join` has the optional `anyColor`, a result line the optional `freed`, `start` and `next` the optional `bots`: protocol
version 20.

Not part of this: points, times, bots' strength, coins and prices; the old seat for somebody who closed the tab;
everything drawn during a round. The browser's Back from the lobby or the results asks nothing, so it still counts as
a lost connection.
