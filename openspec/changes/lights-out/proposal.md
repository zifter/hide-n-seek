# Lights out: mice switch off the light in an evening round

## Why
Mice hide, run and carry cheese. They have nothing to do to the house itself. Switching off the light gives them a trick
that is easy to understand, and the cat an answer to it (owner decision of 2026-12-23).

## What changes
- **Evening rounds.** The first round of a room is by day, then every second one is in the evening: dusk outside, lamps on.
  Rounds by day stay as they are.
- **Light cords.** Every room has a cord on the wall. A mouse pulls it with the use control (E, a touch button) and the
  room is dark for 20 s. The click is heard in the whole house, so the cat learns where it was. The cat can switch the
  light on again with the same cord. A cord rests for 15 s after its light is back.
- **Fuse box.** One stands in the hall or on the landing. Once per round a mouse puts out the whole house for 15 s with it.
- **Dark.** The cat has a lantern and sees mice in a dark room only within 3.5 m. The server does not send the others to the
  cat's client, so brightness settings show nothing. Mice see about 7 m, with little colour: that is only the picture.
- **Bots** play by the same rules, both as mice and as the cat.
- Dark stays friendly: walls and shapes nearby can be made out, light fades in and out without a flash, and reduced motion
  is respected.

All numbers are in `LIGHTS` (`src/shared/constants.ts`). They are starting values, tuned with bot rounds.

## Out of scope
- Rounds by day, the flat (it has no cords and no evening), the shop, and any other change to the rules or the bot levels.
- Hiding the cat from mice: its lantern is seen from afar.

## Impact
- New spec `lights-out`; changes to `realtime-sync` (who is sent to the cat) and `bot-players`.
- Protocol version 9: open pages load the new version. Version 8 had the messages, but not yet all the controls.
- Everything was behind `LIGHTS_OUT` in `src/shared/lights-switch.ts` until all parts were in. Setting it to `false` makes all
  rounds day rounds again. `DEV_LIGHT=evening npm run dev` plays only evening rounds.
