# Tasks

- [x] 1.1 Bots join the rotation when one human is connected; verify with engine tests: a host alone with three bots seeks once every four rounds, two humans with bots still alternate between themselves, and the solo roles keep their behaviour (Mouse, Cat, Take turns)
- [x] 1.2 (review of PR #29) Bots joining the rotation carry no backlog: at a round start each connected bot counts at least one turn fewer than the human with the fewest, so after a human leaves the remaining human seeks again after one turn of each bot; the results shop previews the next seeker with the room's own rule, so a lone human whose next round has a bot seeker can buy hider items; verify with engine tests

## Workflow follow-up

- Archive after merge.
