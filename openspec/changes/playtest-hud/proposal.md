# Proposal: What is drawn during a round, after the play test

## Why

Three play tests of 2026-12-26 found places where the screen of a round hides or blurs what it has to say. The marks of
one echo lie on each other and under the buttons, and none says that its place is a floor higher. On a phone held upright
the time to hide runs out behind "turn your phone". A second item looks like the first one with two tiny dots. Lines of
text lie on each other and on one's own mouse. "Free: 1" was read as "one mouse is free".

## What Changes

- **Marks**: one way for all kinds. The nearest is placed first and lies on top; the others move aside, and one without
  room is not drawn. They keep clear of the buttons, the stick, the lines of the HUD and the notch, measured where these
  really are. A small arrow says that the place is higher or lower by 0.6 m or more (echo, cheese, holes, cage).
- **Upright phone**: alone with bots, the round starts once the phone is turned, or after one tap on "It doesn't turn?
  Play like this". With friends nobody waits: a line in the lobby and on the results asks to turn it, and the message
  over a round shows the time that is left. The message lies over the card with the role.
- **Second item**: the button shows the other item and an arrow to each side; the first time, a line says how to change,
  on a phone and with keys.
- **Texts**: the news have their own column; what comes during the card with the role is read after it; the card and the
  key hints stay beside one's own mouse; "You're in the net" takes the place of "The cat is looking".
- **Cage**: "1 mouse got out" instead of "Free: 1".

## Out of scope

Points, the 15 seconds, the net, bots, prices, and how long an echo mark lives. The lobby and the results screens.
A cat that one play tester could not see for some seconds: no cause was found.

## Impact

Client: `marks.ts`, `around.ts` (new), `turn-phone.ts` (new), `moments.ts`, `view.ts`, `hud.css`, `touch.ts`, a few
places of `session.ts`. Server: how long a start waits for one person alone. No message changes: an empty map id in
`ready` takes the word back, which the server already understands. This change leaves the protocol version as it is.

It stands on `playtest-fixes-room`, where leaving a room counts at once: a start that waited for a person who is gone for
good ends with them, and the buttons of the results stand on the line that asks to turn the phone.
