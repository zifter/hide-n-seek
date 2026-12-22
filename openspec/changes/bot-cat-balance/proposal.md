# Proposal: A bot cat worth playing against

## Why

Solo rounds were over before they began. In simulated rounds a normal or hard bot cat caught every bot
mouse, half of them within 11 s and 7 s of the start of seeking, while an easy one caught one in six.
The reasons:

- The cat searched at full running speed, and out-ran every mouse.
- It noticed a mouse sitting still, half hidden, at the end of the room as fast as one running past.
- It swung the moment a mouse was in reach. Its aim error never counted: the server judges a swing by
  where the cat faces when the net lands, and the bot faced its target again one tick after swinging.
- An easy cat remembered two spots, so it walked around the three nearest ones for the whole round.
- Mice left good hiding places as soon as the cat walked their way, and could run past it.

## What Changes

- The cat **walks** while it searches, looking left and right, searches the room it is in before the next
  one, looks around at each spot, and runs only when it chases, a little slower than a mouse.
- A mouse that **sits still** takes longer to notice, the more so far away or half hidden.
- The cat stops where the net reaches the mouse, needs a moment to swing, keeps facing where it swung,
  and is out of balance for a moment after it. It finds its way around furniture in a chase, goes on
  searching near the place where it lost a mouse, and gives up after a while.
- Mice **keep their nerve** while the cat walks by and bolt when it runs at them or stands over them, by a
  way that keeps clear of it.
- All bots of a room share **one allowance of route searches per tick**.

All tuning values sit together in `src/shared/constants.ts` (`BOT_LEVEL`, `BOT_TUNING`).
Easy, normal and hard keep their meaning. Human cats and mice move and catch as before.

## Impact

`src/worker/bots/`, `src/shared/nav.ts`, bot constants. No protocol or client change.
