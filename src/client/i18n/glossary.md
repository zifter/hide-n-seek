# Glossary (redesign-game-ui D8, D19)

Russian is written first, in the voice of an over-the-top evening show announcer: short, cheeky,
informal «ты», uppercase for headlines. English mirrors the meaning and the joke, not the words.
Jokes tease the situation, never a player. No crude or sexual humour, no swearing, no blood or
alcohol; safe to stream.

| Russian | English | Notes |
|---|---|---|
| кот | cat | The seeker, everywhere. «Ловец» is retired. In show lines also «чемпион» / "champ". |
| мышь, мыши | mouse, mice | The hiders. In show lines «участник» / "contestant". |
| призрак | ghost | A caught mouse. «Вне игры: призрак», never «выбыл». |
| норка | mouse hole | |
| сыр | cheese | |
| маска, в образе | disguise, in character | |
| сачок | net | |
| капкан, хлопушка | mousetrap, popper | |
| лавка | shop | |
| монеты (★) | coins (★) | |
| очки | points | |
| хозяин | host | «ведущий» only in jokes. |
| выпуск | episode | Used for a round in show lines; «раунд» in rules and tables. |
| в эфире | live | |
| студия | studio | The room in show lines; «комната» in technical errors. |
| повтор | replay | |
| награды | awards | |

## No gendered forms

The game does not know a player's gender. No gendered verb or adjective next to a player name or
addressed to the player. Use nouns, the present tense or impersonal forms:

- «В сачке: {names}», not «Пойман(а)».
- «{name} уходит со сцены», not «ушёл / ушла».
- «не поймали», «в сачке на 1:12», «вне игры с 1:40» in results.
- «Репетиция в одиночку», not «Играть одному».

A unit test scans the Russian dictionary for gendered forms.

## Plurals

`{plural:n|one|few|many|other}` in Russian and `{plural:n|one|other}` in English: «1 бот, 2 бота,
5 ботов».
