## 1. Fallback

- [x] 1.1 Drag to look, retry on every press, click as the action after a refusal. Verify: unit tests
  with a refusing browser, and in a production build with `requestPointerLock` rejecting.
- [x] 1.2 The hint names the mouse until the pointer is locked. Verify: HUD view test; screenshot.
- [ ] 1.3 Mouse look and the net click in Safari. Verify: by hand, noted in the PR.
