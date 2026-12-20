# Tasks

## 1. Default level

- [x] 1.1 `DEFAULT_LEVEL` and the Worker setting it on every new room (friends and solo), a shipped level in the body still winning; verify a DO test with production bindings (no `BOTS_ENABLED`, no dev bindings, no body) that the lookup, the lobby welcome and the round show `grandma-house`, with tier S at 3 players and M at 6
- [x] 1.2 Stored rooms without a level move to the default house on load between rounds; verify a DO test
- [x] 1.3 Bot level is the default house; the contract check per level; verify the solo and stamp tests on the house

## 2. No gray-box fallback

- [x] 2.1 `mapFor()` maps a missing or unknown level to the default house; the client starts on it; verify a unit test that it never returns the MVP map
- [x] 2.2 `grandma-house` dressed; furniture without art drawn as placeholder boxes; verify at the plain URL with the production bundle (screenshots of the lobby and a round in the PR) and the house test

## 3. Release

- [x] 3.1 The Worker entry exports only handlers (the built Worker starts under `wrangler dev`); verify locally
- [ ] 3.2 Deploy: owner's step, not part of this change's PR
