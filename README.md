# Akar Senja — Labirin Peta Kabut

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Rizaltri13/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Rizaltri13/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game built for the [make.fun best-maze-game-20261212-1200 bounty](https://make.fun/bounty/best-maze-game-20261212-1200): carry a lantern through five depths of a dusk mangrove root labyrinth, map the fog as you go, hunt gold keys in the dead ends, open the locked root-gates, dodge the root wardens (a touch costs +10 seconds), and reach the glowing exit gate. Every run is timed and step-counted, and the victory panel rates you with stars against par time, par steps and the gems you gathered.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

- **WASD / arrows** — move (smooth, with wall sliding)
- **Click** — walk to a point along a marked path
- **Shift** — sprint (drains stamina) · **Space** — lantern flare (widens the light, costs stamina)
- **P** pause · **H** help · **R** restart · **M** mute · **Enter** start

## How it is built

Plain Canvas 2D + WebAudio, no libraries, no assets, no build step. Mazes are seeded (recursive backtracker with braided loops) and BFS-validated so start → key → gate → exit always connects. The source is split one job per file under `game/src/`: `config.js` (tuning and colours), `random.js` (seeded RNG), `maze.js` (generation and route-finding), `world.js` (movement, wardens, keys, timer, win), `input.js`, `render.js` (lantern fog, minimap, HUD, screens), `audio.js` (synthesized sound), `shots.js` (staged screenshot states) and `main.js` (boot and loop).

Hand the entry in with `MAKEFUN_OUTPUT_DIR=out node main.ts`; it copies `game/` and `screenshots/` to the output and writes `dossier.json` via the vendored make.fun library.
