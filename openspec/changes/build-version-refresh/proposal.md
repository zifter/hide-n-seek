# Proposal: Returning players always get the new build

## Why

On 2026-12-20 the owner saw no updates on nooks.zifter.dev. Part of it was real: UI v3 and the
redesigned house were not deployed yet. But nothing made sure that a player who keeps the page open,
or comes back to it, runs the build that is deployed. A page open across a deploy keeps its old
client and talks to the new server. The only check was the protocol version, which changes rarely.
Caching was mostly right: the HTML entry is `no-cache` and the build files are content-hashed and
immutable. But the art manifest (`/assets/manifest.json`, a fixed name that points at the hashed art
files) fell under the year-long immutable rule for `/assets/*`. The client fetches it with
`cache: "no-cache"`, which forces a revalidation, but any other fetch or proxy could keep an old
manifest. There is no service worker.

## What Changes

- **Build id.** Vite bakes the deploy's short git sha (`BUILD_SHA` or `GITHUB_SHA`, else
  `git rev-parse`, else `dev`) into the client and the Worker (`src/shared/build.ts`).
- **The client tells, the server answers.** `join` and `rejoin` carry the client's build. The
  welcome and `/api/features` carry the server's build.
- **Reload at a safe moment.** When the builds differ, the client reloads itself on the title
  screen, in the lobby or on results, at most once per server build per tab (so a stale copy of the
  HTML cannot loop the reload). Mid-round it never reloads: it shows a small "new version, reload"
  prompt and reloads as soon as the round is over, or when the player taps the prompt. `dev` builds
  never count as different.
- **Rejoin after a reload.** A reload keeps the tab's session (sessionStorage), so the room rejoins
  the same player and seat in the lobby and mid-round. This is the existing behaviour (design D4 of
  the MVP); it is now covered by tests over real sockets. A new tab still joins fresh, so two tabs
  in one browser stay two players.
- **Build label.** A small corner label shows the build outside rounds.
- **Cache rule.** The art manifest and provenance files are revalidated (`no-cache`) instead of
  immutable. Every other file under `/assets/` has a content hash in its name, which is now tested.

## Capabilities

### Modified Capabilities
- `game-hosting`: build id and reload on a new build; the art manifest is never immutable.
- `realtime-sync`: the session handshake carries build ids; a reload rejoins the same seat.

## Impact

`vite.config.ts`, `src/shared/build.ts`, `src/shared/protocol.ts` (optional fields only, no
version bump), `src/worker/engine.ts`, `src/worker/index.ts`, `src/client/net/version.ts`,
`src/client/net/socket.ts`, `src/client/app.ts`, `src/client/net/api.ts`, a small stylesheet,
two i18n keys, `public/_headers`.
