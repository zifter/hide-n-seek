# Prime Time production review

The left panel loads the character and net modules at the merge of PR #12 (`a2cf39e`) through the local review server. The right panel imports production code. A missing baseline action holds the previous pose. The mug and cheese are stage props. The two-client replay uses the dressed game. No review scripts enter the shipped bundle.

## Rollback during review

Add `?characters=legacy` to the game or room URL and reload to select the PR #12 mouse, cat, ghost and first-person net together. The game reads the flag at page load, before room navigation. Reload without it for Prime Time. Keep this option until owner sign-off and physical Galaxy A52 and iPhone 11 measurements under task 3.3b. The performance page always exercises Prime Time.

## Reproduce

From the repository root with Node 22, dependencies installed and the baseline commit available locally, start the loopback server.

```sh
node openspec/changes/prime-time-characters/review/server.mjs
```

With Chrome and ffmpeg installed, run in a second shell. The capture scripts and Playwright install stay outside the checkout.

```sh
review="$PWD/openspec/changes/prime-time-characters/review"
out="$(mktemp -d)"
cp "$review"/{capture,sheet,profile,replay,rooms}.mjs "$out/"
cd "$out"
npm install --no-save playwright-core@1.66.1
node replay.mjs
node sheet.mjs
node capture.mjs
node profile.mjs
node rooms.mjs
```

- `replay.mjs` feeds two local Game instances recipient-specific v2 messages. It checks initial mugs, late swing, swing during a Low-to-Medium art rebuild, departing mouse, ghost arrival, rejected and confirmed pranks, restricted reconnect and the rollback flag. This isolates client presentation from socket latency.
- `sheet.mjs` exports the character views, silhouettes rendered at 64 px and 720 world-space ankle samples across 30 and 60 Hz runs.
- `capture.mjs` accepts an optional name regex. Each of 33 sets includes the 30 fps comparison, GIF and six-pose PNG. Cat catch shows a miss and success shows a confirmed hit. Ghost idle and run are compatibility names for float and drift. Five gesture sets cover the local prank variants.
- `profile.mjs` and `rooms.mjs` use separate runs. The recording pass is excluded from timing. The dev preview also supports `/art-preview.html?mode=chars`.

## Desktop mobile viewport

Desktop proxy measurements from db2a214 using Chrome 159 headless on Apple M5 Max, Metal, 844 × 390 CSS pixels at DPR 3. The route alternates living room, east and hall cameras every five seconds, with nine moving mice including three bots and one first-person seeker swinging. Each preset recorded 3,601 animation frame intervals in 60 seconds after a three-second warmup. Calls and triangles are renderer peaks including FXAA where enabled. Texture bytes estimate uploaded scene textures including float bone maps, excluding render targets and shadow maps.

| Preset | Buffer | Peak calls | Peak triangles | Texture bytes | Mean ms | Median ms | p95 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 633 × 292 | 60 | 46,429 | 1,051,562 | 16.67 | 16.7 | 16.7 |
| Medium | 1266 × 585 | 62 | 46,431 | 1,051,562 | 16.67 | 16.7 | 16.7 |

Physical reference phones remain unmeasured. To repeat on a device, serve the repository through the development server on a trusted network. Open `/art-preview.html?profile=1&quality=low` and `/art-preview.html?profile=1&quality=medium` in landscape. Keep the tab foregrounded. Record the device, browser, thermal state and displayed JSON. The default viewport is fixed for comparison. Query parameters w, h and seconds override it.

## Geometry and download

Triangles include the bot antenna and, for the cat, net and 24 trail triangles. The floor shadow is a separate two-triangle plane. All roles use one skinned body draw. Cached tiers change at 8 and 15 m with ±0.5 m hysteresis.

| Role | Body bones | Near | Mid | Far |
| --- | ---: | ---: | ---: | ---: |
| Mouse | 38 | 2,388 | 1,280 | 666 |
| Seeker | 34 | 2,874 | 1,776 | 938 |
| Ghost | 27 | 1,844 | 972 | 502 |

Node 22 cold transfer measured 736,288 bytes with the rollback factory included against 728,253 bytes on main at 201990e, an increase of 8,035 bytes using the size checker’s Brotli settings. All character geometry and materials are generated in code. No new imports of third-party art. The existing CC0 evidence chain and byte-identical rebuild passed.
