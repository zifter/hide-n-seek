# Proposal: The page survives a deploy

## Why

For a short time after a deploy Cloudflare serves the new page while files of the new build still answer
404. One missing module stops the start, and the loading picture stayed for ever without a message. The
deploy also removed the files that tabs opened before it still ask for.

## What Changes

- A script inside the page itself reloads it when a script, the stylesheet or a later part of the code does
  not load, or when the start hangs: after 1, 2, 4, 8 and 15 s. After five reloads in five minutes it shows a
  message with a "Reload" button, in Russian or English.
- Models, the manifest, the room light and the characters are asked for again before a stand-in is used.
- A 404 is never kept by a browser or a proxy (`no-store`).
- A deploy keeps the build files of the last two days, and reports success only when the site serves the new
  page and every file it needs.

## Impact

`index.html`, `src/client/scene/` (downloads), `src/worker/index.ts` (404), `scripts/build-files.mjs`,
`.github/workflows/deploy.yml`. The rollout gap itself remains; it is only survived.
