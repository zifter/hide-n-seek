# Design: Returning players always get the new build

## Decisions

### D1. One build id, baked at build time
`define: { __BUILD__ }` in `vite.config.ts` reaches both bundles (the Cloudflare Vite plugin builds
the Worker with the same config). The id is the first 7 characters of `BUILD_SHA` or `GITHUB_SHA`
(the deploy job runs on GitHub Actions), else `git rev-parse --short=7 HEAD`, else `dev`. Tests and
unbuilt runs see `dev`, which never triggers a reload.

### D2. Where the client learns the server's build
The welcome (every join and rejoin) and `/api/features` (the title screen asks it already for the
bots flag; now `cache: "no-store"`). The client sends its own build on join and rejoin, so the
server's logs and later tooling can tell old clients apart; the server answers with its build either
way, and the client decides.

### D3. When to reload
Safe moments are the title, the lobby and results. There a reload interrupts nothing, and the
token in sessionStorage brings the player straight back to the same seat. During hiding and seeking
the client never reloads: it shows a prompt, and reloads when the phase turns safe. A tab reloads
at most once per server build (sessionStorage `nooks:reloadedFor`): if the reloaded page is still
the old build (a stale edge or proxy copy), it prompts instead of looping.

### D4. Caching
`/` and `/index.html` stay `no-cache`. `/assets/*` stays immutable for the hashed build output.
`/assets/manifest.json` and `/assets/provenance.json` detach that rule (`! Cache-Control`) and are
`no-cache`. A test parses `public/_headers` and checks that every other file under `public/assets`
has a content hash in its name.

## Risks / Trade-offs

- A reload in the lobby drops the lobby screen for a moment; the seat is kept.
- Players with JavaScript blocked from sessionStorage (private modes) get the prompt instead of a
  silent reload, because the loop guard falls back to memory.
