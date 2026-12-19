# hide-n-seek

Browser 3D multiplayer hide-and-seek for an evening with friends.
Game name: **Nooks** (Russian: «Норки»). Planned home: https://nooks.zifter.dev

2-10 players per room (4+ recommended) join by a 4-letter code or link. One player seeks with a
net, the others hide as mice, can disguise as household objects, steal cheese, and become
ghosts that prank the seeker once caught. Desktop (keyboard and mouse) and phones (touch) are
both supported; the UI is in Russian and English.

Stack: one Cloudflare Worker + one Durable Object per room (WebSockets, Hibernation API,
SQLite-backed storage); client in vanilla three.js + Vite + TypeScript. Shared rules, protocol
and map live in `src/shared` and are used by both sides.

## Quick start

Requirements: Node 22+ and npm.

```sh
npm ci
npm run dev            # client + Worker + Durable Objects on http://localhost:5173
npm run dev -- --host  # same, reachable from phones on your Wi-Fi
```

The first `npm run dev` creates a git-ignored `.dev.vars` with `DEV=1` and `DEV_ORIGINS` for
localhost and every LAN address of your machine (see `.dev.vars.example`). The Worker accepts
these extra origins only when `DEV=1`, which is never set in production.

Phones on mobile data: `npm run tunnel` (needs
[`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/))
starts a Cloudflare quick tunnel, prints a temporary `https://*.trycloudflare.com` URL and adds it
to `DEV_ORIGINS`. Restart `npm run dev -- --host` afterwards and open that URL on the phone.

Open http://localhost:5173, press **Create room**, and share the room link (`/ABCD`) with a
second browser window or a phone. The host starts the round from the lobby.

Controls (desktop): WASD/arrows move, mouse looks (click the game to lock the pointer), Space
jumps, Shift crouches, Esc pauses. Seeker: left click or E swings the net, 1-5 or the wheel pick
an item, Q or right click uses it. Hider: Q turns into the nearest object and back, hold E to
take cheese, E again drops it. Ghost: Space/Shift fly up/down, left click or E pranks.
On phones the same actions are on-screen buttons with a joystick on the left and drag-to-look on
the right.

Load test with headless bots (walk, crouch on scripted paths at the real upload rate):

```sh
npm run bots -- --room ABCD --count 9 --minutes 5   # join an existing room
npm run bots -- --count 9 --start                   # create a room and auto-start rounds
```

In development, `window.__nooks` exposes the app for scripted browser checks (never in builds).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server with the Worker and Durable Objects (`@cloudflare/vite-plugin`) |
| `npm run build` | Client bundle (`dist/client`) and Worker bundle (`dist/hide_n_seek`) |
| `npm run preview` | Build, then run the built Worker with `wrangler dev` |
| `npm run typecheck` | TypeScript strict checks for client/shared, Worker and scripts |
| `npm test` | Vitest: `shared` project (Node) and `worker` project (Workers runtime) |
| `npm run config` | Render the hostname from `game.config.json` into `wrangler.jsonc` |
| `npm run config:check` | Fail if `wrangler.jsonc` is out of sync (CI runs this) |
| `npm run tunnel` | Cloudflare quick tunnel for phone tests over mobile data |
| `npm run bots` | Headless bot clients for load tests |

## Hostname

The hostname is written once, in `game.config.json`:

```json
{ "host": "nooks.zifter.dev" }
```

`npm run config` renders the custom-domain route and `vars.GAME_HOST` into `wrangler.jsonc`
(between the `BEGIN/END rendered` markers). The Worker derives its allowed `Origin` from
`GAME_HOST`, and the client builds room links from `location.origin`, so a rename is: edit
`game.config.json`, `npm run config`, deploy.

## Layout

```
src/shared/   protocol, constants, map, physics, line of sight, rules (pure, unit-tested)
src/worker/   Worker routing (index.ts) and the Room Durable Object (room.ts)
src/client/   three.js game, input, UI, i18n
scripts/      config rendering, dev origins, tunnel, bots
test/         shared/ and client/ (Node), worker/ (Workers runtime)
openspec/     specs and changes (see below)
```

## Playtests

Device and human checks are listed in [docs/playtest.md](docs/playtest.md).

## Deploy

`.github/workflows/deploy.yml` deploys to the hostname in `game.config.json` with
`wrangler deploy`. It runs **only manually** (Actions → Deploy → Run workflow) and **only from
`main`**; it never runs on push. None of the gates exists yet: the owner creates all three
(the workflow never creates them):

1. the repository variable `DEPLOY_ENABLED=true`;
2. the GitHub environment `production` with the owner (`zifter`) as the **only** required reviewer
   (no other users or teams: GitHub needs just one approval from any listed reviewer);
3. the environment secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

A guard job (`scripts/check-deploy-env.mjs`) stops the run unless it is on `main` and
`production` exists with the repository owner as its sole required reviewer, so an unprotected
or shared-approval environment can never deploy.

CI runs `wrangler deploy --dry-run` on every PR, which needs no credentials. Rollback:
`npx wrangler rollback`, or remove the custom domain route to take the game offline.

## Development workflow

All work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec):

1. Propose a change: `openspec/changes/<change>/` with `proposal.md`, `design.md`, `tasks.md`
   and spec deltas under `specs/`.
2. Validate: `npx @fission-ai/openspec validate --all --strict`.
3. Implement by `tasks.md`, checking off tasks as they land.
4. Archive when merged and deployed: `npx @fission-ai/openspec archive <change>`.

Project context and conventions live in `openspec/config.yaml`.
Current change: `openspec/changes/add-playable-mvp` (first playable version).

## License

[MIT](LICENSE)
