# Proposal: The caught moment

## Why

A caught mouse is a ghost from one frame to the next and never sees what happened. When the last mouse is
caught, the scene goes dark in the same frame, over the catch that decided the round. The specs of
milestone 1 ask for a freeze and a replay; they were left out.

## What Changes

- **Caught**: the picture freezes for 0.25 s, then the last 0.9 s play again from the side as this client
  drew them, with the net coming down and disguised mice as the objects they were, then the ghost view from where the replay was seen. All of it takes 1.45 s; a tap or Space skips it. With
  reduced motion the ghost view comes at once.
- **Last catch**: the caught player sees the replay under the round-end line and never the ghost view. For
  everybody the scene stays bright for the first 0.45 s of that line. A tap opens the results.
- **Review leftovers**: a second swing no longer restarts the whole gait under the catch; two mice in one
  swing read "You and Max"; a reload in a first round keeps the guiding line; a seat taken back in a later
  round starts that round afresh; the solo sheet's Start button stays in view on the smallest phones.
- **Late uploads**: the server compares the height of a jump with a jump's own curve instead of asking for a
  fall since the last message, so an upload up to 200 ms late no longer pulls the player back.
- **Speeds in the spec**: 3.4 m/s for the cat and 3.0 m/s for a mouse, as the game has had them (decided by the
  coordinator; the bots and the level are tuned to them). No change in the game.

## Out of scope

A replay for the cat or for other mice at the last catch, and cheese in the replay (its own change adds it
to the drawn frames).

## Impact

New `src/client/game/catch-moment.ts`, `session.ts`, `moments.ts`, `newcomer.ts`, one order of two lines in
`characters.ts`, styles; the server's check of airborne moves in `engine.ts`. No protocol change, no downloads.
