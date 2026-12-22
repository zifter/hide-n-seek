# Tasks

- [x] 1.1 The server keeps and announces the map of the round and the next one. Verify: engine tests with three
  maps, a restart, and a saved room from before.
- [x] 1.2 A start waits for players who are still loading. Verify: engine tests of the wait, the limit, a player
  who drops out, a reload and rooms with bots; two browsers, one with slow downloads.
- [x] 2.1 The client changes the drawn map between rounds and drops what the new one does not use. Verify: unit
  tests (what both maps have stays, late art, a changed choice, nothing left behind); frame times in a browser.
- [x] 2.2 The house's variants plugged in on a development server (`DEV_MAP=house:turns`). Verify: a practice round
  that starts in a house variant.
