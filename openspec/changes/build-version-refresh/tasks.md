# Tasks

## 1. Build id and handshake

- [x] 1.1 Build id baked into the client and the Worker; `join`/`rejoin` carry the client's build; the welcome and `/api/features` carry the server's; verify protocol tests (kept, malformed dropped) and DO tests (welcome and features carry the build)

## 2. Reload

- [x] 2.1 `VersionWatch`: reload once at a safe moment, prompt mid-round and reload when safe, loop guard, `dev` never differs; verify unit tests
- [x] 2.2 Rejoin after a reload in the lobby and mid-round keeps the player and seat; verify DO tests over real sockets
- [x] 2.3 Build label outside rounds; the prompt in both languages; verify the i18n key test and a manual check

## 3. Caching

- [x] 3.1 The art manifest and provenance revalidated, not immutable; verify a test over `public/_headers` and the asset names
- [ ] 3.2 After the next deploy: confirm with `curl -I` that `/assets/manifest.json` is `no-cache` and that a page left open reloads into the new build (owner's deploy)
