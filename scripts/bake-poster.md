# The picture behind the first screen

`public/assets/env/room-still.webp` is a screenshot of our own game. Make it again when the living
room changes: run `npm run dev`, open the title screen in a window of 1792x640 (as wide as the widest phones) at pixel ratio 1 with
High graphics and reduced motion (no dust), wait for the room, and run this in the console within the
first look (the camera is put back to its first moment):

```js
const { stage } = __nooks, c = stage.camera;
stage.scene.onBeforeRenderObservable.clear();
c.position.set(6.5, 1.1, 4.6); c.rotation.set(0.22, -2.2, 0); stage.scene.render();
stage.engine.getRenderingCanvas().toBlob((b) => open(URL.createObjectURL(b)));
```

Save it and convert it: `cwebp -q 32 -m 6 -sharp_yuv room.png -o public/assets/env/room-still.webp` (at most 60 KB).
