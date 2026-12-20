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
owner first chose direction B «Прайм-тайм» (a mad evening TV game show) with these fixed choices:
"кот" everywhere ("ловец" retired), haptics on by default with a settings toggle, the 12 player
colors unchanged, and a pre-rendered title still.

**Owner decision (2026-12-20): interface v3.** The implemented «Прайм-тайм» look was rejected as
"bad" and "too AI-generated and recognizable": no story about TV broadcasts, just a good
interface. The approved replacement is the v3 direction (mockups, icon set and style sheet in
`/Users/bob/nooks-media/ui-v3-2026-12-20/`, approved as "интерфейс супер"): a calm, confident game
interface with no theme on top of the game. The fixed choices above stay. Everything in this
document about the visual layer and the copy follows v3; the logic (router, moments and their
timings, replay, awards, shop rules, results, server counters, budgets) is unchanged.

Review history: the first version (5ce4f7e) was reviewed by Codex Astra. This version gates tasks
on PR #10 and `add-solo-bots`, adds host controls on results, human-only color locks and bot
replacement, corrects catches, outcomes, coins and aggregate results, gives terminal results
precedence over the ghost entry, adds spectator, rejoin, host migration and pause-reset states
and tests, reflows swatches for 360 px, adds browser tests, direct-link loading and enforced size
limits.

## Goals / Non-Goals

Goals:
- One calm, clear interface for adults that takes its look from the game's own art, stays out of
  the way of the 3D scene and stays legible during a chase.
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

### D1. Visual language: interface v3

No theme on top of the game. The interface borrows the house's own colours and the low-poly
geometry of its models, keeps to the edges of the screen during play and speaks in short plain
sentences. What it avoids, from the owner's review: pill buttons, gloss and gradients on
surfaces, emoji and stock icons, show or case-file framing, slanted panels with thick outlines,
shouty capitals, a default system-UI look with rounded cards, and overdone motion.

Tokens (CSS custom properties in `src/client/ui/styles/tokens.css`, the only place colours live),
sampled from the art:

| Token | Value | Source | Use |
|---|---|---|---|
| `--ink-900` | `#17130F` | stove black, shadow gaps | backgrounds |
| `--ink-800` | `#211B16` | — | panels |
| `--ink-700` | `#2D251E` | — | inputs, secondary buttons |
| `--paper` | `#F3EADB` | wallpaper cream | main text (15.5:1 on ink-900) |
| `--paper-2` | `#C4B8A6` | — | secondary text (9.5:1) |
| `--paper-3` | `#8D8273` | — | captions, disabled (4.9:1) |
| `--cheese` | `#F2B53A` | the cheese | the one accent: primary button, ready action, the goal (ink text on it 10.1:1) |
| `--ginger` | `#E47C2C` | the cat | the cat's marks, the catch, the last 10 seconds |
| `--brick` | `#E0603F` | the counters | caught, leave, errors (5.2:1) |
| `--sage` | `#A3B37A` | the wall panels | done, safe |

- One accent per screen; cheese never fills large areas except the primary button. Gradients only
  as shade under text over the scene. Translucent ink fills (`--glass`, `--plate`, `--scrim`)
  instead of blur: no `backdrop-filter` anywhere (D5).
- Shapes: 4 px spacing grid, 8 px corners on buttons, tiles and panels, 4 px on key caps and
  marks; 1 px lines at 14% paper; no pills, no outlines thicker than 1 px, no skew, no hard offset
  shadows (one soft shadow on modal sheets only). Lists are rows separated by lines, never cards.
- Text over the 3D scene gets a soft shadow (0 1 2 px, 55%) and the screen edges a faint
  darkening; only lines in the middle of the screen (prompt, catch line, reveal) sit on a plate.
- Icons: one inline SVG sprite drawn for this game in this repository (MIT), 24 px grid, 2 px
  stroke, straight facets only like the models (round shapes are octagons, the mouse hole is a
  five-facet arch on a baseline), butt caps, miter joins, at most one solid detail: cheese,
  cheese-fill, hole, net, mask, spare, jump, take, drop, mouse, bot, cat, host (nightcap), ghost,
  prank, trap, popper, up, down, coin (an octagon with the hole), eye, pause, settings, back,
  close, check, copy, share, replay, sound, mute, signal, signal-off, leave, plus, minus, rotate.
- Wordmark: the hole mark in cheese and «Норки» / "Nooks" in the typeface at 700; nothing else.
- Roles are shown with the cat and mouse icons and words; players with a 10 px colour dot before
  the name (the 12 colours of `PALETTE` stay), never colour alone.

#### Typography: one typeface

Geologica (SIL Open Font License 1.1), one variable face for weights 400-700, Latin and Cyrillic
subsets as two woff2 files (25 KB + 16 KB), `font-display: swap`, bundled by Vite from
`src/client/ui/fonts/` with its `OFL.txt`; the fallback is `system-ui` at the same sizes. It is
worth its 41 KB: calm, wide letterforms with a good Cyrillic and tabular figures for the timer and
scores, the same on every platform. Scale: wordmark 104 (64-72 on phones), headline 56, h1 36,
h2 22, body 17, label 15, caption 13; sentence case everywhere; tabular figures for every number.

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
- Rounds: landscape on phones (rotate hint in portrait, as today). HUD zones are fixed (v3):
  top-left (the goal as pips: cheese and mice, then the feed), top-center (timer and the phase
  line), top-right (coins; the pause button on touch), center (only the catch line and the cat's
  aim mark), bottom-left (desktop: the action tiles with the prompt above them; touch: the
  joystick zone), bottom-center (touch: the prompt), bottom-right (touch: the action cluster). No
  HUD element enters the joystick or action cluster zones.
- Touch targets at least 48x48 px with 8 px spacing; the main action in rounds 80 px, the others
  64 px.
- Menus on desktop: the title is a left column over the game frame; lobby and results are two
  columns (code and rules | players; scores | awards and shop). Phones in portrait: the wordmark
  at the top and every action in the thumb zone at the bottom.

### D4. Screens

Every screen lists its states; strings are in RU/EN dictionaries (D8, D19). Interface v3 layouts
follow the approved mockups; where text and mockup differ, this text wins.

1. **Boot splash** (`index.html`, inline CSS and SVG, within the `html` limit): ink background, the
   hole mark and «Норки» in the system face at 700, a thin cheese progress line and «Загружаем ·
   Loading». Replaced by the title without a flash.
2. **Title**: the pre-rendered still (D12a) behind, shaded from the left on desktop and from the
   top and bottom on phones; the wordmark, one line about the game («Прятки на 2–10 друзей. Мыши
   таскают сыр, у кота сачок.»), «Играть с друзьями» (primary) and «Тренировка с ботами»
   (secondary; hidden when the server has no bots), and at the bottom «Настройки» and the other
   language as a quiet text button. Phones: wordmark at the top, both buttons in the thumb zone,
   settings and language at the top right.
3. **Solo setup** (owned by `add-solo-bots`, drawn here): a sheet «Тренировка с ботами»: a line
   that bots play by the same rules, role (Мышь / Кот / По очереди) and bot level (Легко /
   Нормально / Сложно) as segmented controls, a bots slider (1-9, default 5, «5 ботов»), «Начать»;
   while art loads a thin progress bar under the button. Remembered on the device (existing key).
   From the results of a solo room the same sheet opens as «Изменить настройки» with «Следующий
   раунд с этими настройками».
4. **Play with friends**: a sheet «Играть с друзьями»: «Создать комнату» (primary) and «Код
   комнаты»: four letter cells (auto-advance, paste of a full code or link fills all, uppercase,
   the 24-letter alphabet only; a wrong letter nudges its cell and says «В коде 4 латинские буквы,
   без O и I»), «Войти». States: creating, not found, rate limited, network error.
5. **Join form** (also reached by a link): a player card with the colour dot, the name preview and
   «Комната KRQV · Игроков: 3», the name field (max 16), 12 colour swatches, «Войти». Errors inline.
   Color rules: the form locks exactly the colors the room lookup reports as taken
   (`takenColors`); which colors count as taken, including the human-only rule of
   `add-solo-bots`, is the server's decision. Swatches are 6 per row from 420 px of width and 4
   per row below, each at least 48 px, so the form fits a 360 px phone. States:
   - round running: «Идёт раунд. Можно посмотреть и сыграть в следующем»;
   - room full: the "room full" card (D4.21) from the join answer, whatever the reason;
   - a join into a room that was full only because of bots needs nothing before the join (the
     lobby feed shows the bot leaving, mid-round the player is a restricted spectator, D4.23);
     the lookup gains no fields;
   - direct link: the art starts loading here, shown as a thin bar under the card, «Пробуем ещё
     раз (1/2)» on a retry and «Дом не загрузился. Играем с коробками» after the second failed
     retry, without blocking the join.
6. **Lobby**: left, «Код комнаты» and the code in 96 px letters, «Скопировать ссылку» (shows
   «Скопировано» for 2 s) and, where `navigator.share` exists, «Поделиться», one line on how
   friends join, the art progress bar while loading, and three lines of rules with icons (cheese,
   mask, net). Right, «Игроки 6/10» and the player rows (colour dot, name, quiet marks: ты, лидер,
   бот, хозяин with the nightcap icon, переподключается, уйдёт после раунда, играет со следующего
   раунда), the host room controls, and at the bottom the reason line and «Начать раунд» (primary,
   disabled with «Нужно хотя бы 2 игрока»; with fewer than 4 «Веселее всего вчетвером и больше»
   and the bot offer). Guests see «Ждём, пока хозяин начнёт».
   - **Host room controls** (the same panel in the lobby and on the results screen, D4.17): bots
     −/+ (within capacity), bot level, who seeks (По очереди / Всегда я / Не я) as segmented
     controls, and the «Боты тоже ищут» check box in take turns and in «Не я» (D9 of
     `add-solo-bots`: no bot seeks unless allowed). While reservations exist, "+" is disabled with
     «Сначала зайдут ждущие игроки». Drawn only for the host; a request the server ignores leaves
     the shown value unchanged at the next room state.
   - **Bot replacement**: the UI infers nothing; it shows the leave and join notices and redraws
     colors from the next room state.
   - **Host migration**: when the host changes, the controls and the start/next buttons move to
     the new host at the next room state, open host menus close, and the feed shows «Теперь
     хозяин: Саша».
7. **Loading** (art not ready when a round starts): a small line under the timer «Загружаем дом…
   64%» over the fallback boxes; the round is never held back.
8. **Role reveal** (round start, everyone): a plate with the cat or mouse icon, «Ты кот» / «Ты
   мышь», one goal line («Поймай всех мышей, пока не вышло время» / «Спрячься за 30 секунд, потом
   неси сыр в норку. Три куска — победа») and the three controls that matter for the current
   input (key caps on desktop, icons on touch). Visible 1.6 s; any key, click or tap dismisses it;
   it never blocks movement.
9. **Hiding, mouse**: the timer counts down with «Прячься» under it; at 0 the line «Кот ищет»
   under the timer for 1.2 s. The shop is not shown to mice during hiding.
10. **Hiding, cat**: the screen stays dark: «Мыши прячутся», the large countdown and «Ты кот.
    Смотреть можно, когда закончится отсчёт». The seeker shop is a panel in the right column (it
    scrolls inside it on phones), and the countdown is centred in the space left of it, so the two
    never overlap; its line says «Покупки работают в этом раунде». At 0 the kitchen appears with
    «Ищи» under the timer.
11. **HUD, mouse (seeking)**: top left «Сыр» with three wedge pips (filled when delivered) and
    «Мыши» with one dot per mouse (hollow when caught), then the feed (at most 3 lines, 4 s each);
    top center the timer (ginger in the last 10 s) with «Кот ищет» under it; top right the coins.
    Desktop: tiles at the bottom left, 64 px, key cap in the corner, label under: «Q Маска» (charge
    count, recharge shade; «Снять» while disguised), «E Сыр» (hold fill; «Бросить» while carrying),
    «Space Прыжок»; the ready main action has a cheese edge. The prompt plate sits above the tiles
    with its key as a key cap («Q Стать: тапок», «Держи E», «Неси сыр в норку»). Caught in a trap:
    «Капкан 3» in the prompt.
12. **HUD, cat (seeking)**: the same top row with mice first (the goal), «Поиск» under the timer;
    tiles «ЛКМ Сачок» (recharge shade with seconds), the item slots «1»/«2» with counts and «Q
    поставить капкан» under them, «Space Прыжок».
13. **HUD, ghost**: «Призрак» under the timer, the prompt «Ты призрак. Роняй вещи рядом с котом»,
    tiles for prank (recharge shade), up and down; the top row stays so ghosts follow the score.
14. **Catch moment** (everyone still playing, including the cat): a plate under the timer for 2 s
    with the net icon and the names caught by that swing, from the server's `caught` message:
    «Пуговка в сачке», «Пуговка и Max в сачке», «В сачке сразу 3», and under it «Осталось 3 мыши»
    and «вместе с сыром» when the message's carrier flag is set (the flag means the mouse carried
    a piece or had dropped one within the last second, `isCarrierCatch`, so the copy claims only
    that the mouse was caught with cheese). The cat also sees the aim mark flash at the center
    (an octagon in cheese, 120 ms in, 240 ms hold). No points are shown: catch and carrier points
    are credited only at the round end. The mouse dot goes hollow. The cat gets a 40 ms
    vibration.
15. **Caught, mouse → ghost**: from the catch the player has no mouse body (the server made them a
    ghost), and ghost controls go live at 1.6 s at the latest. Timeline: 0-0.3 s the scene darkens
    under «Ты в сачке» with the net icon in brick; 0.3-1.5 s the local catch replay (D17) with a
    «Повтор» chip: the last 0.6 s before the catch at 0.5x (1.2 s of wall time) from a broadcast
    camera; at 1.6 s the ghost view with controls live, and a plate «Дальше — призраком: летай
    сквозь стены и роняй вещи рядом с котом. Выдать мышей не получится» for 2 s without blocking
    input. Any tap skips straight to the ghost view. Reduced motion: no replay; one 150 ms
    crossfade to the ghost view at 0.3 s.
    **Terminal results win**: if the same server update (or one arriving before the ghost view
    opens) ends the round, the ghost entry is cancelled: the freeze may finish, the replay and the
    ghost panel are skipped, and the round-end line and results follow at once. Any phase moment
    still running when results arrive is finished in its final state and removed.
16. **Round end**: the world freezes, the scene darkens and the outcome line appears in the
    middle; the results open 1.6 s after the round end at the latest (any tap opens them at once).
    Budget: when the round end interrupts a caught player's freeze, the freeze finishes first (at
    most 300 ms) and the darkening takes 120 ms; otherwise 240 ms. The rest of the 1.6 s is the
    hold, and an optional replay is fitted inside it.
    Outcomes (shared `Outcome`): `seeker` «Кот всех нашёл», `hiders` «Мыши продержались», `cheese`
    «Мыши унесли сыр», `none` «Все вышли. Победителя нет», `abandoned` «Кот вышел. Победителя
    нет», `cold` «Раунд прерван» (no points and no coins). If the last catch or the last delivery
    ended the round and this client has replay data for it (D17), the final moment plays under the
    line at 0.5x, sized to the time left: `replay = min(680, (1600 - freezeLeft - dim) / 2)` ms of
    buffer, where `freezeLeft` is the part of the caught freeze still running (0-300 ms) and the
    darkening is 120 ms when `freezeLeft > 0`, else 240 ms. So 680 ms after a plain end, 590 ms
    when a full freeze must finish, and never more than 680 ms. If less than 400 ms of continuous
    data fits, no replay. Restricted spectators always get the line without a replay (owner
    decision).
17. **Results**: «Раунд 3», the outcome in one line (56 px), the cheese pips and «3 из 3 в норке».
    Left, the scores as rows: my row first (cheese edge) with my round total only («+10»), then all
    players sorted by round points with colour dot, name (bot icon, «лидер» mark), status with an
    icon («не поймали», «в сачке на 1:12», «вне игры с 1:40», «кот»), cheese count, round points
    and total. Numbers appear at once (no count-up). There is no per-rule breakdown:
    `ResultEntry.points` is an aggregate. Right, the awards (D18): up to 3 rows, each with an icon
    from the set (cheese, hole, net, mask, cat, ghost), the title and the reason («Саша · 2 куска
    до норки»); then the shop. Coins: «+2 монеты за игру» at the bottom left only for players who
    earned them by the room-economy rule (the seeker and every hider who did not forfeit, ghosts
    included; never restricted spectators, never after `cold`), amount from `results.coins`.
    Abandoned: the cat's row says «вне игры». Restricted spectators are listed under «Зрители»
    without points or coins.
    Buttons at the bottom right: host «Следующий раунд» (primary), «В лобби» and, in solo rooms,
    «Изменить настройки»; the host room controls (D4.6) under the shop in rooms that are not solo;
    guests «Ждём хозяина». On phones the scores, awards and shop are three tabs («Очки»,
    «Награды», «Лавка») with the buttons pinned to the bottom.
18. **Shop (between rounds and the cat's hiding phase)**: «Лавка» with the coins (coin icon), who
    the player shops for («В следующем раунде ты кот» / «ты мышь»), item rows: icon, name, count
    «1/2», «цена лидера» where it applies, a one-line effect, and a price button with the coin
    icon. A disabled row replaces the effect line with the reason («Не хватает монет», «Лимит»,
    «Лимит кота за раунд»); the cat's round cap as a thin bar. Reserved items appear as marks.
19. **Settings** (from the title and from pause): one sheet «Настройки», captions over rows:
    Графика (Авто, Низкая, Средняя, Высокая — segmented, Auto default), Звук (volume slider, «Без
    звука» check box), Вибрация (check box, on by default; hidden where the browser has no
    Vibration API), Управление (mouse or touch sensitivity with value, invert vertical look), Язык
    (Русский / English), Меньше движения (Как в системе / Вкл / Выкл). With the debug flag only:
    «Для разработчика» with Show FPS and Show graphics stats. Changes apply at once and are
    remembered.
20. **Pause** (Esc or the pause button; the round keeps running): a sheet «Пауза» with the live
    time, «Раунд идёт дальше. Кот ждать не будет», «Продолжить» (primary, with the Esc key cap on
    desktop), «Настройки», «Правила» (the controls of the role), and «Покинуть комнату» in brick
    (asks «Покинуть комнату? Раунд продолжится без тебя» with «Покинуть» and «Остаться»).
    **Phase changes while paused**: on any role or phase change (hiding → seeking, caught →
    ghost, round end) all held input is cleared (keys, joystick, held buttons, take hold) as for
    touch interruptions, so nothing is stuck on resume. Pause stays open across hiding → seeking
    and caught → ghost with the rules switched to the new role; a round end closes pause and shows
    the results.
21. **Reconnect and errors**: reconnecting is a small top-center plate «Переподключаемся…» with the
    signal icon; gameplay stays visible. Blocking states are one sheet each with an icon and one
    clear action: another tab («Игра открыта в другой вкладке» → «Играть здесь»), new version
    («Вышла новая версия. Перезагрузи страницу» → «Перезагрузить»), room closed («Комната
    закрылась» → «На главный экран»), connection lost («Связь потеряна» → «Попробовать снова» and
    «На главный экран»), room not found, room full, rate limited, bots unavailable, color just
    taken (inline on the join form).
    **Rejoin**: a tab that still holds a token for the room (page reload) skips the join form and
    shows a short «Возвращаемся в комнату…» card until the welcome, then lands on the current
    phase without replaying the role reveal for a round already in progress. If the token has
    expired (slot gone), the join form opens with «Твоё место освободилось — зайди снова» and the
    last name and color filled in.
22. **Rotate** (phone in portrait during a round): ink screen with the rotate icon, «Поверни телефон
    горизонтально».
23. **Restricted spectator** (late joiner during a round): only what the restricted view carries
    (realtime-sync "Restricted spectator view"): the timer, the delivery count and the scoreboard.
    No mice pips, no feed lines about carriers or pickups, no hints about hiders. A plate «Ты
    смотришь. Сыграешь в следующем раунде» stays at the bottom; the role reveal is not shown. The
    HUD view model is built from the restricted room view and never reads fields the server does
    not send.

### D5. HUD implementation

- HUD components live in `src/client/ui/hud/` and get a `HudView` (plain object computed each frame
  in `Game` from room state and local state: role, phase, seconds left, mice left and total,
  delivered, wallet, charge state, net state, items, prank cooldown, hold progress, held, notices,
  hint). Each component diffs its previous view and writes to the DOM only on change; rings
  update a single CSS custom property on one element.
- Numbers that change every frame (rings) are rounded to 1% steps, timers to whole seconds, so
  DOM writes stay at a few per second.
- Recharge and hold state is one CSS custom property per tile (`--ring`, `--progress`) driving a
  shade or fill height (small paint areas, no layout).
- Notices (joins, catches, cheese) become a short feed at the top-left under the pips: at most
  3 visible, 4 s each, with `aria-live="polite"`.
- No `backdrop-filter` at all (costly on phones): plates, tiles and scrims are translucent ink
  fills (a unit test checks the style sheets).

### D6. Touch controls (no crouch)

- Joystick: floating; it appears where the left thumb lands inside the left 40% of the screen
  (below the top bar) and returns to a resting position bottom-left inside the safe area. Base
  120 px, a faint paper ring on a light ink fill; knob 52 px, translucent paper.
- Right side drag turns the camera (unchanged).
- Action cluster, bottom-right inside the safe area: rounded squares (10 px corners) with an icon
  from the set and a short label under it (10 px, sentence case); the main action 80 px, the
  others 64 px:
  - Mouse: «Прыжок» 80 px in the corner, «Маска» 64 px to its left (turns into «Снять» with the
    mouse icon), «Сыр» 64 px above (hold fill from the bottom; «Бросить» with the drop icon).
  - Cat: «Сачок» 80 px (recharge shade), «Прыжок» 64 px to its left, the item button 64 px above
    (count in the label, the trap or popper icon, swipe to switch, never uses on swipe).
  - Ghost: «Шалость» 80 px (recharge shade), «Вверх» above and «Вниз» to its left, 64 px.
- Pause: 48 px square at the top-right inside the safe area; the coins move left of it.
- Disabled buttons stay in place (no layout jump), icon and label in `--paper-3`, the reason shown
  in the prompt on tap. Active (disguised, carrying): the tile fills with cheese.
- Pressed state: scale 0.95 and a lighter fill.
- The prompt sits at the bottom center between the thumbs.

#### Haptics

On by default (owner decision), with a «Вибрация» switch in settings. It uses the Vibration API
where it exists (Android browsers; iOS Safari has none, so the switch is hidden there). Patterns:
button press 8 ms, last 5 seconds of hiding 10 ms per tick, own catch as the cat 40 ms, being
caught 20-40-20 ms, round win 30-60-30 ms. At most one pattern per 250 ms. Decision: haptics are controlled
only by the «Вибрация» switch and are not suppressed by reduced motion (vibration is not on-screen
motion; players who want neither turn both off). They never carry information that is not also
shown.

### D7. Motion system

- Tokens: `--dur-press: 90ms` (press), `--dur-small: 160ms` (small things in), `--dur-panel: 220ms`
  (panels, screens); exits take about 0.7 of the entry; `--ease-out: cubic-bezier(.2,.7,.2,1)` in,
  `--ease-in: cubic-bezier(.4,0,1,1)` out. No overshoot.
- Only `transform` and `opacity` are animated, with the Web Animations API, so every animation can
  be `finish()`ed or `cancel()`ed. Moves are at most 8 px; scale only for a press (0.97) and the
  cat's aim mark (0.8 → 1); no skew, no rotation, no loops in the HUD (a unit test checks the
  inventory).
- The moves (inventory in `src/client/ui/motion.ts`): `screenIn` (opacity and 8 px rise, 220 ms),
  `screenOut` (150 ms), `plateIn` (catch line and prompt, 160 ms), `cardIn` (reveal, caught,
  ghost, round-end line, 220 ms), `bannerIn` (the line under the timer, 160 ms plus 1.04 s hold),
  `revealIn` (220 ms plus 1.38 s hold), `dim` / `dimShort` (round-end darkening, 240 / 120 ms),
  `hitMark` (the aim mark, 120 ms plus 240 ms hold), `nudge` (a refused code letter, 90 ms),
  `tap`.
- Screen transitions: a 220 ms fade and rise; at most 240 ms. A new navigation finishes all
  running transitions at once and starts from the final state, so double taps never stack.
- Phase moments (reveal, «Кот ищет», «Ищи», catch, caught → ghost, round end) are timed overlays
  that never take input away from a player who controls a body. The caught player has no body
  from the catch on; their freeze is at most 0.3 s and ghost controls are live within 1.6 s
  (D4.15). The round end opens the results within 1.6 s (D4.16).
- Animation slots (a fixed pool; a request beyond its slot is skipped, never queued): round HUD 3,
  round moment 13, results 36, title and menus 20. Overlapping catches update the same catch line
  with the merged names («В сачке сразу 3»). A phase moment that starts during another one
  finishes the older one in its final state first. The HUD slots are never taken by moments.
- Per-frame budget on the reference phone (Galaxy A52 class): during a phase moment the
  interface's own work stays under 1.0 ms per frame median, its 95th percentile under 2.0 ms, and
  it never adds a frame over 50 ms; at most 16 animated elements at once during a round. Measured
  per moment, not as a rolling average: the probe tags every frame with the moment that is running
  and reports, per moment kind, the sample count, median, p95 and maximum interface time and the
  maximum whole-frame time (D14), plus the same for frames without a moment.
- No camera shake, no screen jolt, no confetti, no count-ups: numbers change at once.
- Reduced motion: when `prefers-reduced-motion: reduce` or the setting says so, every movement
  becomes a 110-150 ms opacity crossfade and the darkening, aim mark, nudge and replay are off.

### D8. Russian first

- Russian strings are written first, plain and short: a verb and its object («Создать комнату»,
  «Стать: тапок», «Начать раунд»), sentence case, informal «ты», no exclamation marks in the HUD.
  Game words, not a metaphor: комната, раунд, игроки, кот, мыши. Light humour only where there
  is a pause (award names, the pause sheet: «Кот ждать не будет»), at most one line per screen.
  English says the same in its own words, as briefly. Jokes tease the situation, never a player;
  safe to stream.
- Glossary: кот (the seeker, everywhere; "ловец" is retired), мышь / мыши (hiders), призрак
  (ghost), норка (mouse hole), сыр, маска (disguise), сачок (net), лавка (shop), монеты (coins),
  очки (points), хозяин комнаты (host), раунд, комната, повтор (replay), награды (awards).
- Plurals: `{plural:n|…}` uses `Intl.PluralRules` with per-language forms (`one`, `few`, `many`,
  `other` in Russian; `one`, `other` in English): «1 мышь, 2 мыши, 5 мышей».
- Gendered forms: the Russian past tense depends on gender, which the game does not know. Rule: no
  gendered verb or adjective next to a player, including "you". Use nouns, the present tense or
  impersonal plural instead: «Пуговка в сачке», «Ты в сачке», «Сыр в норке: Пуговка», «Пуговка
  выходит», results «не поймали» / «в сачке на 1:12» / «вне игры с 1:12». A unit test scans the
  Russian dictionary.
- Text fit: each screen is checked with the longest string in each language and with a 16-letter
  name made of wide letters. Names truncate with an ellipsis; marks and chips never wrap.

### D9. Sound cues

- `src/client/ui/feedback.ts` synthesizes about 12 short cues with Web Audio oscillators, noise
  and envelopes (no files): tap, toggle, countdown tick, start, catch, caught, cheese delivered,
  replay, results, win, lose. Each under 700 ms. Interface v3 keeps the cues and their rules.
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

- The title background is a pre-rendered still of the dressed kitchen (owner decision): no live 3D
  on the title, so phones do not render while idle. Interface v3: the house from a mouse's eye
  height, with the cat and its net on the right third (the menu column covers the left).
- Produced by `scripts/ui/title-still.ts`: it opens a dev server of the game in headless Chrome
  (Playwright), starts a solo round as a mouse, follows the bot cat with the dev-only photo camera
  from eight directions three times, keeps the frame with the most of the cat's ginger in the right
  half (a table leg in front loses), hides the HUD and the name sprites, and writes 1600x900 and
  800x450 WebP files (quality 80, about 48 KB and 21 KB) to `public/ui/` with a provenance entry
  (generated in this repository from the level's CC0 art and the level hash).
- The title paints at once (ink, the shade, the wordmark) and fades the still in when it has
  loaded; phones get the 800x450 file through `srcset`, cropped around the cat. A CI check compares
  the level hash in the provenance entry with the current level stamp and fails when the still is
  stale. `size:check` counts the files in the `ui-images` category limited to 130 KB.

### D13. Accessibility

- Contrast: text 4.5:1 or more (checked by a unit test over the token pairs actually used), large
  numbers 3:1 or more.
- Keyboard: all menus work with Tab, Enter, Esc; visible focus ring (2 px paper outline, 3 px
  offset). Esc closes overlays.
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
- `fonts` is 45,056 bytes (interface v3: the two Geologica woff2 subsets, 41 KB). The overall `js`
  category (450,000) stays for the rest of the game.
- A unit test for `size-check.ts` builds a bundle with a source map and checks the attribution,
  the limit and that a build with no interface code fails.

| Budget | Limit | Measured today | How it is checked |
|---|---|---|---|
| Interface code (Brotli, from source maps) | ≤ 30 KB | 0 before; 8.6 KB after group 2 | `size:check` derived category `ui` (CI) |
| CSS (Brotli) | ≤ 10 KB | 2.2 KB | `size:check` category `css` lowered (CI) |
| HTML with boot splash (Brotli) | ≤ 3.5 KB | 0.2 KB | `size:check` category `html` lowered (CI) |
| Fonts | ≤ 44 KB | 40.4 KB (v3) | category `fonts` (CI) |
| Title stills (WebP) | ≤ 130 KB | none | `size:check` category `ui-images` (CI) |
| Interface work during a phase moment (reference phone) | ≤ 1.0 ms median and ≤ 2.0 ms p95 per frame over moment-tagged frames only, no frame over 50 ms added (maximum reported) | none | `__nooksDebug.hudStats()` on phones; browser test with 4x CPU throttling (CI) |
| Animated elements at once | ≤ 16 in a round (3 HUD + 13 moment), ≤ 36 on results, ≤ 20 on the title | none | motion inventory test and browser test counting `document.getAnimations()` (CI) |
| Replay buffer | ≤ 2.5 s, ≤ 32 KB | none | unit test |
| HUD work per frame on the reference phone | ≤ 0.5 ms median | not measured (text HUD) | production build with `?debug=1`: `window.__nooksDebug.hudStats()` over a 3-minute round; playtest table |
| DOM writes per second in a round (no input) | ≤ 30 | not measured | unit test with a fake clock over a simulated round view (CI) |
| Screen transition | ≤ 240 ms | none | unit test over the motion inventory (CI) |
| Phase moments | ≤ 1.6 s each; caught freeze ≤ 0.3 s, ghost controls ≤ 1.6 s; results ≤ 1.6 s after the round end | none | unit test over the motion inventory (CI) |
| Touch targets | ≥ 48 px, main action 80 px | 48-80 px | browser test on real layout (CI, D15) |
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
1. Tokens, components, icon sprite, router with transitions, settings and debug flag,
   UI chunk and size limits, i18n plural helper and glossary, the UI harness and browser test job.
2. Menus: boot, title, solo, friends, join, lobby, settings, errors, rejoin.
3. Round: HUD components for all roles and restricted spectators, touch controls without crouch,
   reveal, hiding, catch, ghost, round-end, rotate, pause, sound cues.
4. Results with the trophy ceremony and shop with host controls, the title still, polish,
   screenshot set in both languages, playtest numbers.
5. Server statistics for the three new awards (D18): engine counters, `ResultEntry.stats`, DO
   tests. Independent of groups 1-4; the awards that use them light up when both are merged.
6. Interface v3 re-skin (owner decision of 2026-12-20): tokens, font, icon set, components,
   screens, HUD, touch controls, moments, copy, the boot splash and the title still are replaced;
   the logic of groups 1-5 stays. Merges main (PR #13 characters, #14 levels, #15 solo bots)
   first and keeps the solo panel, the host bot controls and the bots-seek toggle in «Не я».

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
| «Сырный магнат» / "Cheese baron" | praise | most deliveries, at least 1 | existing (`cheese`) |
| «Неуловимые» / "Untouchables" | praise | mice not caught, outcome `hiders` or `cheese` | existing (`status`) |
| «Чистая работа» / "Clean sweep" | praise | the cat, outcome `seeker` | existing |
| «Первый в сачке» / "First in the net" | tease | earliest catch time | existing (`at`) |
| «Сонный кот» / "Sleepy cat" | tease | the cat, no catches, actual seeking time at least 60 s | new: `elapsedMs`; suppressed without it |
| «Самый тихий призрак» / "Quietest ghost" | tease | a ghost for at least 45,000 ms with 0 pranks | new: `ghostMs`, `pranks`; suppressed without them or when partial |
| «Мастер маскировки» / "Master of disguise" | praise | longest measured time disguised, at least 20,000 ms | new: `disguisedMs`; suppressed when partial |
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

Key strings (interface v3); the full dictionaries follow the same voice: short, plain, sentence
case, no exclamation marks. No gendered word next to a player name or addressed to the player.

| Where | RU | EN |
|---|---|---|
| Title | Прятки на 2–10 друзей. Мыши таскают сыр, у кота сачок. · Играть с друзьями · Тренировка с ботами | Hide-and-seek for 2–10 friends. Mice steal cheese, the cat has a net. · Play with friends · Practice with bots |
| Friends | Создать комнату · Код комнаты · Войти · В коде 4 латинские буквы, без O и I | Create a room · Room code · Join · A code is 4 letters, no O or I |
| Lobby | Код комнаты · Скопировать ссылку · Поделиться · Игроки · Начать раунд · Ждём, пока хозяин начнёт · Веселее всего вчетвером и больше | Room code · Copy link · Share · Players · Start round · Waiting for the host to start · Four or more is more fun |
| Reveal | Ты кот. Поймай всех мышей, пока не вышло время · Ты мышь. Спрячься за 30 секунд, потом неси сыр в норку. Три куска — победа | You’re the cat. Catch every mouse before time runs out · You’re a mouse. Hide for 30 seconds, then carry cheese to the hole. Three pieces wins |
| Under the timer | Прячься · Мыши прячутся · Кот ищет · Поиск · Призрак · Ищи | Hide · Mice are hiding · The cat is looking · Seeking · Ghost · Go |
| Prompts | Q Стать: тапок · Держи E · E Положить сыр · Неси сыр в норку · Капкан 3 | Q Become a slipper · Hold E · E Drop the cheese · Take the cheese to the hole · Trapped 3 |
| Catch | Пуговка в сачке · В сачке сразу 3 · Осталось 3 мыши · вместе с сыром | Pugovka is in the net · 3 mice in one swing · 3 mice left · with the cheese |
| Caught | Ты в сачке · Повтор · Дальше — призраком | You’re in the net · Replay · Now you’re a ghost |
| Outcomes | Кот всех нашёл · Мыши продержались · Мыши унесли сыр · Все вышли. Победителя нет · Кот вышел. Победителя нет · Раунд прерван | The cat caught everyone · The mice made it · The mice got the cheese · Everyone left. No winner · The cat left. No winner · The round was interrupted |
| Results | Раунд 3 · Очки · Награды · Лавка · Следующий раунд · В лобби · +2 монеты за игру | Round 3 · Scores · Awards · Shop · Next round · To lobby · +2 coins for playing |
| Statuses | не поймали · в сачке на 1:12 · вне игры с 1:40 · Зрители | never caught · caught at 1:12 · left at 1:40 · Watching |
| Pause | Пауза · Раунд идёт дальше. Кот ждать не будет · Продолжить · Правила · Покинуть комнату | Paused · The round keeps going. The cat won’t wait · Resume · Rules · Leave room |
| Errors | Переподключаемся… · Игра открыта в другой вкладке · Комната закрылась · В комнате нет мест · Связь потеряна | Reconnecting… · The game is open in another tab · The room has closed · The room is full · Connection lost |

## Risks / Trade-offs

- **A web font costs 41 KB and a swap.** Accepted for one typeface on every platform (D1); it is
  loaded with `font-display: swap`, so text shows at once in the system face.
- **A quiet interface can get lost over a busy scene.** Text over the scene has a soft shadow and
  the screen edges a faint shade; lines in the middle sit on plates; pips and the timer are large
  and tabular.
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

None. Decisions recorded on 2026-12-19 and 2026-12-20 (owner, delegated to the coordinator):
- The five questions of the first plan: the 12 player colors unchanged, "кот" everywhere,
  haptics on by default with a toggle, a pre-rendered title still; the font question was reopened
  by interface v3 (one OFL typeface, D1).
- Interface v3 replaces «Прайм-тайм» (D1, D4, D19), approved on 2026-12-20.
- The three awards that need server counters (D18) stay, as task group 5, on the condition already
  in the plan: no extra storage writes and no new messages.
- Restricted spectators see the round-end banner without a replay (D17).
