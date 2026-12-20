# Tasks

## 1. Default level

- [x] 1.1 `DEFAULT_LEVEL` and the Worker setting it on every new room (friends and solo), a shipped level in the body still winning; verify a DO test with production bindings (no `BOTS_ENABLED`, no dev bindings, no body) that the lookup, the lobby welcome and the round show `grandma-house`, with tier S at 3 players and M at 6
- [x] 1.2 Legacy policy: a stored room without a level adopts the default house on load, a running round ending as interrupted first; every round end and start adopts it too; verify engine tests (active restore, cold abort, normal end, next round's tier) and DO tests (lobby and mid-round)
- [x] 1.3 Bot level is the default house; the contract check per level, run by the Room for its own level at creation and load (before waking the stored state); verify the solo and stamp tests on the house, a room with friends whose level fails the check (no bots, `bots_unavailable`), and a fresh Room restart (no checkpoint, no sockets) that keeps its valid bots, drops a reserved one and starts the next round
- [x] 1.4 Only a development Worker honours a level override; verify production normalizes `kitchen-pilot` to the house and a dev Worker honours it

## 2. No gray-box fallback

- [x] 2.1 `mapFor()` maps a missing or unknown level to the default house; the client starts on it; verify a unit test that it never returns the MVP map
- [x] 2.2 `grandma-house` dressed; furniture without art drawn as placeholder boxes; verify at the plain URL with the production bundle (screenshots of the lobby and a round in the PR) and the house test
- [x] 2.3 Panels cut the compiled slab holes and the step boxes are drawn; verify a geometry test per tier (drawn floor and ceiling cells equal the slabs; steps drawn at the hall stairs of tiers S and M)
- [x] 2.4 Lobby establishing view (dollhouse cutaway per open floor, every tier); the room view's tier in the lobby (preview from the connected players) and on results (the finished round's); verify a unit test that the shot frames the floor from above for every tier, a DO test that six players see M in the lobby, the round and the results, and the screenshots at the plain URL

## 3. Release

- [x] 3.1 The Worker entry exports only handlers (the built Worker starts under `wrangler dev`); verify locally
- [ ] 3.2 Deploy: owner's step, not part of this change's PR
