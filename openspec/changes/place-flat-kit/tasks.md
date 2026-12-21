## 1. Place the kit

- [x] 1.1 Manifest entries for every asset the flat places. Verify: a test fails if a placement has
  no entry or the GLBs exceed 6 MB.
- [x] 1.2 Kit frame in `attachToSlot`, floor and shelf origins at floor level. Verify: each GLB,
  loaded with the game's loader and attached by `attachToSlot`, lies on its boxes (bounds for all,
  every vertex for furniture, most inner vertices on the inner walls); the same test fails with the
  old frame.
- [x] 1.3 Check in the browser: furniture drawn from its GLBs with the collision toggle over it,
  GLB requests in the network panel, no placeholder left.
