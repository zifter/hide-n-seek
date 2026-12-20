# Nooks

Browser 3D multiplayer hide-and-seek for an evening with friends (Russian: «Норки»).
Home: https://nooks.zifter.dev

One player is the cat and seeks with a net; the others are mice who hide. 2-10 players per room join
by a short code or link, or play solo against bots. Desktop and phones; Russian and English.

## Status

The game is being rebuilt on Babylon.js. The plan is
[`openspec/changes/rebuild-on-babylon`](openspec/changes/rebuild-on-babylon/proposal.md). Until the
new build is approved, nooks.zifter.dev serves the previous three.js build (in git history), and the
deploy workflow is paused.

## Repository

```
openspec/   specs (the game rules) and changes; conventions in openspec/config.yaml
design/     kept UI v3 and character designs
scripts/    hostname config, deploy guard, dev origins, phone tunnel
```

The hostname lives once in `game.config.json`; `npm run config` renders it into `wrangler.jsonc`.
`npm run spec` validates the specs and changes.

All work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec): a change with proposal,
design, tasks and spec deltas, implemented by its tasks and archived when done.

## License

[MIT](LICENSE)
