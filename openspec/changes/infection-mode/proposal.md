# Infection: caught mice become cats

## Why
In a larger room whoever is caught early only watches or waits in the cage. In Infection everybody plays until the end: a caught
mouse hunts on as a cat, and it gets lonelier for those that are left (owner decision, 2026-12-24).

## What changes
Approved by the owner:
- A caught mouse becomes a cat itself. The last surviving mouse wins.
- It is a mode to choose, meant for 5 players or more.

Details chosen by the coordinator, which the owner may still change. Their numbers are in `INFECTION` in `src/shared/constants.ts`:
1. The host chooses the mode in the room, a solo player on the practice screen: Hide and seek (default) or Infection. It needs 5
   players, bots count. With fewer it is shown with the reason and cannot be chosen.
2. The round begins with one cat. A caught mouse turns into a cat where it was caught. For 3 s it can neither move nor catch, then it
   hunts with the hand net. It wears its own colour.
3. Only the first cat has the echo and items from the shop. New cats have the hand net and the lantern in the dark.
4. No cage, no net gun and no ghosts.
5. When one mouse is left it has won. The hunt for it goes on for 20 s at most, or until the time of the round is up. If it gets
   through that too, it gets 3 extra points. If the time is up with several mice left, they have all won.
6. Cheese brings points and coins as usual, but the third piece does not end the round.
7. Every cat scores for its own catches. A mouse that has turned keeps what it had earned as a mouse.
8. The finale stays. The results and the plan of the hiding places show who turned whom and in what order.

Rules added while building, because the ones above leave them open:
9. The hunt for the last mouse is played as the finale: music, faster cats, double coins for cheese. It is always within the last
   30 s of the round.
10. If fewer than 5 are there when a round starts, that round is Hide and seek and everybody is told. The choice stays for the next.
11. If one swing gets all the mice that were left, those mice have won together.
12. If the last mouse leaves the room, nobody has won. If other mice leave, one of those who stay can become the last.
13. If the first cat leaves, the others hunt on. If no cat is left the round ends as it does now when the cat leaves.
14. A new cat stands on the nearest place where a cat fits, in the same room: a mouse can be caught where no cat fits.
15. Points: a mouse gets one for each sixth of the time it was a mouse. A winner gets the 8 of a mouse that was never caught. A catch
    gives 3, a mouse with cheese 1 more. There are no 2 extra points for catching everybody, because in this mode the cats work together.
16. Somebody who joins late and watches sees all cats, and nothing of the mice, as now.
17. What a popper or the echo shows, only the cat that used it sees. The mice can still buy the spare disguise.
18. A cat that has turned runs at 90 % of the first cat's speed (3.06 m/s): a little faster than a mouse (3 m/s), so it can still
    catch one alone, but not from far behind.

## Out of scope
- Other modes, a choice of who is the first cat other than the present one, teams.
- New models. The cats are the ones there are.

## Impact
- New capability `infection-mode`; `bot-players` gets several bot cats.
- New in the protocol: `mode` in the settings, the round and the results, `last`, `turned`, `catches`, `won`, the outcome `last`.
- Hide and seek plays exactly as before. This is checked by comparing every message of seeded rounds with the version before.
- Everything is behind `INFECTION_ON` in `src/shared/infection-switch.ts`; it is on with protocol version 18. With `DEV_INFECTION=off`
  a development server plays without it.
