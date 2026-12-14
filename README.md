# Emberline Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/laylajenap/emberline-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/laylajenap/emberline-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: five wardens — Knight, Archer,
Pyromancer, Cleric and Scout — hold a river ford against the Ash Warden's raiding
party on a 13×9 grid. Terrain changes the plan (forest and ruins grant cover,
hills extend ranged reach, the river opens only at the bridge, the ember shrine
heals its holder), every strike is previewed with an honest damage forecast
(hit %, damage, crit, cover, counterattack), each hero carries a cooldown
ability, and the enemy AI scores every tile it can reach — hunting the wounded,
the soft targets, and kills. Two maps, three difficulties, star rating, battle
log, synthesized sound, mouse + touch + full keyboard play. No assets, no
network, no build step: all art is drawn in code.

Entered in the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
($100, deadline 14 Dec 2026 16:00 UTC).

## Run it

```sh
node serve.ts
# open http://localhost:8137
```

Or open `game/index.html` through any static file server. Node 22.18+ for the
hand-in program:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- Click a hero: blue tiles are movement (terrain costs apply), red frames are
  strike range. Hover a raider for the forecast, click to strike.
- Each hero moves and acts once per turn; abilities recharge over 3 turns.
- End the turn and the raiders move. Defeat the whole party to win; stars
  reward speed and keeping every hero alive.
- Keys: arrows/WASD + Enter, Tab next hero, Space end turn, U undo move,
  H help, M mute.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` split by job:
  config, state, pathfinding, combat, ai, render, audio, main)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` out and writes
  `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `screenshots/` — real renders of the game in a browser
- `serve.ts` — local static server for play-testing

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
