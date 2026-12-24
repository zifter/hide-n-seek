## 1. The mouse stays with the game

- [x] 1.1 Take the pointer at the start of a round, at Go, with a key and once more after a refusal.
  Verify: `test/client/mouse-lock.test.ts`, whole rounds against Chrome's rules for the lock.
- [x] 1.2 A press of the mouse ends touch mode. Verify: the same file; Chrome with a touch and then a press.
- [x] 1.3 Only Space and Enter stay with a focused button. Verify: the same file.
- [ ] 1.4 The owner looks around with a real mouse in two rounds, with Esc and Resume between. Verify: by hand.
