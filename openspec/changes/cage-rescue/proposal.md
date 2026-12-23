# A cage for caught mice, and the rescue

## Why
Whoever is caught early only watches for the rest of the round. A cage gives a caught mouse a way back, its friends something brave to
do, and the cat a sound to run to (owner decision of 2026-12-23, together with the net gun, which helps the cat).

## What changes
Approved by the owner:
- A caught mouse goes into one cage in a visible place instead of becoming a ghost.
- A free friend opens it in 4 s, and the cat hears the creak.
- Each mouse can be rescued once; caught a second time it becomes a ghost.
- The cat wins when no mouse is free.

Details chosen by the coordinator, which the owner has not seen yet:
1. Opening frees everybody in the cage.
2. It needs a held button (E, or the touch button) next to the cage. Letting go, moving away, being held or caught stops it, and it
   begins again from nothing. A mouse in a mask cannot open.
3. Freed mice cannot be caught for 2 s; they blink. A net of the net gun does not hold them either (part of `net-gun`).
4. The cage has at least two ways to come and go and is not next to a start place of the mice.
5. With one free mouse left the round goes on. When none is free it ends at once, so alone against one mouse a catch still ends it.
6. A caged mouse looks around and sees what a living mouse may see. After 30 s in the cage it may become a ghost; then nobody can
   free it.
7. At the end of time the mice win if one is free. A mouse in the cage counts as caught.
8. The cat scores each mouse once. The rescuer gets 2 points and 2 coins for each opening, not for each mouse.
9. The echo and the popper do not show mice in the cage.

Rules added while building, because the ones above leave them open:
10. The cage is opened from any side, not only at the door: in some houses a wall is near, and nobody has to look for the door.
11. A mouse with cheese has to put it down first: it has its paws full, and E is the key for both.
12. Several friends at the cage do not open it faster. Each has a time of their own; the first one done opens it.
13. A freed mouse stands beside the cage and has the disguises left that it was caught with.
14. Points for surviving count up to the last catch. The 2 points for everybody go to the cat only if everybody is caught at the end.
15. The net, nets and looks go through the bars, bodies do not. So nobody hides behind the cage, and it blocks no view.
16. To become a ghost a mouse holds the button for 0.8 s, so that nobody gives up by accident. Bots never do it by themselves.

## Guarding the cage
A cat that stands at the cage catches far fewer mice than one that searches, and one that only searches within 6 m of it catches about
as many (numbers in the pull request). So there is no rule against guarding.

## Out of scope
- The net gun and its balance: `net-gun`. Both go live together.
- More than one cage, traps at the cage, a key.

## Impact
- New capability `cage-rescue`; changes to `round-lifecycle`, `ghost-spectators` and `bot-players`.
- New role `caged`, messages `open`, `toGhost` and `cage`, `caged` in `catch`, `rescues` in the results: protocol version 16.
- All 18 houses and the old flat get a place for the cage.
- Everything is behind `CAGE_ON` in `src/shared/cage-switch.ts`, off for now. `DEV_CAGE=on npm run dev` plays with it.
