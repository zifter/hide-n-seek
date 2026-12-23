- [x] 1 Flight space of each house variant, used by client, server and bot ghosts. Verify: `ghost-space` tests (every
  variant: only open rooms, all of them reached, one connected space, no jumps) and the engine test in `review36`.
- [x] 2 An eye inside a wall sees both rooms, one inside a floor looks from its nearer face. Verify: `rooms` tests.
- [x] 3 No empty view. Verify: random ghost views in all 18 variants in the real renderer, before and after.
