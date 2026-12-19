# Design: Redesign the game interface

## Context

Current state (main at e6c4b5d), measured and screenshotted before this plan:

- Screens are built with `h()` in `src/client/ui/{start,panels,shop}.ts`; styles are one 125-line
  `style.css` with a dark grey theme. No router: `App.route()` clears the root and rebuilds.
- The HUD is a set of text lines in `Game.updateHud()` (role word, "Прячемся 0:27", one status line
  joined with "·", notices, a hint, FPS and graphics stats lines). It writes `textContent` only
  when the text changes, which is cheap and must stay so.
- Touch controls (`src/client/input/touch.ts`) are round 64 px buttons with words ("Присесть",
  "Взять", "Прыжок", "Спрятаться"), a fixed joystick and a 48 px "Пауза".
- There is no role reveal, no catch or ghost moment, no round-end banner and no transition.
  Phases switch instantly.
- Pause holds player settings and developer toggles ("Show FPS", "Show graphics stats").
- There is no sound at all.
- Download today (`npm run size:check`): JS 180.0 KB Brotli (budget 439.5), CSS 2.2 KB
  (budget 19.5), HTML 0.2 KB (budget 19.5), fonts 0 (budget 0), first visit total 401 KB
  (budget 7,813).

The characters are fixed by `rich-house-art`: mice with the player color on a scarf and a small
backpack, a big ginger cat in a nightcap with a butterfly net, a translucent ghost mouse. Crouching
is removed from the game (owner decision of 2026-12-19); a separate change removes it from rules
and physics.

Mockups of every screen for desktop (1440x900) and phone (360x640 and 390x844 portrait for menus,
844x390 landscape for rounds), in Russian and English, are outside the repository, in
`/Users/bob/nooks-media/ui-designer-2026-12-19/b/` (listed in the PR), together with a
transitions prototype and videos. The three direction studies the owner chose from are in
`/Users/bob/nooks-media/ui-direction-2026-12-19/`. Where text and mockup differ, this text wins.

**Owner decisions (2026-12-19).** The first plan's cozy look read as "made for little kids". The
owner chose direction B «Прайм-тайм» (a mad evening TV game show) as is, with these fixed choices:
"кот" everywhere ("ловец" retired), haptics on by default with a settings toggle, the 12 player
colors unchanged, and a pre-rendered title still in the B style.

Review history: the first version (5ce4f7e) was reviewed by Codex Astra. This version gates tasks
on PR #10 and `add-solo-bots`, adds host controls on results, human-only color locks and bot
replacement, corrects catches, outcomes, coins and aggregate results, gives terminal results
precedence over the ghost entry, adds spectator, rejoin, host migration and pause-reset states
and tests, reflows swatches for 360 px, adds browser tests, direct-link loading and enforced size
limits.

## Goals / Non-Goals

Goals:
- One loud, cheeky, adult "evening TV show" style that sits on top of the 3D kitchen and stays
  legible during a chase.
- A player always knows who they are, what to do now, how much time is left, and what just
  happened (catch, cheese, phase change), and the funny moments get a stage (catch, results).
- Phones first: everything works by thumb, in landscape during rounds and in either orientation in
  menus, with safe areas.
- Russian first, English equal.
- Motion that explains state changes, never delays play, stays inside a per-frame budget on the
  reference phone, and respects reduced motion.
- Stay inside the download and frame budgets with room to spare.

Non-goals: see the proposal's "Out of Scope".

## Decisions

### D1. Visual language: «Прайм-тайм»

Every round is an episode of the live evening show «Кто съел сыр?», broadcast from the kitchen.
Mice are the contestants, the ginger cat in the nightcap is the reigning champion, and an unseen
studio audience gasps and cheers. The interface is TV broadcast graphics: an "В ЭФИРЕ" bug, an LED
timer, a scoreboard, starbursts, a replay, a trophy ceremony. It is loud, slanted and outlined, and
it is cheeky rather than cute: no mascots, no pastel, no rounded "cushions".

Tokens (CSS custom properties in `src/client/ui/tokens.css`, the only place colors live):

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--stage` | `#14101C` | backgrounds, bugs, button edges, outlines | — |
| `--white` | `#FFFFFF` | panels, light buttons | `--stage` on it 19.0:1 |
| `--magenta` | `#FF2E88` | primary actions, live, the cat's danger | white text 3.6:1 (large and bold only), `--stage` text 5.2:1 |
| `--cyan` | `#22D3EE` | mice, secondary actions | `--stage` text 10.6:1 |
| `--lemon` | `#FFE14D` | cheese, highlights, LED digits, starburst | `--stage` text 14.4:1 |
| `--orange` | `#FF7A1A` | warnings, last seconds | `--stage` text 7.3:1 |
| `--ghost` | `#B9C6F2` | ghosts | `--stage` text 11.5:1 |
| `--scrim` | `rgba(20,16,28,.72)` | dimmed 3D view behind cards | — |

- Body text is always `--stage` on a light fill or white on `--stage`, so contrast holds; white on
  magenta is used only for bold text of 18 px or more (WCAG large text, 3:1).
- Shapes: panels are white with a 4 px `--stage` outline and an 8 px hard offset shadow, skewed by
  -6° (content counter-skewed so text stays upright). Bugs (HUD labels) are small skewed plates
  with a 3 px outline. Buttons are round-ended arcade buttons with a 4 px outline and a 7 px dark
  "sole" that drops to 2 px when pressed. Nothing is blurred; shadows are hard.
- Text over the 3D world always sits on a bug or a panel, never on a bare text shadow.
- Icons: one inline SVG sprite, 24 px grid, 2.6 px `--stage` strokes, shown inside colored circles
  or bugs: play, friends, gear, pause, close, back, copy, share, crown, bot, wifi-off, cheese, star
  (coins), clock, mouse, paw, net, trap, popper, mask (disguise), jump, up, down, sparkle (prank),
  trophy, replay, sound, sound-off, vibrate, globe, quality, motion, check, lock, hole, rotate.
  Drawn in this repository (MIT).
- Signature elements: the bulb marquee frame of the logo, the starburst, the "▶ ПОВТОР" bug, the
  LED digits, the podium.
- Illustrations: no mascots. Roles are shown as emblems (an icon in a colored circle: mouse in
  cyan, paw in lemon for the cat, sparkle in ghost blue). The title uses a pre-rendered still of
  the real kitchen dressed as a TV set (D12).
- Player colors: the 12 colors of `PALETTE` stay. They appear as a 20 px outlined dot before the
  name and as the swatches on the join form; never as the only cue (names always shown).

#### Typography: no extra font

Decision: ship no font. The display style is the heaviest system sans in uppercase:
`"Arial Black", "Avenir Next", "Helvetica Neue", "Segoe UI", Roboto, system-ui, sans-serif` at
weight 900 (Avenir Next Heavy and Helvetica Neue Condensed Black on Apple, Roboto Black on
Android, Arial Black or Segoe UI Black on Windows; all have Cyrillic). LED digits use the system
monospace at weight 800 with a glow (`text-shadow`, small areas only). Body text in panels uses
`system-ui` at 700-800.

Why not Russo One: a Latin + Cyrillic subset is about 20 KB of WOFF2. The `fonts` budget is 0 and
the CI limits in D14 do not include it; the style is carried by outlines, skew, color and
uppercase, which survive any heavy system face (checked in the mockups with the macOS and Roboto
fallbacks). The cost would also add a font swap on the first paint. If the owner later wants the
same letterforms everywhere, the trigger is a browser screenshot diff between platforms that the
owner rejects; then a Russo One subset can be added with a 22 KB `fonts` budget, an OFL license
entry, `font-display: swap` and preload on the title only.

Sizes: 12, 14, 16, 20, 26, 34, 44, 64, 96 px (title wordmark). Uppercase with +0.01em tracking for
display, normal case for sentences in panels. Numbers use `tabular-nums`.

### D2. Screen map and router

A small router in `src/client/ui/router.ts` owns one "screen" and a stack of "overlays", and runs
transitions between them (D7). Screens are functions `(root, ctx) => Screen` with `enter()`,
`update(view)` and `leave()`. No framework.

```
boot ─▶ title ─┬─▶ solo ──────────────────────────────┐
               └─▶ friends ─┬─▶ (create) ─▶ lobby ◀─┐ │
link /ABCD ─▶ join ─────────┘   (join code) ─▶ join ─┘ │
                                                       ▼
lobby ─▶ [loading] ─▶ round: reveal ─▶ hiding ─▶ seeking ─▶ round-end ─▶ results ⇄ shop
                                                    │ catch / caught ─▶ ghost
results ─▶ (next round) reveal …  |  (to lobby) lobby  |  (solo: change settings) solo
overlays on any screen: settings, pause (round), connection, error, rotate
```

- URL: `/` is the title, `/ABCD` is a room (join form or the room). "Play solo" and "Play with
  friends" are not URLs; the browser Back button closes the top overlay first, then goes back one
  screen inside the menus, and from a room shows a "Leave the room?" confirm instead of leaving.
- Round screens (reveal, hiding, seeking, round-end) are layers over the 3D canvas; results and
  shop are cards over the dimmed, slowly orbiting 3D view (the existing results camera).
- The router never rebuilds a screen on every room update: screens get `update(view)` and patch
  their own nodes. Language changes re-render the current screen in place.

### D3. Layout system

- Units: CSS px; `100dvh` with a `100vh` fallback; `env(safe-area-inset-*)` on every edge element.
- Menus (title, solo, friends, join, lobby, results, shop, settings, errors): a centered card
  column, max width 480 px; on viewports wider than 900 px the lobby and results use two columns
  (players | settings or shop). Phones in portrait get a full-height sheet with the primary button
  pinned to the bottom in the thumb zone; in landscape the same sheet scrolls with the primary
  button pinned to the right column.
- Rounds: landscape on phones (rotate hint in portrait, as today). HUD zones are fixed:
  top-left (role, mice left), top-center (timer), top-right (cheese, coins, pause), center
  (reticle, banners), bottom-center (hints and the desktop action bar), bottom-left (joystick
  zone, touch), bottom-right (action cluster, touch). No HUD element may enter the joystick or
  action cluster zones; the bottom-center hint is limited to 46% of the width on phones and wraps
  to two lines rather than reaching the action cluster.
- Touch targets at least 48x48 px with 8 px spacing; primary actions in rounds 76-88 px.

### D4. Screens

Every screen lists its states; strings are in RU/EN dictionaries (D8).

1. **Boot splash** (`index.html`, inline CSS and SVG, within the `html` limit): stage black, the
   "НОРКИ!" wordmark in a bulb frame (CSS dots, no image) and an LED-style progress bar while the
   JS loads. Replaced by the title without a flash (the title draws the same wordmark at the same
   place).
2. **Title**: the pre-rendered still of the kitchen set (D12) with spotlight beams, the "НОРКИ!"
   wordmark in a bulb marquee, the bug «Вечернее шоу «Кто съел сыр?»», two arcade buttons «В
   эфир с друзьями» (magenta, primary) and «Репетиция в одиночку» (cyan; hidden when the server
   has no bots), a bottom-left bug «● Прямой эфир · сегодня в кухне», and small bugs for language
   and settings.
3. **Solo setup** (owned by `add-solo-bots`, drawn here): «Репетиция»: three role panels (Мышь /
   Кот / По очереди) with emblems, a bots stepper (−/+, 1-9, default 5) showing contestant dots,
   difficulty (Легко / Нормально / Сложно), «Начать репетицию». While art loads, the button fills
   like an LED bar with the percentage. Remembered on the device (existing key).
4. **Play with friends**: «В эфир с друзьями»: «Создать комнату» (primary) and «Войти по коду»:
   four letter tiles (auto-advance, paste of a full code or link fills all, uppercase, the
   24-letter alphabet only, a wrong letter shakes its tile and shows «В кодах нет букв O и I»),
   «Войти». States: creating, not found, rate limited, network error.
5. **Contestant card** (join form, also reached by a link): the room code, a live contestant
   card that shows the chosen color dot and name, name field ("Как тебя зовут?", max 16), 12 scarf swatches, "Войти в комнату". Errors
   inline under the field. Color rules: the form locks exactly the colors the room lookup
   reports as taken (`takenColors`); which colors count as taken, including the human-only rule of
   `add-solo-bots`, is the server's decision, so the form needs no bot or owner data. Swatches are
   6 per row from 420 px of width and 4 per row below, each at least 48 px, so the form fits a
   360 px phone. States from the room lookup and the join answer:
   - round running: "Идёт выпуск — посмотришь из зала и сыграешь в следующем";
   - room full: the "room full" error card (D4.21) from the join answer, whatever the reason;
   - a join into a room that was full only because of bots needs nothing before the join: the
     lobby feed shows the bot leaving (D4.6), and mid-round the player is a restricted spectator
     (D4.23) like any late joiner. The lookup has no bot, owner or reservation fields today
     (`engine.lookup()` returns phase, player count, taken colors and level), and this change adds
     none;
   - direct link: the art starts loading here (house-art "Loading with a fallback"), shown as a
     thin LED bar under the card with the percentage, "Пробуем ещё раз (1/2)" on a retry
     and, after the second failed retry, "Мебель не загрузилась — сыграем в коробках" without
     blocking the join.
6. **Lobby**: room code as four big letter tiles, "Копировать ссылку" (shows "Скопировано" for
   2 s) and, where `navigator.share` exists, "Поделиться"; the player list (scarf stripe, name,
   chips: ты, хозяин (crown), бот, не в сети, лидер, "ждёт раунда" for a reservation); "Начать"
   with its disabled reason ("Нужно хотя бы 2 игрока") and the hint "Лучше 4 и больше — добавить
   ботов?". Guests see "Ждём, когда хозяин начнёт" with a «Скоро в эфире» countdown-style bug. Art loading
   progress shows as a thin LED bar under the code.
   - **Host room controls** (the same panel in the lobby and on the results screen, D4.17): bot
     count stepper (within capacity), bot difficulty, who seeks (по очереди / всегда я / не я)
     with "боты тоже ищут". While reservations exist, "+" is disabled with "Сначала зайдут
     ждущие игроки". Controls are drawn only for the host; a request the server ignores leaves
     the shown value unchanged at the next room state.
   - **Bot replacement**: the UI infers nothing; it shows the existing leave and join notices
     (the bot leaving, the human joining) and redraws colors from the next room state.
   - **Host migration**: when the host changes (grace expired, `advance` host event), the panel
     and the start/next buttons appear for the new host and disappear for the old one at the
     next room state, open host menus close, and the feed shows "Теперь хозяин: Саша".
7. **Loading** (art not ready when a round starts): a small bug «Ставим декорации… 64%»
   over the fallback boxes; the round is never held back.
8. **Role reveal** (round start, everyone): a skewed panel zooms in (punch, D7) with the role
   emblem, «ТЫ — КОТ!» (lemon) or «ТЫ — МЫШЬ!» (cyan), one goal line («Найди и поймай всех мышей.
   Пояс чемпиона на кону» / «Спрячься, пока кот спит. Потом тащи сыр в норку: три куска — и
   победа»), and the three controls that matter for the current input (key caps on desktop, icon
   buttons on touch). Visible 1.6 s, then it shrinks into the role bug at top-left. Any key, click
   or tap dismisses it early; it never blocks movement (the mouse can run while it is showing; a
   tap that dismisses it is not also a joystick or look input).
9. **Hiding, mouse**: the LED timer shows «ПРЯЧЬСЯ! 0:24» in cyan; the last 5 seconds flip with a
   tick; at 0 a banner «КОТ ПРОСНУЛСЯ!» for 1.2 s. The shop is not shown to mice during hiding
   (they bought between rounds).
10. **Hiding, cat («Закулисье»)**: the stage is dark with a single spotlight on the cat's emblem,
    the bug «Чемпион за кулисами», the big LED countdown, a tip bug («Мышь-тапок чуть-чуть дрожит
    — присмотрись»). The seeker shop is a panel on the right (desktop) or behind a «Лавка» button
    (phone). At 3, 2, 1 the digits punch; at 0 a striped wipe (D7) opens the kitchen with the
    banner «ИЩИ!».
11. **HUD, mouse (seeking)**: top-left bugs «● В ЭФИРЕ» and «УЧАСТНИК: МЫШЬ» and the feed
    (at most 3 bugs); top-center the LED timer in a lemon frame (magenta in the last 15 s);
    top-right bugs: mice left «🐭 4/5» (icon), cheese «1/3» (lemon), coins (star), pause. Desktop
    action bar at bottom-center: three arcade buttons with key caps: «Q Маскировка» (cyan, charge
    ring and count badge; while disguised «Назад» with a draining ring), «E Сыр» (lemon, hold
    ring; «Бросить» while carrying), «Space Прыжок» (white). Carrying cheese adds a cheese badge
    to the role bug and the hint bug «Неси сыр в норку! Зал не дышит». Caught in a trap: an orange
    bug «КАПКАН! 3» above the action bar.
12. **HUD, cat (seeking)**: a lemon ring reticle with a dark outline that fills while the net
    winds up and turns grey during cooldown; same top bar with the role bug «ЧЕМПИОН: КОТ» and a
    magenta warning bug at 2/3 cheese («Ещё один сыр — и чемпион теряет пояс!»); item buttons at
    the bottom (desktop: «1-5 выбрать · Q/ПКМ применить», count badge; touch: item button above
    the net button, swipe to switch).
13. **HUD, ghost**: the role bug «ВНЕ ИГРЫ: ПРИЗРАК» in ghost blue, a light blue edge tint, the hint
    bug «Шали рядом с котом — зал любит хаос», prank button with a cooldown ring, up/down on touch;
    the top bar stays so ghosts can follow the score.
14. **Catch moment** (everyone still playing, including the cat): a lemon starburst pops at the
    upper center for 0.9 s with «В САЧКЕ!» and the names caught by that swing, from the server's
    `caught` message: one name («ПУГОВКА ВЫБЫВАЕТ»), two («ПУГОВКА И MAX ВЫБЫВАЮТ»), or more («В
    САЧКЕ СРАЗУ ТРОЕ!»), plus «…С СЫРОМ!» when the message's carrier flag is set. The flag means the
    mouse carried a piece or had dropped one within the last second (`isCarrierCatch`), so the
    copy claims only that the mouse was caught with cheese, not that a piece fell just now. A
    bottom bug shows the audience («ЗАЛ: «ОООО!» · ОСТАЛОСЬ 3»). It shows no points: catch and
    carrier points are credited only at the round end. The starburst sits in the upper third, away
    from the reticle and the controls, and never takes input. 10 confetti pieces burst from the
    starburst (D7). The cat also gets a 40 ms vibration. The mice-left count drops per caught mouse.
15. **Caught, mouse → ghost («ПОВТОР»)**: from the catch the player has no mouse body (the server
    made them a ghost), and ghost controls go live at 1.6 s at the latest. Timeline: 0-0.3 s freeze
    with the «В САЧКЕ!» starburst; 0.3-1.5 s the local catch replay (D17) under the «▶ ПОВТОР»
    bug: the last 0.6 s before the catch played at 0.5x (1.2 s of wall time) from a broadcast
    camera; 1.5-1.6 s a wipe opens the ghost view, and ghost controls are live; then a panel «ТЫ
    ВЫБЫВАЕШЬ — НО НЕ ИЗ ШОУ: летай сквозь стены и шали рядом с котом» shows for 2 s without
    blocking input. Any tap skips straight to the ghost view with controls live. Reduced motion:
    no replay and no starburst motion; one 150 ms crossfade to the ghost view at 0.3 s.
    **Terminal results win**: if the same server update (or one arriving before the ghost view
    opens) ends the round, the ghost entry is cancelled: the freeze may finish, the replay and the
    ghost panel are skipped, and the round-end banner and results follow at once. Any phase
    moment still running when results arrive is finished in its final state and removed.
16. **Round end**: the world freezes, a striped wipe brings in a banner with the outcome, and the
    results open 1.6 s after the round end at the latest (any tap opens them at once). Budget:
    when the round end interrupts a caught player's freeze, the freeze finishes first (at most
    300 ms) and the wipe is shortened to 120 ms; otherwise the wipe takes 240 ms. The rest of the
    1.6 s is the banner hold, and an optional replay is fitted inside it (below).
    Outcomes (shared `Outcome`): `seeker` «ЧЕМПИОН СОХРАНЯЕТ ПОЯС!», `hiders` «МЫШИ ПОБЕДИЛИ!»,
    `cheese` «СЫРНАЯ ПОБЕДА!», `none` «ВСЕ УЧАСТНИКИ СБЕЖАЛИ. ПОБЕДИТЕЛЯ НЕТ», `abandoned`
    «ЧЕМПИОН ПОКИДАЕТ СЦЕНУ. ПОБЕДИТЕЛЯ НЕТ», `cold` «ТЕХНИЧЕСКИЙ ПЕРЕРЫВ: РАУНД ПРЕРВАН» (no
    points and no coins). If the last catch or the last delivery ended the round and this client
    has replay data for it (D17), the banner sits over «▶ ФИНАЛЬНЫЙ МОМЕНТ», played at 0.5x and
    sized to the time left: `replay = min(680, (1600 - freezeLeft - wipe) / 2)` ms of buffer, where
    `freezeLeft` is the part of the caught freeze still running (0-300 ms) and the wipe is 120 ms
    when `freezeLeft > 0`, else 240 ms. So 680 ms after a plain end (1360 ms of wall time), 590 ms
    when a full freeze must finish (1600 - 300 - 120 = 1180 ms), and never more than 680 ms when
    only part of the freeze remains (for example 50 ms left: (1600 - 50 - 120) / 2 = 715, capped at
    680). If less than 400 ms of continuous data fits, no replay.
    Otherwise the banner just holds.
    Restricted spectators always get the banner without a replay (owner decision).
17. **Results («Табло» and «Церемония»)**: the outcome title in the wordmark style with
    confetti; on the left the scoreboard panel «ТАБЛО · РАУНД 3»: my row first and highlighted
    (lemon) with my round total only («+10»), then all players sorted by round points with color
    dot, role icon, status («НЕ ПОЙМАЛИ», «В САЧКЕ НА 1:12», «ВНЕ ИГРЫ С 1:40»), cheese count,
    «+points» counting up from 0 over 600 ms (instant with reduced motion) and the total; the
    leader's crown. There is no per-rule breakdown: `ResultEntry.points` is an aggregate, so the
    UI never invents one. On the right the trophy ceremony (D18): up to 3 award cards, each with a
    trophy in a colored circle, the award title in quotes and the reason («Саша · 2 куска до
    норки»), shown one after another (300 ms apart). Coins: the bug «★ +2 за участие» only for
    players who earned them by the room-economy rule (the seeker and every hider who did not
    forfeit, ghosts included; never restricted spectators, never after `cold`), amount from
    `results.coins`. Abandoned: the cat's row says «ВНЕ СЦЕНЫ» with +0. Restricted spectators
    are listed under «В ЗАЛЕ» without points or coins.
    Buttons: host «Следующий выпуск!» (magenta, primary), «В лобби» and the host room controls
    (D4.6) in a collapsible «Боты и кто ищет» panel; guests «Ждём ведущего… то есть хозяина»;
    solo: «Ещё выпуск!» and «Изменить настройки». On phones the scoreboard, the ceremony and the
    shop are three tabs («Табло», «Награды», «Лавка») with the primary button pinned to the bottom;
    on desktop the scoreboard is the left column and the right column shows the ceremony, then the
    shop (a «Лавка» bug switches the right column to the shop at once).
18. **Shop (between rounds and the cat's nap)**: header "Лавка" with my coins; a line saying who I
    shop for ("Ты ищешь в следующем раунде" / "Для мышек"); item cards: icon, name, one-line
    effect, price in coins (leader price marked "цена лидера"), owned "1/2", a "Купить" button
    with disabled reasons as text ("Не хватает монет", "Лимит", "Лимит кота за раунд"); the cat's
    round cap as a small meter. Reserved items appear as stickers under the header.
19. **Settings** (from the title gear and from pause): sections Графика (Авто, Низкая, Средняя,
    Высокая — segmented, Auto default), Звук (volume slider, mute switch), Управление (mouse or
    touch sensitivity slider with value, invert vertical look), Язык (Русский / English),
    Вибрация (switch, on by default; hidden where the browser has no Vibration API), Доступность
    (reduce motion: Как в системе / Вкл / Выкл). With the debug flag only: a "Для
    разработчика" section with Show FPS and Show graphics stats. Changes apply at once and are
    remembered.
20. **Pause** (Esc or the pause button; the round keeps running): a card with "Пауза — раунд идёт"
    and the live timer, "Продолжить" (primary), "Настройки", "Как играть" (the controls card of
    the role), "Выйти из комнаты" (asks "Точно выйти? Раунд продолжится без тебя").
    **Phase changes while paused**: on any role or phase change (hiding → seeking, caught →
    ghost, round end) all held input is cleared (keys, joystick, held buttons, take hold) as for
    touch interruptions, so nothing is stuck on resume. Pause stays open across hiding → seeking
    and caught → ghost with the "Как играть" card switched to the new role; a round end closes
    pause and shows the results.
21. **Reconnect and errors**: reconnecting is a top-center toast "Переподключаемся…" with a
    "no signal" bars icon, gameplay stays visible. Blocking states are a centered panel with a role emblem and one
    clear action: another tab ("Игра открыта в другой вкладке" → "Играть здесь"), new version
    ("Игра обновилась" → "Перезагрузить"), room closed ("Комната закрылась" → "На главную"),
    connection lost ("Связь потерялась" → "Попробовать снова" and "На главную"), room not found,
    room full, rate limited, bots unavailable, color just taken (inline on the join form).
    **Rejoin**: a tab that still holds a token for the room (page reload) skips the join form and
    shows a short "Возвращаемся в комнату…" card until the welcome, then lands on the current
    phase without replaying the role reveal for a round already in progress. If the token has
    expired (slot gone), the join form opens with "Твоё место освободилось — зайди снова" and the
    last name and color filled in.
22. **Rotate** (phone in portrait during a round): stage-black panel with a rotating phone icon,
    «Поверни телефон: шоу идёт в широком формате».
23. **Restricted spectator** (late joiner during a round): only what the restricted view carries
    (realtime-sync "Restricted spectator view"): the timer, the seeker's role chip, the delivery
    count and the scoreboard. No mice-left heads with colors, no feed lines about carriers or
    pickups, no hints about hiders. A card "Ты в игре со следующего раунда" stays at the bottom;
    the role reveal is not shown. The HUD view model is built from the restricted room view
    and never reads fields the server does not send.

### D5. HUD implementation

- HUD components live in `src/client/ui/hud/` and get a `HudView` (plain object computed each frame
  in `Game` from room state and local state: role, phase, seconds left, mice left and total,
  delivered, wallet, charge state, net state, items, prank cooldown, hold progress, held, notices,
  hint). Each component diffs its previous view and writes to the DOM only on change; rings
  update a single CSS custom property on one element.
- Numbers that change every frame (rings) are rounded to 1% steps, timers to whole seconds, so
  DOM writes stay at a few per second.
- Rings are SVG circles with `stroke-dashoffset` (small paint areas, no layout).
- Notices (joins, catches, cheese) become a short feed at the top-left under the role chip: at most
  3 visible, 4 s each, with `aria-live="polite"`.
- No `backdrop-filter` during rounds (costly on phones); menus may use it on desktop only.

### D6. Touch controls (no crouch)

- Joystick: floating; it appears where the left thumb lands inside the left 40% of the screen
  (below the top bar) and returns to a resting position bottom-left. Base 120 px with a 4 px white
  outline on a dark translucent fill, knob 52 px lemon with a dark outline.
- Right side drag turns the camera (unchanged).
- Action cluster, bottom-right, an arc around the primary button, all arcade buttons with an icon
  and a short uppercase label (10-12 px) inside:
  - Mouse: primary «Маска» 92 px cyan (charge ring, count badge, turns into «Назад»), «Сыр» 68 px
    lemon (hold ring; «Бросить» while carrying), «Прыжок» 68 px white.
  - Cat: primary «Сачок» 92 px magenta (wind-up and cooldown ring), «Прыжок» 68 px, item button
    68 px lemon above the net (count badge, swipe to switch, never uses on swipe).
  - Ghost: primary «Шалость» 84 px ghost blue (cooldown ring), «Вверх» and «Вниз» 68 px stacked.
- Pause: 48 px bug-shaped button at top-right inside the safe area.
- Disabled buttons stay in place (no layout jump) at 45% opacity with the reason shown as the
  hint bug on tap.
- Pressed state: the button drops onto its sole (translateY 5 px) and brightens.

#### Haptics

On by default (owner decision), with a «Вибрация» switch in settings. It uses the Vibration API
where it exists (Android browsers; iOS Safari has none, so the switch is hidden there). Patterns:
button press 8 ms, last 5 seconds of hiding 10 ms per tick, own catch as the cat 40 ms, being
caught 20-40-20 ms, round win 30-60-30 ms. At most one pattern per 250 ms. Decision: haptics are controlled
only by the «Вибрация» switch and are not suppressed by reduced motion (vibration is not on-screen
motion; players who want neither turn both off). They never carry information that is not also
shown.

### D7. Motion system

- Tokens: `--dur-1: 100ms` (taps, toggles), `--dur-2: 180ms` (screens in), `--dur-3: 240ms`
  (wipes, panels), banners hold up to 1.2 s; easing `--ease-out: cubic-bezier(.2,.8,.2,1)`,
  `--ease-punch: cubic-bezier(.34,1.7,.6,1)` (zoom punches and starbursts only),
  `--ease-in: cubic-bezier(.5,0,1,1)` for exits.
- Only `transform` and `opacity` are animated. The Web Animations API runs them, so every animation
  can be `finish()`ed or `cancel()`ed.
- The show's moves:
  - Zoom punch: 1.15x → 1 with overshoot, 240 ms (reveal panel, LED digits at 3-2-1, outcome
    title).
  - Striped wipe: a skewed panel of 4 colored stripes (magenta, lemon, cyan, stage) sweeps across
    in 240 ms; the new screen is revealed behind it. Used between menu screens, at «ИЩИ!» and at
    the round end. One layer, transform only.
  - Starburst: one SVG polygon, scale 0.4 → 1 with a 6° turn in 200 ms, hold, fade out 150 ms.
  - Confetti: at most 10 DOM pieces for a catch and 24 for results (D7 slots), each a small rotated
    rectangle animated with one WAAPI keyframe set (fall and spin), 900 ms, removed at the end.
    No canvas, no physics.
  - LED flip: digits change with a 100 ms vertical squash.
  - Replay: the 3D replay (D17) with the «▶ ПОВТОР» bug and two thin scan lines (CSS).
- Screen transitions: the striped wipe or a 180 ms fade and rise; at most 240 ms. A new navigation
  finishes all running transitions at once and starts from the final state, so double taps never
  stack.
- Phase moments (reveal, «КОТ ПРОСНУЛСЯ!», «ИЩИ!», catch, caught → ghost, round end) are timed
  overlays that never take input away from a player who controls a body. The caught player has no
  body from the catch on; their freeze is at most 0.3 s and ghost controls are live within 1.6 s
  (D4.15). The round end opens the results within 1.6 s (D4.16).
- Animation slots (a fixed pool; a request beyond its slot reuses or skips, never queues):

  | Context | Slots | Use |
  |---|---|---|
  | Round, HUD | 3 | LED flip, one ring pulse, one feed bug entering |
  | Round, moment | 13 | starburst 1, crowd bug 1, confetti 10, banner or wipe 1 |
  | Results | 36 | title 1, rows 5 (staggered), award cards 3, confetti 24, jolt 1, buttons 2 |
  | Title and menus | 20 | wordmark punch 1, bulb chase 1 (one background animation), screen wipe 1, buttons 2, confetti 15 on «В эфир» |

  Overlapping catches share the moment slots: a new `caught` message while a starburst is up
  restarts the same starburst with the merged names («В САЧКЕ СРАЗУ ТРОЕ!»), keeps its confetti
  running and adds none. A phase moment that starts during another one finishes the older one in
  its final state first. The HUD slots are never taken by moments, so the timer keeps flipping.
- Per-frame budget on the reference phone (Galaxy A52 class): during a phase moment the
  interface's own work (animation setup, style changes, confetti) stays under 1.0 ms per frame
  median, its 95th percentile under 2.0 ms, and it never adds a frame over 50 ms; at most 16
  animated elements at once during a round (3 + 13 slots). Measured per moment, not as a rolling
  average: the probe tags every frame with the moment that is running and reports, per moment
  kind, the sample count, median, p95 and maximum interface time and the maximum whole-frame time
  (D14), plus the same for frames without a moment.
- No camera shake during play for anyone still in control; a 2-frame screen jolt only on the
  results title.
- Reduced motion: when `prefers-reduced-motion: reduce` or the setting says so, every movement
  becomes a 120-150 ms crossfade; punches, wipes, starburst motion, confetti, LED flips, count-ups,
  the jolt and the replay are off (the starburst appears without motion; the replay is skipped).
- The inventory of all transitions with durations, element counts and reduced-motion variants is
  kept in `src/client/ui/motion.ts` so tests can assert the limits (D13).

### D8. Russian first

- Russian strings are written first, in the voice of an over-the-top show announcer: short,
  cheeky, uppercase for headlines, informal "ты"; English mirrors the meaning and the joke, not
  the words. Jokes tease the situation, never a player: no insults, no "loser" pile-ons, no crude
  or sexual humour, no swearing, no blood or alcohol; safe to stream.
- Glossary (fixed in `src/client/i18n/glossary.md`): кот (the seeker, everywhere; "ловец" is
  retired; in show lines also «чемпион»), мышь / мыши (hiders; "участник" in show lines),
  призрак (ghost), норка (mouse hole), сыр, маскировка (disguise), сачок (net), лавка (shop),
  монеты (coins), очки (points), хозяин комнаты (host; "ведущий" only in jokes), раунд (in show
  lines «выпуск»), в эфире (live), выбывает (is out), повтор (replay), награды (awards).
- Plurals: `tp(key, n)` uses `Intl.PluralRules` with per-language forms (`one`, `few`, `many`,
  `other` in Russian; `one`, `other` in English): "1 мышка, 2 мышки, 5 мышек".
- Gendered forms: the Russian past tense depends on gender, which the game does not know. Rule: no
  gendered verb or adjective next to a player, including "you". Use nouns, the present tense or
  impersonal plural instead: "Пуговка в сачке!" (not "Попалась"), "В сачке!" (not "Поймана!"),
  "Сыр в норке: Пуговка", "Пуговка уходит", results "не поймали" / "поймали на 1:12" / "вне игры
  с 1:12". A unit test scans the Russian dictionary for past-tense forms next to `{name}`.
- Text fit: each screen is checked with the longest string in each language and with a 16-letter
  name made of wide letters ("ЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩ"). Buttons allow two lines on phones; pills and
  chips never wrap and truncate names with an ellipsis.

### D9. Sound cues

- `src/client/ui/sound.ts` synthesizes about 12 short cues with Web Audio oscillators, noise and
  envelopes (no files): tap, toggle, countdown tick, "go" stinger, buzzer (catch), "оооо" crowd
  (filtered noise swell), cheese delivered (ding), replay whoosh, applause burst (results),
  fanfare (win), sad trombone (lose). Each under 700 ms.
- The audio context starts on the first user gesture (autoplay rules). Master volume (default 70%)
  and mute are settings. Sounds never carry information that is not also shown.

### D10. Settings model

`Settings` becomes `{ mouseSensitivity, touchSensitivity, invertY, quality, volume, muted,
haptics, reduceMotion: "system" | "on" | "off" }` with `haptics: true` by default.
`toggleCrouch`, `showFps` and `showStats` are dropped from saved player settings; old saved values
are ignored on load (unit tested). Debug toggles live in a separate per-tab debug state (D11).

### D11. Debug flag

- `?debug=1` on any URL turns debug on for the tab (`sessionStorage`), `?debug=0` turns it off;
  development builds (`import.meta.env.DEV`) are always debug.
- Without debug: no FPS line, no graphics stats line and no developer section in settings, even if
  an old saved setting asks for them. `docs/playtest.md` is updated to use `?debug=1`.
- With debug: the FPS and stats lines render in a small monospace pill at the bottom-left above
  the joystick zone, outside all HUD zones.

### D12. Loading

- Boot splash as in D4.1, from the HTML, before the JS runs.
- Art loading (`loadArt`, one shared load) starts and shows progress where `rich-house-art`
  says it starts: the solo setup (start button fill), a direct room link (join form bar, D4.5)
  and the lobby (bar under the code); if a round starts first, the round toast (D4.7).
- A failed download is retried twice (house-art); each retry shows "Пробуем ещё раз (n/2)" in the
  same place, and after the last failure a one-line toast "Мебель не загрузилась — играем в
  коробках" while the fallback boxes stay; play is never blocked.

### D12a. Title still

- The title background is a pre-rendered still of the dressed kitchen lit as a TV set (owner
  decision): no live 3D on the title, so phones do not render while idle.
- Produced by `scripts/ui/title-still.ts`: it opens the production build of the game in headless
  Chrome (Playwright, as in `scripts/ui-shots.ts`), loads the kitchen with a fixed camera and the
  High quality preset, hides the HUD, captures 1600x900 and 800x450 frames and encodes them to
  WebP (quality 80). Expected size about 90 KB and 30 KB. Files go to `public/ui/` with a
  provenance entry (generated in this repository from the level's CC0 art and the level hash).
- The title paints at once with CSS (stage black, spotlight gradients, the wordmark) and fades the
  still in when it has loaded; phones get the 800x450 file through `srcset`. A CI check compares
  the level hash in the provenance entry with the current level stamp and fails when the still is
  stale. `size:check` counts the files in a new `ui-images` category limited to 130 KB.

### D13. Accessibility

- Contrast: text 4.5:1 or more (checked by a unit test over the token pairs actually used), large
  numbers 3:1 or more.
- Keyboard: all menus work with Tab, Enter, Esc; visible focus ring (3 px cheese outline with
  cocoa inner line). Esc closes overlays.
- Never color alone: roles have icons and words, players have names, disabled buttons have a
  reason.
- `aria-live` for notices and countdown milestones (not every second); dialogs use
  `role="dialog"` with focus moved in and restored on close.

### D14. Budgets and measurement

Baseline, pinned: a production build of main at e6c4b5d (`npm run size:check`): JS 180.0 KB
Brotli, CSS 2.2 KB, HTML 0.2 KB, fonts 0. Group 1 commits it as `size-baseline.json` (commit,
bytes per category and per UI file) and `size:check` prints the delta against it; the baseline
changes only in a commit that says why.

Dedicated CI limits (enforced by `npm run size:check`, which CI already runs):
- All interface code moves under `src/client/ui/` (including the HUD now in `game.ts` and the
  touch layout). `size:check` measures it from the production source maps: the generated code that
  the maps attribute to `src/client/ui/`, Brotli-compressed together, as a derived `ui` category
  in `size-budget.json` limited to 30 KB (icons included). It is a sub-measure of `js` and not
  added to the total. (A separate `ui` chunk was tried first; the bundler's chunk groups pulled the
  interface's imports, including three.js, into it, so the source-map measure replaced it.)
- `css` drops from 20,000 to 10,240 bytes and `html` from 20,000 to 3,584 bytes (boot splash).
- `fonts` stays 0. The overall `js` category (450,000) stays for the rest of the game.
- A unit test for `size-check.ts` builds a bundle with a source map and checks the attribution,
  the limit and that a build with no interface code fails.

| Budget | Limit | Measured today | How it is checked |
|---|---|---|---|
| Interface code (Brotli, from source maps) | ≤ 30 KB | 0 before; 8.6 KB after group 2 | `size:check` derived category `ui` (CI) |
| CSS (Brotli) | ≤ 10 KB | 2.2 KB | `size:check` category `css` lowered (CI) |
| HTML with boot splash (Brotli) | ≤ 3.5 KB | 0.2 KB | `size:check` category `html` lowered (CI) |
| Fonts | 0 bytes | 0 | category `fonts` (CI) |
| Title stills (WebP) | ≤ 130 KB | none | `size:check` category `ui-images` (CI) |
| Interface work during a phase moment (reference phone) | ≤ 1.0 ms median and ≤ 2.0 ms p95 per frame over moment-tagged frames only, no frame over 50 ms added (maximum reported) | none | `__nooksDebug.hudStats()` on phones; browser test with 4x CPU throttling (CI) |
| Animated elements at once | ≤ 16 in a round (3 HUD + 13 moment), ≤ 36 on results, ≤ 20 on the title | none | motion inventory test and browser test counting `document.getAnimations()` (CI) |
| Replay buffer | ≤ 2.5 s, ≤ 32 KB | none | unit test |
| HUD work per frame on the reference phone | ≤ 0.5 ms median | not measured (text HUD) | production build with `?debug=1`: `window.__nooksDebug.hudStats()` over a 3-minute round; playtest table |
| DOM writes per second in a round (no input) | ≤ 30 | not measured | unit test with a fake clock over a simulated round view (CI) |
| Screen transition | ≤ 240 ms | none | unit test over the motion inventory (CI) |
| Phase moments | ≤ 1.6 s each; caught freeze ≤ 0.3 s, ghost controls ≤ 1.6 s; results ≤ 1.6 s after the round end | none | unit test over the motion inventory (CI) |
| Touch targets | ≥ 48 px, primary ≥ 76 px | 48-92 px | browser test on real layout (CI, D15) |
| Text contrast | ≥ 4.5:1 | ~12:1 (light on dark) | token contrast test (CI) |

`window.__nooks` stays development-only (`main.ts`). For measurements on phones with production
builds, the debug flag (D11) exposes a small read-only probe `window.__nooksDebug` with
`hudStats()` (per tag: no moment, catch, caught, round end, results, title; for each the frame
count, median, p95 and maximum interface time, the maximum whole-frame time and DOM writes per
second, kept for the whole session, not a rolling window) and the existing
graphics `stats()`. Without the flag it does not exist (tested on the production build).

The phone reference devices are the ones in `docs/playtest.md` (Galaxy A52 class, iPhone 11).

### D15. Testing

Unit tests (Vitest, happy-dom, in CI):
- Per screen: renders in both languages without missing keys, shows the right controls for host
  and guest, disabled reasons, and error states.
- Router: the transition from each screen to each allowed next screen, Back button behaviour,
  rapid double navigation ends on the last screen with no leftover nodes.
- HUD: `HudView` from room fixtures for mouse, cat, ghost and restricted spectator in hiding and
  seeking; DOM writes counted; no crouch control exists in any role.
- Room flows on the UI with a fake socket:
  - restricted late spectator: HUD built from a restricted view fixture shows no hider data, no
    reveal, the "next round" card; results list them without points or coins;
  - direct rejoin with a stored token goes straight to the current phase without the join form
    or a reveal replay; an expired token returns to the join form with the notice and the last
    name and color;
  - host migration: host controls move to the new host in the lobby and on results, open host
    menus close, the feed line appears;
  - pause across phase changes: with pause open, hiding → seeking, caught → ghost and round end
    each clear held input (no movement after resume), and a round end closes pause;
  - catches: one, two and three names in one `caught` message, carrier flag, no points shown;
  - terminal precedence: a catch that ends the round goes to round end and results without the
    ghost view; results arriving during any phase moment finish it;
  - results for every `Outcome` including `none`, `abandoned`, `cold`; coin chips only for
    eligible players; aggregate totals only;
  - join form: exactly the lookup's `takenColors` locked, the "room full" card for any full
    rejection (including 3 reservations), direct-link art progress, retry and fallback with a
    failing loader.
- Replay: the buffer stores only rendered entities and drops samples older than 2.5 s; a catch
  with no samples for the caught mouse shows the banner only; the replay is cut at the 1.6 s
  hand-over, skipped by a tap and with reduced motion; restricted spectators never get one.
- Awards: `awardsFor()` over fixtures for every rule, ties, the 3-award cap, one tease per player,
  no awards for forfeits and spectators, and results without `stats` giving no new-stat awards.
- Haptics: patterns per event with a fake `navigator.vibrate`, the 250 ms rate limit, the switch,
  and no switch where the API is missing.
- Motion: every entry in the inventory is within its budget; with reduced motion all durations
  are ≤ 150 ms and no transform animation is used.
- i18n: same keys in both dictionaries, plural forms for 0, 1, 2, 5, 11, 21, 22, 25 in Russian,
  alphabet checks, the gendered-form scan.
- Settings: loading old saved settings with `toggleCrouch`, `showFps`, `showStats`.
- Debug flag: overlays and `__nooksDebug` absent without the flag, present with it.

Browser tests (Playwright, Chromium and WebKit, new CI job `npm run test:ui`):
- A UI harness page (`test/ui-harness/`, served by Vite in the test, never in the production
  build) renders every screen and HUD from fixtures, in both languages.
- Viewports 360x640, 390x844, 640x360, 844x390 and 1440x900. Safe areas are simulated by the
  harness setting the `--safe-*` tokens (all edge placement uses them; in the game they come
  from `env(safe-area-inset-*)`) to a 47 px landscape notch and a 34 px home bar; the test checks
  that the joystick zone, HUD pills and buttons are inside the safe rectangle.
- Long names (16 wide letters, `ЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩЩ` and `WWWWWWWWWWWWWWWW`) in both languages: no
  element overflows its box (`scrollWidth <= clientWidth` on pills, chips, buttons, rows) and HUD
  zones do not intersect.
- Touch targets: every control's box is at least 48x48, primary at least 76.
- Focus: keyboard-only create, join, settings and start; visible focus ring; Esc closes the top
  overlay; focus is restored.
- Reduced motion: with `emulateMedia({ reducedMotion: "reduce" })` and with the in-game switch,
  `document.getAnimations()` during each transition has only opacity keyframes of ≤ 150 ms.
- A screenshot script (`scripts/ui-shots.ts`, not in CI) uses the same harness to capture every
  screen for PR review (files go outside the repository).

### D16. Delivery plan and dependencies

Dependencies (checked before each group starts, recorded in its PR):
- **PR #10 `remove-crouch`** must be merged before group 1.4 (settings without `toggleCrouch`;
  `touch.ts` still reads it today) and before group 3.2 (touch controls). Until then this change
  does not touch crouch code.
- **`add-solo-bots` tasks 2.2 and 3.1-3.3** (room state fields for bots, protocol messages
  `setBots`, `setSeekerMode` and `nextRound { settings? }`, bots in rooms with colors and
  replacement, solo setup, seeker modes) must be merged before the UI for the solo setup with
  difficulty and take turns (2.4), and host room controls in the lobby (2.6) and on results (4.1).
  The join form needs no G2 data (D4.5). Today `shared/protocol.ts` has no
  bot commands. Parts of those screens that do not need them (layout, code, players, start)
  may ship first behind the absence of the fields.

Implemented in four PRs after approval, each green in CI and reviewable alone:
1. Tokens, components, icon sprite and show graphics (bulbs, starburst, wipe), router with transitions, settings and debug flag,
   UI chunk and size limits, i18n plural helper and glossary, the UI harness and browser test job.
2. Menus: boot, title, solo, friends, join, lobby, settings, errors, rejoin.
3. Round: HUD components for all roles and restricted spectators, touch controls without crouch,
   reveal, hiding, catch, ghost, round-end, rotate, pause, sound cues.
4. Results with the trophy ceremony and shop with host controls, the title still, polish,
   screenshot set in both languages, playtest numbers.
5. Server statistics for the three new awards (D18): engine counters, `ResultEntry.stats`, DO
   tests. Independent of groups 1-4; the awards that use them light up when both are merged.

### D17. Catch replay (client-side, no new server data)

- Source: every client keeps a ring buffer of the render states it already draws, sampled at
  20 Hz after interpolation, for the last 2.5 s: for each avatar it renders, position, yaw, pitch,
  animation state, and exactly the look it rendered (a disguised hider is stored as its prop and
  variant with the shared wobble seed, never as the mouse underneath), and carried cheese; plus
  this client's own camera-only data (the cat's own first-person pose, its net swing and catch
  feedback, which are local and not avatars) and the cheese events it received (`pickup`,
  `drop`, `deliver`, with the hole of a delivery taken from the map).
- Scope, so a replay never shows more than the player was allowed to see at the time:
  - every buffer is keyed by seat (the player id of this tab's join) and round id; samples from
    another seat or round are never used;
  - each sample records the permission it was drawn under (the role and phase of this client at
    that moment); a replay uses only samples drawn under the permissions of the current round
    before results arrived, and nothing the results reveal is ever added to it;
  - the buffer is cleared on rejoin (a new `welcome`), on a seat change (replacing a bot, an
    expired token), at every round start and whenever this client's role goes to `none`
    (`roleOf()` resets roles to none outside active phases);
  - the buffer is frozen the moment results arrive, before the game disposes remote avatars
    (`Game.setRoom()` clears them when play stops), so the final moment reads the frozen copy;
  - no interpolation across gaps, detected at the source. Today `InterpolationBuffer.sample()`
    exposes no source times and reports `stale: false` while it holds the last snapshot for up to
    250 ms, so it is extended (task 3.4a) to return `srcA` and `srcB` (the server times of the two
    snapshots used, equal when one is held) and `held: true` whenever render time is past the
    newest snapshot, independent of `stale`. Each 20 Hz replay sample stores these per remote
    avatar plus the local frame time. A sample is continuous only if `held` is false, `srcB - srcA`
    is at most 150 ms (snapshots come every 100 ms), and it follows the previous sample by at most
    100 ms of local time (a hidden tab or a long frame breaks it). The replay cuts at any break
    and shows only the later part; resampling never hides a gap because the check uses the source
    times, not the 20 Hz spacing. If less than 0.4 s of continuous data remains, there is no
    replay.
- Cost: about 10 avatars x 50 samples x 48 bytes = 24 KB of memory (capped at 32 KB), a few array
  writes per frame; no server work, no protocol change, no extra bandwidth. Rendering a replay
  frame costs the same as a normal frame (same scene, a different camera, avatars posed from the
  buffer while live snapshots keep being applied to the hidden live state).
- Catch camera: a broadcast camera at a fixed offset (2.2 m back, 1.4 m up) from the midpoint
  between the cat and the caught mouse, with the hider camera's wall collision, drifting slowly
  sideways; for the cat's own view the cat's recorded camera pose is used instead of an avatar.
- Delivery camera (cheese victory final moment): 1.5 m behind the courier's last recorded
  position along its approach direction to the hole and 0.8 m up, looking at the hole; used only
  if the courier was rendered by this client for the whole replay window, otherwise no replay.
- Timing: the caught player's replay plays the last 0.6 s before the catch at 0.5x, 0.3-1.5 s
  after the catch (D4.15); the final moment plays 590-680 ms of buffer at 0.5x under the round-end
  banner, sized by the formula in D4.16. It never plays for anyone still in control during a round; restricted
  spectators never get one (owner decision of 2026-12-19). Skipped with reduced motion, on a tap,
  and when no data exists.

### D18. Trophy ceremony and awards

Awards are computed on the client by one pure function `awardsFor(results, players)` in
`src/shared/awards.ts`, so every client shows the same awards. At most 3 per round, praise before
teasing, at most one teasing award per player, ties to the earliest-joined player, none for
restricted spectators, never for a forfeit (it may be a lost connection). Bots can win them.

| Award (RU / EN) | Tone | Rule | Data |
|---|---|---|---|
| «Сырный магнат» / "Cheese Tycoon" | praise | most deliveries, at least 1 | existing (`cheese`) |
| «Неуловимые» / "Untouchables" | praise | mice not caught, outcome `hiders` or `cheese` | existing (`status`) |
| «Пояс остаётся у чемпиона» / "Belt Stays Home" | praise | the cat, outcome `seeker` | existing |
| «Первый в сачке» / "First in the Net" | tease | earliest catch time | existing (`at`) |
| «Кот-пенсионер» / "Retired Cat" | tease | the cat, no catches, actual seeking time at least 60 s | new: `elapsedMs`; suppressed without it |
| «Самый бесполезный призрак» / "Most Useless Ghost" | tease | a ghost for at least 45,000 ms with 0 pranks | new: `ghostMs`, `pranks`; suppressed without them or when partial |
| «Мастер тапка» / "Slipper Master" | praise | longest measured time disguised, at least 20,000 ms | new: `disguisedMs`; suppressed when partial |
| «Сачок-мазила» / "Butterfingers" | tease | the cat with at least 5 swings and under 30% hits | new: `swings`, `hits`; suppressed when partial |

Time-based awards use only measured times in milliseconds, never the scheduled seeking length and
never the display field `ResultEntry.at` (seconds into seeking, rounded to 0.1 s). Both times are
computed exactly in the shared `endRound()` from the round state, which survives restarts:
- `Results.elapsedMs = min(endedAt, seekingAt + seekingMs) - seekingAt` (the actual seeking time,
  also after an early win; `Results.seekingMs` stays the planned length);
- `ResultEntry.ghostMs = min(endedAt, seekingAt + seekingMs) - caughtAt` for a caught mouse, with
  `caughtAt` the catch time in milliseconds the round state already stores (`hiders[id].at`).
  Example: a catch at 55 s of a 60 s seeking phase that runs to its end gives 5,000 ms.

New statistics (task group 5, a small server change; owner decision: kept, with no extra storage
writes and no new messages):
- The counters live only in the engine's memory (`vol.stats`), not in the round state and not in
  checkpoints, so a missed swing or a prank changes nothing that the Room compares and writes
  after each message (`room.ts` writes and rebroadcasts the room state only when its JSON
  changed). Counters: per hider `pranks` and `disguisedMs` (accumulated when a disguise ends and
  closed at the round end), for the seeker `swings` and `hits` (a swing that catches one or more
  mice is one hit).
- Completeness: the counters are complete only if this engine instance saw the whole round. A
  restart cannot prove that no prank or miss was lost after the last checkpoint, so any
  `restore()` of an active round (cold restart or hibernation wake) marks the round's counters
  `partial`, and the counter awards are not given for it. The round itself, `elapsedMs` and
  `ghostMs` are unaffected because they come from the round state.
- Finalization on every end path: the outcome is decided in shared code (`endRound()` via
  `checkEnd()` after a catch or delivery, the seeking deadline and grace expiries in
  `advanceState()`), which has no access to the engine's memory. So the engine folds the
  counters into `state.results` in `onRoundEnd()`, which every path reaches (the swing and
  delivery handlers call it after `checkEnd()`, and `advance()` calls it for each `roundEnd`
  event, including `hiders` at the deadline and `abandoned` when the seeker's grace expires),
  before `clearRoundVolatile()` and before the Room writes the state. Open disguise intervals are
  closed at that moment. When the last human leaves, the round ends with no results, so there is
  nothing to fold.
- The one exception is the cold abort in `restore()`: it calls `endRound(s, "cold", now)` and
  `clearRoundVolatile()` directly, without `onRoundEnd()`, and the memory counters are gone. On
  that branch the engine sets `Results.statsPartial = true` explicitly, gives no counters, and the
  award rules give no awards at all for `cold` (no points, no coins, no awards). `elapsedMs` and
  `ghostMs` are clamped at 0: a stale restart during hiding (seeking not yet started, so
  `seekingAt` is in the future) would otherwise give a negative time, such as -10,000 ms for a
  cold abort 20 s into the round with a 30 s hiding phase.
- Results fields: optional `ResultEntry.stats?: { pranks?, disguisedMs?, swings?, hits? }`,
  `ResultEntry.ghostMs?`, `Results.elapsedMs?` and `Results.statsPartial?`. The results message
  grows by at most about 50 bytes per player once per round. No other message changes; no write
  is added and checkpoints are unchanged. Old clients ignore the fields; without them, the
  awards that need them are not given. The spec delta adds this to `round-lifecycle`.

### D19. Copy deck (RU first, EN mirror)

Key strings; the full dictionaries follow the same voice. No gendered word next to a player name
or addressed to the player.

| Where | RU | EN |
|---|---|---|
| Title buttons | В эфир с друзьями · Репетиция в одиночку | Go live with friends · Rehearse solo |
| Title bug | Вечернее шоу «Кто съел сыр?» | Tonight's show: "Who Ate the Cheese?" |
| Lobby guest | Ждём, когда хозяин начнёт выпуск | Waiting for the host to start the show |
| Reveal | ТЫ — КОТ! Пояс чемпиона на кону · ТЫ — МЫШЬ! Три куска сыра — и победа | YOU'RE THE CAT! The champion's belt is on the line · YOU'RE A MOUSE! Three cheeses and you win |
| Hiding | ПРЯЧЬСЯ! · КОТ ПРОСНУЛСЯ! · Чемпион за кулисами · ИЩИ! | HIDE! · THE CAT IS AWAKE! · The champion is backstage · SEEK! |
| Hints | Держи E! Зал замер! · Неси сыр в норку! Зал не дышит · Мышь-тапок чуть-чуть дрожит — присмотрись | Hold E! The crowd gasps! · Get the cheese home! Nobody's breathing · A slipper that shivers is no slipper |
| Cat warning | Ещё один сыр — и чемпион теряет пояс! | One more cheese and the champ loses the belt! |
| Catch | В САЧКЕ! ПУГОВКА ВЫБЫВАЕТ · В САЧКЕ СРАЗУ ТРОЕ! · …С СЫРОМ! · ЗАЛ: «ОООО!» | IN THE NET! BUTTON IS OUT · THREE IN ONE SWING! · …WITH THE CHEESE!  · CROWD: "OOOOH!" |
| Caught | ▶ ПОВТОР · Ты выбываешь — но не из шоу | ▶ REPLAY · You're out, but not off the show |
| Ghost | ВНЕ ИГРЫ: ПРИЗРАК · Шали рядом с котом — зал любит хаос | OUT: GHOST · Prank near the cat, the crowd loves chaos |
| Outcomes | ЧЕМПИОН СОХРАНЯЕТ ПОЯС! · МЫШИ ПОБЕДИЛИ! · СЫРНАЯ ПОБЕДА! · ВСЕ УЧАСТНИКИ СБЕЖАЛИ · ЧЕМПИОН ПОКИДАЕТ СЦЕНУ · ТЕХНИЧЕСКИЙ ПЕРЕРЫВ | THE CHAMP KEEPS THE BELT! · THE MICE WIN! · CHEESE VICTORY! · ALL CONTESTANTS FLED · THE CHAMP LEFT THE STAGE · TECHNICAL BREAK |
| Results | ТАБЛО · НАГРАДЫ · Следующий выпуск! · В лобби · ★ +2 за участие | SCOREBOARD · AWARDS · Next episode! · Lobby · ★ +2 for playing |
| Statuses | НЕ ПОЙМАЛИ · В САЧКЕ НА 1:12 · ВНЕ ИГРЫ С 1:40 · В ЗАЛЕ | NOT CAUGHT · NETTED AT 1:12 · OUT SINCE 1:40 · IN THE AUDIENCE |
| Errors | Связь пропала — техническая пауза · Шоу открыто в другой вкладке · Студия закрылась · Студия переполнена | Signal lost: technical pause · The show is open in another tab · The studio has closed · The studio is full |

## Risks / Trade-offs

- **Heavy system fonts differ per platform.** Arial Black, Avenir Next Heavy and Roboto Black look
  different; the show style relies on outlines, skew and color, not on one typeface (D1 has the
  trigger for adding Russo One).
- **Loud style fatigue and clutter.** Moments are short and rare, the HUD during play stays calm
  (bugs and numbers only), and the loud graphics are reserved for catches, round ends and results.
- **Phone frame time during moments.** Bounded by element counts and the per-frame budget (D7) and
  measured with CPU throttling in CI and on the reference phones.
- **Frame cost of DOM HUD on phones.** Kept low by diffing and composite-only motion; measured in
  the playtest. If it fails, rings switch to a single canvas.
- **Coordination with crouch removal and bots.** Groups that touch crouch or bot protocol wait for
  PR #10 and `add-solo-bots` (D16). The plan PR changes no code.
- **Transitions vs. latency.** Phase moments overlap with gameplay; the caught freeze (≤ 0.3 s) and
  replay happen only after the server made the player a ghost, and ghost controls are live within
  1.6 s.
- **Copy for gendered Russian.** Neutral constructions read slightly formal in places; accepted to
  avoid misgendering players.

## Open Questions

None. Decisions recorded on 2026-12-19 (owner, delegated to the coordinator):
- The five questions of the first plan: no extra font (D1), the 12 player colors unchanged,
  "кот" everywhere, haptics on by default with a toggle, a pre-rendered title still.
- The three awards that need server counters (D18) stay, as task group 5, on the condition already
  in the plan: no extra storage writes and no new messages.
- Restricted spectators see the round-end banner without a replay (D17).
