# Nooks

Browser 3D multiplayer hide-and-seek for an evening with friends (Russian: «Норки»).
Home: https://nooks.zifter.dev

One player is the cat and seeks with a net; the others are mice who hide. 2-10 players per room join
by a short code or link, or play solo against bots. Desktop and phones; Russian and English.

## Status

The game is rebuilt on Babylon.js
([`openspec/changes/rebuild-on-babylon`](openspec/changes/rebuild-on-babylon/proposal.md)). Milestone 1
is playable: a house that opens other rooms every round, the cat with the net and the mice, solo with
bots and a friends room, on desktops and phones. Production deploys are manual (Actions → Deploy, owner approval in the
`production` environment).

## Repository

```
src/client/ Babylon.js scene, input, net and the UI v3 overlay (HTML/CSS)
src/worker/ Cloudflare Worker and the Room Durable Object
src/shared/ rules, protocol, constants, maps, movement (used by both sides)
test/       Vitest: shared and client logic, and the Worker in the Workers pool
openspec/   specs (the game rules) and changes; conventions in openspec/config.yaml
design/     kept UI v3 and character designs not yet moved into src/
scripts/    hostname config, deploy guard, dev origins, phone tunnel, client size
```

## Development

```
npm install
npm run dev        # Vite + the Worker on http://localhost:5173 (creates .dev.vars on first run)
npm run tunnel     # a temporary https URL for a phone on mobile data (needs cloudflared)
npm test           # Vitest
npm run typecheck
npm run build      # prints the gzipped client size
```

The hostname lives once in `game.config.json`; `npm run config` renders it into `wrangler.jsonc`.
`npm run spec` validates the specs and changes.

All work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec): a change with proposal,
design, tasks and spec deltas, implemented by its tasks and archived when done.

## License

[MIT](LICENSE)
