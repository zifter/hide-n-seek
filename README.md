# hide-n-seek

Browser 3D multiplayer hide-and-seek for an evening with friends.
Game name: **Nooks** (Russian: «Норки»). Planned home: https://nooks.zifter.dev

Stack: Cloudflare Worker + one Durable Object per room (WebSockets), client in vanilla
three.js + Vite + TypeScript. UI in Russian and English.

## Development workflow

All work goes through [OpenSpec](https://github.com/Fission-AI/OpenSpec):

1. Propose a change: `openspec/changes/<change>/` with `proposal.md`, `design.md`, `tasks.md`
   and spec deltas under `specs/`.
2. Validate: `npx @fission-ai/openspec validate <change> --strict`.
3. Implement by `tasks.md`, checking off tasks as they land.
4. Archive when merged and deployed: `npx @fission-ai/openspec archive <change>`.

Project context and conventions live in `openspec/config.yaml`.
Current change: `openspec/changes/add-playable-mvp` (first playable version).

## License

[MIT](LICENSE)
