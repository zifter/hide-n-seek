# Nooks playtest checklist

This checklist covers the tasks of `add-playable-mvp` that need real devices and people: 5.2, 8.3,
8.4, 8.5 and 9.7. Record results in the implementation PR (or a follow-up PR). Change shared
constants only with the owner's sign-off.

## Setup

```sh
npm ci
npm run dev -- --host          # LAN: phones on the same Wi-Fi open http://<LAN-IP>:5173
npm run tunnel                 # mobile data: prints https://<random>.trycloudflare.com; restart dev after
npm run bots -- --room ABCD --count 9            # fill room ABCD with walking bots
npm run bots -- --count 9 --start                # or let the bots create a room and auto-start rounds
```

- Open the game with `?debug=1` (remembered for the tab; development builds always have it), then
  Pause → Developer → **Show FPS** shows the frame rate, the median frame time and the share of
  frames over 50 ms (last 120 frames).
- The first `npm run dev` writes `.dev.vars` with your LAN addresses. If your IP changes, delete
  `.dev.vars` and restart.
- Reference phones: a Galaxy A52-class Android (Snapdragon 720G) and an iPhone 11.

## 5.2 Early phone performance (10 avatars)

1. Create a room on desktop, note the code.
2. `npm run bots -- --room CODE --count 8`, then join from the reference Android phone (10 players
   in total with the desktop).
3. Start a round and play 3 minutes on the phone with Show FPS on.
4. Repeat on the iPhone 11.

| Device | Network | Median FPS | Frames > 50 ms | Notes |
|---|---|---|---|---|
| Galaxy A52 class | LAN | | | |
| iPhone 11 | LAN | | | |

Pass: median ≥ 30 fps and < 5% of frames over 50 ms.

## 8.3 Full-round phone test under live network load

One full 10-player round (30 s hiding + 210 s seeking) with the reference Android phone as a
player and 9 more clients (bots plus at least one more phone or browser), with disguises and
pranks in use. Run it once over Wi-Fi (LAN address) and once over mobile data (tunnel URL).

| Run | Median FPS | Frames > 50 ms | Max snapshot gap (bots report) | Disconnects | Notes |
|---|---|---|---|---|---|
| Wi-Fi | | | | | |
| Mobile data | | | | | |

The bots print `snapshots`, `maxGap` and `disconnects` every 30 s; about 10 snapshots/s is expected.

## 8.4 End-to-end playtest with 4+ humans

Two desktop browsers (Chrome and **Firefox**) and two phones (one **iOS Safari**, one **Android
Chrome**) over LAN. Two full rounds. Tick each item:

- [ ] Create a room, share the link, join from all four devices; a taken color is unavailable
- [ ] A net catch in front; a miss behind; a two-hider swing
- [ ] A disguise that gets caught and a disguise that survives
- [ ] A ghost prank that distracts the seeker (door, lamp, falling prop)
- [ ] A cheese delivery; a carrier caught (the cheese drops, the seeker gets +1)
- [ ] A dropped piece returns after 20 s
- [ ] A timeout win
- [ ] Shop: participation coins, a mousetrap that holds a hider, a popper reveal, a spare charge
- [ ] A page reload mid-round (same role and position, no teleport)
- [ ] A hider's phone locked during seeking: caught in grace at the last position
- [ ] A duplicated tab: the old tab shows "Open in another tab"; "Play here" takes the slot back
- [ ] A late joiner sees only the seeker until the next round
- [ ] The host leaves: the next player becomes host
- [ ] A server restart mid-round (stop and restart `npm run dev`): everyone rejoins
- [ ] Touch: joystick + look with two thumbs; a notification or app switch during a drag leaves no
      stuck input; no crouch button for any role; ghost up/down; the item button swipe never uses an item
- [ ] Touch laptop or tablet: the touch controls appear on the first touch
- [ ] Phone: fullscreen/landscape on round start (Android), rotate hint in portrait
- [ ] Russian and English UI on different devices in the same room

## 8.5 Gameplay tuning

Record findings; change constants only with the owner's sign-off.

- Hiding 30 s vs 45 s; the seeking-length table (110 s at 4 players, 210 s at 10); seeker win rate
  per player count, compared with the simulation in the game design document.
- Disguise: can the seeker spot the flaw in about 10 s of attention, but not at a glance? Is
  45 s / 60 s recharge / 40% speed fun?
- Ghost pranks: distracting but not spoiling? Include a session with 8 ghosts and 2 living players.
- Equal-speed chases around two-exit loops: can a hider escape, can the seeker corner?
- Every hiding spot reachable standing (jumps, gaps under furniture; there is no crouch): checklist per room (kitchen, pantry, hall,
  living room, attic, garden).
- Two-thumb play on a phone per role: hider (move + turn + transform + cheese), seeker
  (move + turn + swing), ghost (fly + turn + up/down + prank).
- Is the 0.15 s wind-up dodgeable? (May grow to about 0.25 s.)
- Cheese with 4 and 10 players: how many pieces get delivered, three runners at once, each spot's
  no-jump route to a hole, whether the seeker camps the holes, whether cheese victory is reachable
  but not easy.
- Scores compared only after every player has had the same number of seeker turns.

## 9.7 Economy playtest (4 and 10 players)

- What gets bought? Do mousetraps decide rounds? Mousetraps near cheese runs?
- Do trailing players catch up (rotation-based leader surcharge, participation coins)?

## Kitchen pilot (shared task group 1)

The pilot of `redesign-house-level`, `add-solo-bots` and `rich-house-art`: the kitchen of the
redesigned house as a standalone level, dressed with the new art, playable solo with bots.

```sh
npm ci && npm run assets:fetch    # the locked CC0 sources (only needed to rebuild the art)
npm run dev -- --host             # .dev.vars gets BOTS_ENABLED=1 and DEV_TOOLS=1
```

- Start screen → **Play solo / Играть одному** → role and number of bots → Start. The art starts
  loading when the panel opens.
- Pause → **Graphics** (Auto, Low, Medium, High) and **Show graphics stats** (draw calls,
  triangles, GPU memory by category: textures, geometry, render targets, shadow map).
- Dev-only tick timings of a room: `GET /api/dev/timings/<CODE>` (needs `DEV_TOOLS=1`).
- Checks: `npm run level:check`, `npm run assets:check`, `npm run assets:check-level`,
  `npm run size:check`, `npm run bench:bots`.

### Gray-box kitchen playtest (redesign-house-level 1.5)

Two desktop players and one phone in a kitchen room (create a solo room with 1 bot, then share the
link; the friends join as players from the next round). Play three rounds. Record:

- hiding spots used, found or never found; jumps that felt fiddly on the phone (the counter 0.9 m,
  the plate rack from the scuttle, the spice shelf from the counter front);
- time to first and last catch; whether the closed doors read as closed;
- whether the mouse hole behind the dresser reads as a hole from 3 m.

### Bots in the kitchen (add-solo-bots 1.9)

One round as the mouse (bot seeker) and one as the seeker (bot mice), on desktop and on a phone:
stuck bots, bots that see through walls, bots that never move, fun.

### Reference phone measurement (rich-house-art 1.7)

On a Galaxy A52-class Android (Chrome, remote debugging: `chrome://inspect`) and an iPhone 11
(Safari, Web Inspector → Timelines → Memory):

1. Solo, mouse, 9 bots (10 characters), quality Medium, Show graphics stats on.
2. Play at least 190 s from the round start. Every 10 s note the frame time (Show FPS), draw calls,
   triangles, GPU bytes by category (stats overlay) and the total tab memory (Android: Memory panel
   or `performance.measureUserAgentSpecificMemory()`; iPhone: Memory timeline).
3. Minute-1 sample: median of 50-70 s; minute-3 sample: median of 170-190 s; growth at most 10%.
4. Repeat at Low.

| Device | Quality | Frame median / >50 ms | Draw calls | Triangles | GPU tex / geo / RT / shadow | Tab memory min-1 / min-3 |
|---|---|---|---|---|---|---|
| Galaxy A52 class | Medium | _to measure_ | | | | |
| Galaxy A52 class | Low | _to measure_ | | | | |
| iPhone 11 | Medium | _to measure_ | | | | |
| iPhone 11 | Low | _to measure_ | | | | |

Desktop Chrome in Pixel 7 emulation (not a phone GPU; numbers for comparison only) are in the
pilot PR description.

## Interface cost probe (redesign-game-ui)

With `?debug=1`, also in production builds, `window.__nooksDebug.hudStats()` returns, per frame tag
(no moment, catch, caught, round end, results, title), the frame count, median, p95 and maximum
interface time in ms, the maximum whole-frame time and DOM writes per second for the whole session.
`window.__nooksDebug.stats()` returns the graphics numbers. Without the flag neither exists.

## The house, tier S (redesign-house-level 4.1)

The ground floor and the cellar of the redesigned house as one gray-box level (`grandma-house`),
with both mouse holes (sunroom and jam cellar), the cellar stair and the pantry slot. Start a solo
room on it from a dev server: `http://localhost:5173/?level=grandma-house` → Solo (the `level`
parameter works in dev builds only; without it solo rooms play the kitchen pilot). Play at least
one round as the mouse and one as the seeker on desktop and one of each on a phone (touch
controls), and note:

| Check | Desktop | Phone | Notes |
|---|---|---|---|
| Seeker finds the under-furniture spots (sofa, tables, console, boot bench, workbench) without crouching | | | |
| Mouse reaches the risky spots (console, piano, mantel, sideboard, pantry top shelf, washer, workbench) by the step routes | | | |
| Carrying cheese to the nearer hole (12.5-18.5 m): counter, kitchen table, sacks, hearth, coal bin | | | |
| The pantry slot and the crate stair used as an escape to the cellar | | | |
| The cellar stair walked both ways; the seeker spawn in the hall feels central | | | |

## Solo play with bots (add-solo-bots 5.3)

Dev server with bots on (`BOTS_ENABLED=1`, `DEV_TOOLS=1` in `.dev.vars`), on desktop and on a phone
(touch controls), in Russian and in English. Open the console and run `__nooks.botDebug(true)` to
see each bot's role, state, path and what it sees (dev builds only).

1. **Play solo** as the mouse, 5 bots, at each difficulty (easy, normal, hard), one round each:
   - fairness: the cat never walks straight to you through walls, never reacts to a prank or a
     hider it could not see, and a still mouse in a clever spot survives an easy cat more often than
     a hard one;
   - the cat checks hiding spots, jumps to check high ones, chases what it sees and misses now and
     then (more on easy);
   - stuck bots: any bot that stands still for more than 10 s outside its hiding spot, walks into a
     wall, or jitters in place (note where, with the debug overlay on);
   - after you are caught: ghost bots float near the cat and prank, never hover on a hiding mouse.
2. **Play solo** as the cat, 5 and 9 bots, each difficulty:
   - mice spread to different spots, disguise at prop clusters, flee when you come close looking
     their way, and try cheese runs when you look away or are far; a carrier drops the cheese when
     you rush at it;
   - hard mice are harder to find than easy ones; note the round outcomes.
3. **Take turns** with 3 bots for four rounds: you and each bot seek once.
4. **Change settings** on the results screen: switch to hard; the next round starts at once with
   hard bots and the scores carry over.
5. **Friends**: a friend opens the solo link with 5 bots (all bots stay), then with 9 bots (the
   newest bot leaves, its leave notice shows); a friend who joins mid-round watches and plays the
   next round in a bot's place.
6. **Host controls** in the lobby and on the results screen: bots −/+, difficulty, who seeks, bots
   seek too; a quick double tap is rejected politely ("too fast").
7. Fun per difficulty (1-5) for both roles, with notes. Record the results in the PR.

## The Branch-Line Halt, tier S (add-halt-s-tier 3.2 and 3.4)

The halt is private: only a development server offers it. Measure it **dressed**, after the art
(PR #25, `add-halt-art`) is merged; gray-box numbers are not representative.

### Setup

```sh
git pull && npm ci
npm run dev -- --host          # phones on the same Wi-Fi open http://<LAN-IP>:5173
```

- First run: `.dev.vars` gets your LAN addresses (delete it and restart if the IP changes).
- **Stress harness URL** (one phone, 10 players in tier S): `http://<LAN-IP>:5173/?level=halt&tier=S&debug=1`
  → **Practice with bots** → Mouse, **9 bots**, Normal → Start.
  - `level=halt` picks the map.
  - `tier=S` makes every round tier S, whatever the player count. A 10-player room would otherwise
    play tier L.
  - `debug=1` enables the developer tools.

  The `level` and `tier` parameters work on development servers only.
- In the round: Pause → Developer → **Show FPS** and **Show graphics stats**.
- Logging: on Android, Chrome remote debugging (`chrome://inspect`) with the Memory panel. On the
  iPhone, Safari Web Inspector → Timelines → Memory. In the console of either,
  `window.__nooksDebug.hudStats()` gives the maximum whole-frame time per frame tag, and
  `window.__nooksDebug.stats()` gives the draw calls, triangles and GPU bytes.

### 3.2 Reference phones

Devices: a **Galaxy A52**-class Android (Snapdragon 720G, Chrome) and an **iPhone 11** (Safari). On
each, at quality **Medium** and then **Low**:

1. Start the stress-harness room as above and play as the mouse. Ride the parcel belt, run through
   the hall, the café and the corridor, and use the ticket hatch.
2. Play at least **180 s** from the round start: one round is 30 s of hiding and 120 s of seeking, so
   continue into the second round.
3. Every 10 s note the frame median and the share of frames over 50 ms (Show FPS), plus the draw
   calls and triangles (stats).
4. Record the tab memory at minute 1 (the median of 50-70 s) and at minute 3 (170-190 s).
5. Note any hitch right after a round starts: the maximum frame time from `hudStats()` in the first
   10 s of each round.
6. Then one round as the **cat**, at Medium only.

| Device | Quality | Role | Frame median (fps) / > 50 ms | Max frame in the first 10 s of a round | Draw calls / triangles | Memory min-1 / min-3 | Notes |
|---|---|---|---|---|---|---|---|
| Galaxy A52 class | Medium | mouse | _to measure_ | | | | |
| Galaxy A52 class | Low | mouse | _to measure_ | | | | |
| Galaxy A52 class | Medium | cat | _to measure_ | | | | |
| iPhone 11 | Medium | mouse | _to measure_ | | | | |
| iPhone 11 | Low | mouse | _to measure_ | | | | |
| iPhone 11 | Medium | cat | _to measure_ | | | | |

To pass, at Medium on both phones:
- a median of 30 fps or more;
- fewer than 5% of frames over 50 ms;
- no frame over 200 ms after a round starts;
- memory growth from minute 1 to minute 3 of at most 10%.

Already measured without a phone (add-halt-s-tier 3.3):
- **Server tick on the halt's S tier with 10 players:**
  - `npm run bench:bots -- --level halt --tier S`: p99 0.51 ms;
  - the Workers-runtime benchmark (`test/worker/bench.test.ts`): `onTick` p99 1.0 ms, against the
    12 ms budget.
- **CI:** each of the halt's four level jobs takes 2-3.5 min.

### 3.4 Playtest

Who and what:
- **People:** 3-5 players (tier S is for 2-5), at least one on a phone (touch) and one on desktop.
  If fewer people come, fill the room with bots.
- **Room:** on the development server, the host creates a room with friends. In the lobby map row
  they pick **Branch-Line Halt** («Полустанок»). It is offered only on a development server, and
  only to clients that support the belt: every current client does.
- **Rounds:** at least 3 rounds in each role per person, about 45 minutes.

Record, per round:
- **Camping:** can the cat camp the staff corridor (three doors: ticket office, hall, kitchen),
  or does a mouse always get round?
- **Reading the way home on a phone:** do mice find the two holes (the platform west end and behind
  the range in the café kitchen) without help? How long does a first carry take?
- **The belt:**
  - riding it west;
  - walking against it;
  - jumping on and off;
  - carrying cheese on it;
  - any rubber-banding or snap-back (a position correction) while on or near it;
  - whether the cat on a phone can walk both walkways beside it with the joystick (touch
    steering).
- **Routes and spots:**
  - the ticket hatch behind the clerk's desk and the café pass gap (mouse only);
  - the timetable shelf by the crate steps, and the stove's warming shelf;
  - hide spots never found, or found every time;
  - times to the first and the last catch.
- **Readability of the night look:** light per room, the stove and the counter as landmarks, the
  belt's direction.
- **Fun**, for both roles, in a sentence.

| Round | Players (phones) | Seeker | Caught / delivered | First / last catch | Corridor camped? | Belt issues | Notes |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |
