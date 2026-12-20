# Proposal: A late solo answer never reopens a closed panel

## Why

Astra's review of PR #23 at c0b6868 found a narrow race in the solo panel. Back stays enabled while
the room is being created. If the player returns to the title before the server answers, a refusal
that names a map (`bots_unavailable` with `level`) rebuilds the solo panel over the title, and a
created room would still be entered. The player left; nothing should happen.

The same review suggested a clearer message when one map is left after a refusal: the picker is
hidden then, so "pick another map" asks for something the player cannot do.

## What Changes

- The solo panel's start handler acts on the server's answer only while that panel is still on
  screen. A late refusal shows nothing, and a late room is not entered.
- When a refusal leaves one map for bots, the message names the map the next start plays.
- Strings in English and Russian.

## Impact

- Client only: `src/client/app.ts`, the dictionaries, and `test/client/ui/map-choice.test.ts`.
- No server, protocol or level change, so no restamp.
