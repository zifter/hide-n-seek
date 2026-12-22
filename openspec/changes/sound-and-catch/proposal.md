# Proposal: Sound and catch effects

## Why

The game is silent. The synthesized cue sheet from the interface redesign exists, but nothing plays
it, and the sound settings the spec asks for are missing. A catch is only a line of text: nothing
happens where the mouse was, and the cat does not see that the net hit.

## What Changes

- **World sounds**, all synthesized: steps, take-offs and landings, the net's swing, and the thump,
  squeak and puff of a catch. They get quieter with distance, come from their side, and are muffled
  behind something solid. Steps carry a short way: 4 m for a mouse, 8 m for the cat.
- **Cues** at the start of seeking, for each of the last 5 s of hiding and 10 s of seeking (with the
  timer in its warning colour), for the player's own catch, for a won or lost round, and for buttons.
- **A puff** with sparks in the mouse's colour where it is caught, and the aim mark at the centre of
  the cat's screen.
- **Settings**: volume, mute, and haptics where the device can vibrate.
- **Sharp picture**: the canvas follows its own size. Safari drew a page opened in the background at
  300 x 150 pixels until the window was resized.

## Out of scope

Music, recorded sounds, the caught mouse's freeze and replay, cheese (milestone 2; its cues stay in
the sheet for it).

## Impact

`src/client/ui/feedback.ts`, new `src/client/game/sounds.ts` and `src/client/scene/effects.ts`,
`session.ts`, the settings sheet, `stage.ts` (resize only). No server or protocol change, no new
downloads.
