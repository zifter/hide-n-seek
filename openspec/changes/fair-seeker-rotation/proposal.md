# Proposal: A player alone with bots takes turns seeking

## Why

The owner played on production and was the cat every round. Seeker rotation picks the connected
player with the fewest seeker turns. In a room with bots, the bots do not seek by default (an owner
decision for rooms with friends: «Bots seek too» is off). With one human and only bots besides, the
rotation therefore had a single candidate, and that human sought every round.

Solo works as designed: the panel defaults to Mouse (the bots seek), Cat always seeks, and Take
turns alternates. The engine confirms all three, and friends rooms with several humans rotate
through the humans.

## What Changes

- In the rotating seeker mode, when one human is connected, the bots take part in the rotation even
  with «Bots seek too» off. The human seeks once, then each bot, and so on. With two or more humans,
  nothing changes: the humans rotate, and bots seek only when the host allows it.
- Bots that join the rotation carry no backlog from the rounds they were left out of: each counts at
  least one seeker turn fewer than the human with the fewest, so a human left alone with bots seeks
  again after one turn of each bot.
- The results shop previews the next seeker with the same rule, so a lone human whose next round
  has a bot seeker can buy hider items.
- Solo modes (always me, never me) are unchanged.

## Impact

- `src/shared/rules.ts` (`chooseSeeker`, round start), `src/shared/shop.ts` (`shopRole`) and engine tests.
- No protocol, client or level change; the golden runs (solo modes) are unchanged.
