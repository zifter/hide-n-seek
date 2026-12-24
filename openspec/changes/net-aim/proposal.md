# Catching a mouse takes real aim

## Why
A swing "in the direction" of a mouse was enough (owner, 2026-12-24: the net has to be aimed better). Measured:

| | Before | What was drawn | Now |
|---|---|---|---|
| Hand net, to the sides at 1.2 m | about 65° each way | a hoop of 0.14 m | 16° each way: the hoop (0.17 m) has to pass over the body |
| Reach on the floor | 2.26 m | 1.2 m from the eye | 1.65 m |
| Up and down | did not count; from 0.2 m below the feet to 1 m above | 20° below the middle of the view | the look counts: 17° each way at 1.2 m |
| Right beside or behind the cat | caught within 0.4 m | nothing there | not caught |
| The floor a swing covers | 6.4 m² | | 0.7 m² |
| When | latest places at 150 ms, no look back | mice 120 ms ago | what the cat had on its screen when the hoop came down, at most 250 ms back |
| Walls | seen from the chest | | seen from the eye |
| Net gun | 0.35 m round the middle of the net, also behind it, past its end and right out of the gun | a ring of 0.35 m that opens in 160 ms | the ring as it is drawn |

## What changes
1. **One rule for both nets** (`netMeets`): a round net goes straight from one point to another; it gets a body when some point of it that
   can be seen from the start comes through the net. The hand net goes 1.6 m from the eye along the look, the net of the gun flies.
2. **Picture and rule agree.** The hoop comes down in the middle of the view, in its true size and at its true distance. A small dot shows
   the middle. A miss leaves a little dust and a soft sound where the hoop met the floor or the furniture.
3. **Fair with a delay.** The client tells where it looks when the hoop is down and the server time it had on its screen. The server keeps
   the places it sent for 600 ms and judges by those. If the look does not arrive within 150 ms, the look at the press counts.
4. **Disguised mice**: the object has to be hit.
5. **Bots** use the same rule. A bot cat looks at the part of the mouse that shows, keeps its net on it until the hoop is down, turns after a
   mouse that darts past, and stops where a mouse under furniture still shows. Its aim error, its wait before a swing and its aim with the
   net gun are tuned so that the share of caught mice stays as it was. In Infection every cat catches by this rule.

## Notes
- No protocol version of its own: `swing` may carry `pitch`, `move` may carry `aim`. For a client that sends no pitch only the direction counts.
- A mouse on a cupboard higher than 1 m can now be caught by a cat that looks up at it, up to 1.6 m from its eye.
- Touch has the same rule. At phone size (844 × 390) the forgiveness at 1.2 m is about 39 px of thumb travel each way.

## Out of scope
- The swing of another cat seen from outside: its model reaches about 0.9 m, as before.
- Prices, cooldowns and the number of shots.

## Impact
Changes to `seeker-tagging` and `bot-players`, one sentence in the open change `net-gun`. `net-check.ts`, `net-gun.ts` (shared and worker),
`engine.ts`, the new `shown.ts`, the bots, the first-person net and the aim mark.
