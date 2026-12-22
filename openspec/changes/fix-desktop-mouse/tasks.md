## 1. Fix

- [x] 1.1 Desktop input on pointerdown, Babylon scene input detached. Verify: unit tests with a cancelled pointerdown; in a browser a click on the game view fires mousedown and takes pointer lock.
- [x] 1.2 Lost pointer lock in a round opens pause; Resume takes the lock again. Verify: by hand on desktop Chrome and Safari after merge.
