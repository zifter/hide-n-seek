# Proposal: A map for every round, loaded before it starts

## Why

The house (nooks-house-level) opens other rooms every round. Today a room has one map for ever and starts a
round at once, so a player on a slow connection would begin among plain blocks.

## What Changes

- The server keeps the map of each round and chooses the next one when a round ends, and again when the number
  of players changes between rounds. Clients learn its id at once and load it behind the results or the lobby.
- A client says when it has the map. A started round waits until everybody has it, at most 10 s; the start
  button and the waiting line then say that the house is loading.
- Practice says so already when it joins, so it still starts at once.
- The level designer's list of variants plugs in as `Maps` (`src/shared/maps/active.ts`): `byId` and `next`.
  Until then the live game has one map, the flat, and only the waiting is new.

## Impact

`src/worker/engine.ts`, `src/shared/protocol.ts` (version 3: open tabs reload), `src/shared/maps/active.ts`,
the session, lobby and results on the client. Drawing another map without a new page follows in its own change.
