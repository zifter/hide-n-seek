# Glossary (redesign-game-ui D8, D19, interface v3)

Russian is written first: short and plain, sentence case, informal «ты», a verb and its object
(«Создать комнату», «Начать раунд»). No exclamation marks in the HUD, no capitals for emphasis.
Game words only, no story on top: комната, раунд, игроки, кот, мыши. Light humour only where there
is a pause (award names, the pause sheet), at most one line per screen; it teases the situation,
never a player. English says the same in its own words, as briefly. Safe to stream.

| Russian | English | Notes |
|---|---|---|
| кот | cat | The seeker, everywhere. «Ловец» is retired. |
| мышь, мыши | mouse, mice | The hiders. |
| призрак | ghost | A caught mouse. «Дальше — призраком», never «выбыл». |
| норка | mouse hole | |
| сыр | cheese | |
| маска | mask | The disguise: «Стать: тапок», «Снять». |
| сачок | net | |
| капкан, хлопушка | mousetrap, popper | |
| клетка | cage | Caught mice wait in it: «в клетке», «на воле», «спасение». |
| заражение | infection | The mode. A mouse «становится котом», the net «в сачке»; never «заразил(а)» or illness words. |
| последняя мышь | last mouse | The winner of Infection. |
| эхо | echo | The cat calls it. It shows (показывает), never «scans». |
| лавка | shop | |
| монеты | coins | Shown with the coin icon, never ★. |
| очки | points | |
| хозяин | host | |
| комната | room | |
| раунд | round | |
| игроки | players | |
| зрители | watching | Late joiners in a running round. |
| тайники | hiding places | The tab with who hid where. |
| финал | finale | The last 30 s (20 s) of seeking. |
| повтор | replay | |
| награды | awards | |

## No gendered forms

The game does not know a player's gender. No gendered verb or adjective next to a player name or
addressed to the player. Use nouns, the present tense or impersonal forms:

- «В сачке: {names}», «Ты в сачке», not «Пойман(а)».
- «{name} выходит», not «ушёл / ушла».
- «не поймали», «в сачке на 1:12», «вне игры с 1:40» in results.
- «Тренировка с ботами», not «Играть одному».

A unit test scans the Russian dictionary for gendered forms.

## Plurals

`{plural:n|one|few|many|other}` in Russian and `{plural:n|one|other}` in English: «1 бот, 2 бота,
5 ботов», «Осталось 1 мышь, 2 мыши, 5 мышей».
