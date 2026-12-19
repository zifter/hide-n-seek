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

Mockups of every screen for desktop (1440x900) and phone (390x844 portrait for menus, 844x390
landscape for rounds) are outside the repository, in
`/Users/bob/nooks-media/ui-designer-2026-12-19/` (listed in the PR). They are the visual reference
for this design; where text and mockup differ, this text wins.

## Goals / Non-Goals

Goals:
- One style that reads as the same cozy house as the 3D world, cute but legible during a chase.
- A player always knows who they are, what to do now, how much time is left, and what just
  happened (catch, cheese, phase change).
- Phones first: everything works by thumb, in landscape during rounds and in either orientation in
  menus, with safe areas.
- Russian first, English equal.
- Motion that explains state changes, never delays play, and respects reduced motion.
- Stay inside the download and frame budgets with room to spare.

Non-goals: see the proposal's "Out of Scope".

## Decisions

### D1. Visual language "Норка"

The interface is the mouse's world: things a mouse would find in a kitchen drawer. Cards are
recipe cards and embroidered patches, buttons are soft cushions, progress is a nibbled cheese or a
ball of yarn, the cat's phase is night.

Tokens (CSS custom properties in `src/client/ui/tokens.css`, the only place colors live):

| Token | Value | Use |
|---|---|---|
| `--paper` | `#FFF6E6` | card background |
| `--paper-2` | `#F6E7CC` | inset areas, inputs |
| `--ink` | `#4A3226` | text (cocoa), 11.2:1 on paper |
| `--ink-soft` | `#7A5A45` | secondary text, 5.3:1 on paper |
| `--cheese` | `#F7C548` | primary action, cheese |
| `--cheese-deep` | `#D9A21E` | primary action edge, rings |
| `--ginger` | `#E88A3A` | the cat, seeker accents |
| `--berry` | `#D9574A` | danger, catch, cooldowns |
| `--sage` | `#7FAE8A` | mice, success, "ready" |
| `--night` | `#2E3A5C` | cat nap, modal scrims, ghost |
| `--ghost` | `#B9C6F2` | ghost accents |
| `--scrim` | `rgba(46, 30, 20, .55)` | warm dark scrim over the 3D view |

- Text over the 3D world never relies on a text shadow: it sits on a paper "pill" (`--paper` at
  92% opacity, `--ink` text), so contrast holds over any part of the kitchen.
- Shapes: radius 22 px for cards, 999 px for pills and round buttons, 16 px for buttons. Cards have
  a 2 px dashed stitch line 6 px inside the edge (`outline-offset: -8px`) and a soft warm shadow.
  Buttons are cushions: a 4 px darker bottom edge (`box-shadow: 0 4px 0 var(--edge)`) that drops to
  1 px when pressed (`translateY(3px)`).
- Type: `ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", "Segoe UI", system-ui, sans-serif`,
  weights 600-800. No web font is shipped (the `fonts` budget is 0). Systems without a rounded
  face fall back to their UI font; the look still holds because shapes carry the style. Sizes on a
  1.25 scale: 13, 16, 20, 25, 31, 39, 61 px (title). Numbers use `tabular-nums`.
- Title wordmark: "Норки" / "Nooks" set in the title type with a cheese-yellow fill, cocoa
  outline (`paint-order: stroke`) and a mouse peeking from the "о".
- Icons: one inline SVG sprite (`<symbol>` per icon, 24 px grid, 2.5 px rounded cocoa strokes with
  flat fills): play, friends, gear, pause, close, back, copy, share, link, crown, bot, wifi-off,
  cheese, coin, clock, paw, net, trap, popper, disguise (mask), mouse, cat, ghost, jump (arrow
  hop), up, down, prank (sparkle), sound, sound-off, globe, quality, motion, check, lock, hole.
  Drawn in this repository (MIT); no third-party icon font.
- Mascots: four flat SVG illustrations drawn in this repository, matching the 3D characters'
  silhouettes and colors: a mouse in a scarf (scarf color is a CSS variable, so it shows the
  player's color), the ginger cat in a nightcap with a net, the cat asleep (nightcap, "Zz"), and a
  ghost mouse. They appear on the title, role reveal, nap screen, results, errors and loading.
- Player colors: the 12 colors of `PALETTE` stay. They appear as scarf swatches (a little knitted
  scarf shape) and as a 4 px left stripe on player rows; never as the only cue (names always shown).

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
  action cluster zones.
- Touch targets at least 48x48 px with 8 px spacing; primary actions in rounds 76-88 px.

### D4. Screens

Every screen lists its states; strings are in RU/EN dictionaries (D8).

1. **Boot splash** (`index.html`, inline CSS and SVG, under 3 KB): paper background, wordmark,
   a cheese wedge that fills while the JS loads. Replaced by the title without a flash (the title
   renders the same wordmark at the same place).
2. **Title**: wordmark, tagline ("Прятки на вечер с друзьями"), the mouse peeking from a mouse
   hole and the cat's tail curling in from the edge; two big buttons "Играть одному" and "Играть с
   друзьями"; small round buttons for settings (gear) and language (RU/EN). If the server has no
   bots, "Играть одному" is hidden and "Играть с друзьями" becomes the only primary button.
3. **Solo setup** (owned by `add-solo-bots`, drawn here): three role cards (Мышка / Кот / По
   очереди) with mascots, a bots stepper (−/+, 1-9, default 5) with little mouse heads, difficulty
   segmented control (Легко / Нормально / Сложно), "Начать". While art loads, the button shows a
   cheese progress fill and the percentage. Remembered on the device (existing key).
4. **Play with friends**: one sheet with two blocks: "Создать комнату" (primary) and "Войти по
   коду": four separate letter boxes (auto-advance, paste of a full code or link fills all,
   uppercase, the 24-letter alphabet only, wrong letters shake the box and show "Код — это 4
   буквы"), "Войти". States: creating, not found, rate limited, network error.
5. **Your mouse** (join form, also reached by a link): live mouse mascot wearing the chosen scarf
   color, name field ("Как тебя зовут?", max 16), 12 scarf swatches (taken colors crossed and
   disabled, with the owner's name as tooltip), "Войти в комнату". Shows "Идёт раунд — ты
   посмотришь его и сыграешь со следующего" when a round runs. Errors inline under the field.
6. **Lobby**: room code as four big letter tiles, "Копировать ссылку" (shows "Скопировано" for
   2 s) and, where `navigator.share` exists, "Поделиться"; the player list (scarf stripe, name,
   chips: ты, хозяин (crown), бот, не в сети, лидер); for the host: bot controls and "кто ищет"
   from `add-solo-bots`, and "Начать" with its disabled reason ("Нужно хотя бы 2 игрока") and the
   hint "Лучше 4 и больше — добавить ботов?". Guests see "Ждём, когда хозяин начнёт" with a
   sleeping-cat loop. Art loading progress shows as a thin cheese bar under the code.
7. **Loading** (art not ready when a round starts): a small paper toast "Расставляем мебель… 64%"
   over the fallback boxes; the round is never held back.
8. **Role reveal** (round start, everyone): a card flips in at the center: mascot, "Ты — кот!" /
   "Ты — мышка!", one goal line ("Найди и поймай всех мышек сачком" / "Спрячься, пока кот спит.
   Таскай сыр в норку"), and the three controls that matter for the current input (key caps on
   desktop, icon buttons on touch). Visible 1.6 s, then it shrinks into the role chip at top-left.
   Any key, click or tap dismisses it early; it never blocks movement (the mouse can run while it
   is showing; a tap that dismisses it is not also a joystick or look input).
9. **Hiding, mouse**: timer pill at top-center turns into a countdown ring "Прячься! 0:24"; last 5
   seconds pulse once per second with a tick; at 0 a banner "Кот проснулся!" for 1.2 s. The shop
   is not shown to mice during hiding (they bought between rounds).
10. **Hiding, cat (nap)**: full screen night scene: the sleeping cat in its nightcap, "Мышки
    прячутся…", the big countdown, a tip line ("Мышка-притворщица немного дрожит — присмотрись").
    The seeker shop is a card on the right (desktop) or behind a "Лавка" button (phone). At 3, 2, 1
    the numbers pop; at 0 the night scene opens like curtains (or fades, D7) into the kitchen with
    the banner "Ищи!".
11. **HUD, mouse (seeking)**: top-left role chip (mouse head in my scarf color) and mice left as
    a row of small heads (caught ones become ghost outlines); top-center timer pill (turns berry in
    the last 15 s); top-right cheese "2/3" as three wedges, coins chip, pause. Desktop action bar
    at bottom-center: key caps with icons "Q Маскировка", "E Сыр", "␣ Прыжок", each with its
    ring. The disguise charge shows as a ring that fills until the next charge with a count badge;
    while disguised the button becomes "Назад в мышку" with the remaining disguise time as a
    draining ring. Taking cheese shows a hold ring around the cheese button and around the
    reticle-free center dot. Carrying cheese adds a cheese badge to my role chip and the hint
    "Неси сыр в норку!". Caught in a trap: a berry "Капкан! 3" pill above the action bar.
12. **HUD, cat (seeking)**: a soft net reticle at the center that fills while the net is winding
    up and greys out during cooldown; same top bar (mice left, timer, cheese with a warning
    pulse at 2/3); item slot at the bottom-right (desktop: "1-5 выбрать · Q/ПКМ применить", count
    badge; touch: item button above the net button, swipe to switch). Coins chip top-right.
13. **HUD, ghost**: lavender vignette, role chip "Призрак", the hint "Летай и шали рядом с котом",
    prank ring (cooldown), up/down on touch; the top bar stays so ghosts can follow the score.
14. **Catch moment, cat**: the reticle pops, a paper toast near the top "Пуговка в сачке! +3",
    and the mice-left heads lose one with a little puff. 0.6 s. A short camera nudge only without
    reduced motion.
15. **Caught, mouse → ghost**: input stops; the view freezes for 0.3 s with a "В сачке!" stamp;
    a berry iris closes onto my mouse (0.4 s), then opens in the ghost view with the lavender
    vignette (0.4 s) and a card "Теперь ты призрак: летай, шали, подсказывай глазами" for 2 s.
    Total under 1.6 s before ghost controls work; any tap skips to the ghost view. Reduced
    motion: one 150 ms crossfade, no iris.
16. **Round end**: the world freezes, a banner drops in: "Кот победил!" / "Мышки победили!" /
    "Сырная победа!" / "Ничья" with the mascot, 1.2 s, then the results card slides up.
17. **Results**: outcome header with mascot; my line first as a highlighted card ("+7 очков: 4
    за выживание, 3 за сыр"); then all players sorted by round points with scarf stripe, role
    icon, status ("не поймали", "поймали на 1:12", "вне игры с 1:40"), cheese count, "+points" counting up from 0
    over 600 ms (instant with reduced motion), total; leader crown; "+2 монетки за игру" chip.
    Buttons: host "Следующий раунд" (primary) and "В лобби"; guests "Ждём хозяина"; solo: "Ещё
    раунд" and "Изменить настройки". On phones results and shop are two tabs ("Итоги",
    "Лавка"); on desktop they are two columns.
18. **Shop (between rounds and the cat's nap)**: header "Лавка" with my coins; a line saying who I
    shop for ("Ты ищешь в следующем раунде" / "Для мышек"); item cards: icon, name, one-line
    effect, price in coins (leader price marked "цена лидера"), owned "1/2", a "Купить" button
    with disabled reasons as text ("Не хватает монет", "Лимит", "Лимит кота за раунд"); the cat's
    round cap as a small meter. Reserved items appear as stickers under the header.
19. **Settings** (from the title gear and from pause): sections Графика (Авто, Низкая, Средняя,
    Высокая — segmented, Auto default), Звук (volume slider, mute switch), Управление (mouse or
    touch sensitivity slider with value, invert vertical look), Язык (Русский / English),
    Доступность (reduce motion: Как в системе / Вкл / Выкл). With the debug flag only: a "Для
    разработчика" section with Show FPS and Show graphics stats. Changes apply at once and are
    remembered.
20. **Pause** (Esc or the pause button; the round keeps running): a card with "Пауза — раунд идёт"
    and the live timer, "Продолжить" (primary), "Настройки", "Как играть" (the controls card of
    the role), "Выйти из комнаты" (asks "Точно выйти? Раунд продолжится без тебя").
21. **Reconnect and errors**: reconnecting is a top-center toast "Переподключаемся…" with a yarn
    spinner, gameplay stays visible. Blocking states are a centered card with a mascot and one
    clear action: another tab ("Игра открыта в другой вкладке" → "Играть здесь"), new version
    ("Игра обновилась" → "Перезагрузить"), room closed ("Комната закрылась" → "На главную"),
    connection lost ("Связь потерялась" → "Попробовать снова" and "На главную"), room not found,
    room full, rate limited, bots unavailable, color just taken (inline on the join form).
22. **Rotate** (phone in portrait during a round): night card with a rotating phone icon,
    "Поверни телефон горизонтально".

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
  (below the top bar) and returns to a faint resting position bottom-left. Base 120 px, knob
  52 px, paper-colored with a cocoa stitch.
- Right side drag turns the camera (unchanged).
- Action cluster, bottom-right, an arc around the primary button, all icons with a short label
  under them (11-13 px):
  - Mouse: primary "Маскировка" 84 px (charge ring, count badge, turns into "Назад"), "Сыр" 64 px
    (hold ring; "Бросить" while carrying), "Прыжок" 64 px.
  - Cat: primary "Сачок" 88 px (wind-up and cooldown ring), "Прыжок" 64 px, item button 64 px
    above the net (count badge, swipe to switch, never uses on swipe).
  - Ghost: primary "Шалость" 80 px (cooldown ring), "Вверх" and "Вниз" 64 px stacked.
- Pause: 48 px round button at top-right inside the safe area.
- Disabled buttons stay in place (no layout jump) at 45% opacity with the reason shown as the
  hint on tap.
- Pressed state: the cushion drops 3 px and the fill brightens; a 10 ms vibration where supported
  and allowed (off with reduced motion).

### D7. Motion system

- Tokens: `--dur-1: 120ms` (taps, toggles), `--dur-2: 200ms` (screens in), `--dur-3: 320ms`
  (cards, sheets), banners hold up to 1.2 s; easing `--ease-out: cubic-bezier(.2,.8,.2,1)`,
  `--ease-pop: cubic-bezier(.34,1.56,.64,1)` (only for small pops), `--ease-in: cubic-bezier(.4,0,1,1)`
  for exits.
- Only `transform` and `opacity` are animated (plus `clip-path` for the iris, which is one layer).
  The Web Animations API runs them, so every animation can be `finish()`ed or `cancel()`ed.
- Screen transitions: enter = fade from 0 and rise 12 px (200 ms); leave = fade out (120 ms); the
  next screen starts entering while the previous leaves (overlap). A new navigation finishes all
  running transitions at once and starts from the final state, so double taps never stack.
- Phase moments (reveal, "Кот проснулся!", "Ищи!", catch, caught → ghost, round end) are timed
  overlays that never take input away from the game except during the caught freeze (at most
  0.7 s, required because the mouse no longer controls the body).
- Reduced motion: when `prefers-reduced-motion: reduce` or the setting says so, every movement
  becomes a 120-150 ms crossfade; pops, shakes, iris, count-ups, pulse and haptics are off.
- Inventory of all transitions with durations is kept in `src/client/ui/motion.ts` so tests can
  assert the limits (D13).

### D8. Russian first

- Russian strings are written first, in a warm, short, informal "ты" voice; English mirrors the
  meaning, not the words.
- Glossary (fixed in `src/client/i18n/glossary.md`): кот (the seeker; "ловец" is retired), мышка
  / мышки (hiders), призрак (ghost), норка (mouse hole), сыр, маскировка (disguise), притвориться
  (to disguise as an object), сачок (net), лавка (shop), монетки (coins), очки (points), хозяин
  комнаты (host), раунд, прятки.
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

- `src/client/ui/sound.ts` synthesizes about 10 short cues with Web Audio oscillators and envelopes
  (no files): tap, toggle, countdown tick, "go", catch, caught, cheese taken, cheese delivered,
  round win, round lose. Each under 400 ms.
- The audio context starts on the first user gesture (autoplay rules). Master volume (default 70%)
  and mute are settings. Sounds never carry information that is not also shown.

### D10. Settings model

`Settings` becomes `{ mouseSensitivity, touchSensitivity, invertY, quality, volume, muted,
reduceMotion: "system" | "on" | "off" }`. `toggleCrouch`, `showFps` and `showStats` are dropped
from saved player settings; old saved values are ignored on load (unit tested). Debug toggles live
in a separate per-tab debug state (D11).

### D11. Debug flag

- `?debug=1` on any URL turns debug on for the tab (`sessionStorage`), `?debug=0` turns it off;
  development builds (`import.meta.env.DEV`) are always debug.
- Without debug: no FPS line, no graphics stats line and no developer section in settings, even if
  an old saved setting asks for them. `docs/playtest.md` is updated to use `?debug=1`.
- With debug: the FPS and stats lines render in a small monospace pill at the bottom-left above
  the joystick zone, outside all HUD zones.

### D12. Loading

- Boot splash as in D4.1, from the HTML, before the JS runs.
- Art loading progress (already reported by `loadArt`) is shown on the solo setup button, the lobby
  bar and, if a round starts first, the round toast (D4.7).
- Errors while loading art fall back to the collision boxes silently plus a one-line toast
  "Мебель не загрузилась — играем в коробках".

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

| Budget | Limit | Measured today | How it is checked |
|---|---|---|---|
| JS added by the interface (Brotli) | ≤ 30 KB | 0 (baseline 180.0 KB) | `npm run size:check` before/after, recorded in the PR; category budget 439.5 KB unchanged |
| CSS (Brotli) | ≤ 10 KB total | 2.2 KB | `npm run size:check` (category 19.5 KB) |
| Inline boot splash in `index.html` (Brotli) | ≤ 3 KB | 0.2 KB HTML | `npm run size:check` (category 19.5 KB) |
| Fonts | 0 bytes | 0 | category budget 0 |
| HUD work per frame on the reference phone | ≤ 0.5 ms median | not measured (text HUD) | `window.__nooks.hudStats()` (debug only) over a 3-minute round; playtest table |
| DOM writes per second in a round (no input) | ≤ 30 | not measured | unit test with a fake clock over a simulated round view |
| Screen transition | ≤ 240 ms | none | unit test over the motion inventory |
| Phase moments | ≤ 1.6 s each, input never blocked over 0.7 s | none | unit test over the motion inventory |
| Touch targets | ≥ 48 px, primary ≥ 76 px | 48-92 px | layout test in happy-dom on computed sizes from CSS variables, plus phone check |
| Text contrast | ≥ 4.5:1 | ~12:1 (light on dark) | token contrast test |

The phone reference devices are the ones in `docs/playtest.md` (Galaxy A52 class, iPhone 11).

### D15. Testing

- Unit tests (Vitest, happy-dom) per screen: renders in both languages without missing keys,
  shows the right controls for host and guest, disabled reasons, and error states.
- Router tests: the transition from each screen to each allowed next screen, Back button
  behaviour, rapid double navigation ends on the last screen with no leftover nodes.
- HUD tests: `HudView` from room fixtures for mouse, cat, ghost and spectator in hiding and
  seeking; DOM writes counted; no crouch control exists in any role.
- Motion tests: every entry in the inventory is within its budget; with reduced motion all
  durations are ≤ 150 ms and no transform animation is used.
- i18n tests: same keys in both dictionaries, plural forms for 0, 1, 2, 5, 11, 21, 22, 25 in
  Russian, no Cyrillic in English strings and no Latin words in Russian strings except allowed
  ones (key caps, "Esc").
- Settings tests: loading old saved settings with `toggleCrouch`, `showFps`, `showStats`.
- Debug flag tests: overlays absent without the flag, present with it.
- A screenshot script (`scripts/ui-shots.ts`, not in CI) captures every screen in both languages
  at the three viewports with Playwright and the system Chrome, for review in PRs (files go
  outside the repository).

### D16. Delivery plan

Implemented in four PRs after approval, each green in CI and reviewable alone:
1. Tokens, components, icon and mascot sprite, router with transitions, settings and debug flag,
   i18n plural helper and glossary (no visible flow change except styles).
2. Menus: boot, title, solo, friends, join, lobby, settings, errors.
3. Round: HUD components for all roles, touch controls without crouch, reveal, hiding, catch,
   ghost, round-end, rotate, pause, sound cues.
4. Results and shop, polish, screenshot set in both languages, playtest numbers.

## Risks / Trade-offs

- **No rounded font everywhere.** Windows and Android lack `ui-rounded`; they fall back to Segoe UI
  or Roboto. The style survives through shapes and color; a subset rounded font would cost about
  20-30 KB and needs an OFL font (not CC0) and a budget change. Asked as an open question.
- **Frame cost of DOM HUD on phones.** Kept low by diffing and composite-only motion; measured in
  the playtest. If it fails, rings switch to a single canvas.
- **Coordination with crouch removal.** The programmer's change removes crouch from rules and
  `player-controls`; this change touches only UI. If both edit `touch.ts` and `settings.ts`, the
  later PR rebases. The plan PR changes no code.
- **Transitions vs. latency.** Phase moments overlap with gameplay; the caught freeze is the only
  input stop (≤ 0.7 s) and happens when the server already made the player a ghost.
- **Copy for gendered Russian.** Neutral constructions read slightly formal in places; accepted to
  avoid misgendering players.

## Open Questions

1. Ship a small rounded font (Nunito subset, Latin + Cyrillic, about 25 KB, OFL) for a consistent
   look on Android and Windows? Needs a `fonts` budget and an OFL exception to the CC0 rule.
2. Retune the 12 player colors to warmer "yarn" tones (same count, checked for distinctness and
   color blindness)? It changes the scarf colors of the 3D characters too.
3. Name of the seeker in Russian: "кот" everywhere (proposed), retiring "ловец"?
4. Haptics on phones (short vibration on catch and button press): on by default, or off?
5. Should the title screen show a live 3D kitchen behind the menu once the art is cached (costs GPU
   on phones while idle), or the 2D illustration only (proposed)?
