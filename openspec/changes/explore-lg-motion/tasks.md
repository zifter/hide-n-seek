# Tasks

Phase 5 of 5, an experiment. Needs phases 1-4.

## 1. Turntable

- [ ] 1.1 Deck collision (two rows of 15 overlapping 0.6 m squares), quantised angles from a committed table, rotation carry with deck-space anchors; verify with physics tests: support at every quantised pose (0.1°) for a mouse and a cat along the deck, the swept corners within the 5.4 m pit, no camera rotation
- [ ] 1.2 Schedule (9 s aligned, 3 s turning), lips, pit steps; verify `level:check --level halt --tiers LG` with the flag on: swept clearance with the lip exceptions, docking at 0° and 90° (gap and step at most 0.05 m), the 3 s out-of-reach stretch, pit exits
- [ ] 1.3 Bots ride the deck by the schedule; verify with bot tests

## 2. Crate hoist

- [ ] 2.1 Crate arc (translation only, 8 s cycle), riders (mice and carriers), crate steps kept for the cat; verify with physics and engine tests and `level:check` for LG with the flag on (arc clearance, 1 s out of reach)

## 3. Flag and decision

- [ ] 3.1 The `experimental-motion` level feature (off by default; static alternatives when off); verify `level:check` for LG with the flag off and on
- [ ] 3.2 Galaxy A52 and iPhone 11 on dressed LG with motion on; server benchmark; comfort and fun playtests; verify the reports and the playtest notes
- [ ] 3.3 The owner's decision per mechanism (keep with the flag on, or drop); verify: the decision is recorded

## Workflow follow-up

- Archive after the decision. No production change without the owner's approval.
