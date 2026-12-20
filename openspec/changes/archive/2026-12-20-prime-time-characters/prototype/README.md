# Seeker motion study

This historical review attachment uses the pre-production character factory. Run it at commit 95a5f5e. For the shipped rigs use [the production comparison](../review/README.md). Nothing in the shipped app imports this directory. The old panel calls the branch's real makeSeeker, makeNet and netSwingPose. The right panel uses original scripted geometry with the same net. The capture baseline was f7ea30e. Both panels share the camera, light and grid. The grid moves at 3 m/s in run. Fifteen warm-up frames let the old mixer settle. Swing begins at F9, wind-up ends at F13.5, sweep ends at F21.

From the repo root after npm ci, serve the study without the Worker plugin.

```sh
node --input-type=module -e 'import {createServer} from "vite"; const server=await createServer({configFile:false,server:{port:5207,host:"127.0.0.1",strictPort:true}}); await server.listen()'
```

Open [idle](http://127.0.0.1:5207/openspec/changes/prime-time-characters/prototype/?clip=idle), [run](http://127.0.0.1:5207/openspec/changes/prime-time-characters/prototype/?clip=run) or [swing](http://127.0.0.1:5207/openspec/changes/prime-time-characters/prototype/?clip=swing). For deterministic review use the following in a second shell with Chrome and ffmpeg installed. Playwright stays in the scratch directory.

```sh
study="$PWD/openspec/changes/prime-time-characters/prototype"
out="$(mktemp -d)"
echo "$out"
cp "$study/capture.mjs" "$out/"
cd "$out"
npm install --prefix . playwright-core@1.66.1
node capture.mjs
sh "$study/export.sh"
```

Each clip produces a 30 fps MP4, 20 fps GIF and six-pose PNG with source frame numbers. The 42-frame run shows three prototype cycles. The old 15-frame cycle has a different period, so compare inside the cut. Examine the handle through the paw, stance against the moving grid, eye line, ear clearance and cap overlap. The new panel intentionally omits the sweep trail to expose the grip. The bag has a keyed follow-through. The study is unbatched, has elastic limbs and does not measure phone performance. No downloaded art.
