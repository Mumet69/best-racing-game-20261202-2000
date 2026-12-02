# Aurora Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Mumet69/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Mumet69/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Aurora Grand Prix is a top-down 2D canvas racing game set on the Northlight Circuit, a closed loop with hairpins, sweepers, and a long start straight under the aurora sky. You start last on a five-car grid and race 3 laps against 4 AI rivals, fighting through the pack to the chequered flag. A live HUD tracks your lap (1/3), position, current and best lap times, and speed in km/h, with a minimap and a position tower showing the whole field. The race opens with a five-light countdown, and crossing the line ends in a full results table with best laps and totals — race again from there as many times as you like.

Off the asphalt the grass is slow, so brake early for the hairpins and carry speed through the fast corners if you want to catch the leaders.

## Play

Serve the `game/` folder with any static server, then open it in a desktop browser:

```sh
cd game
python3 -m http.server 8000
# open http://localhost:8000
```

- **Drive:** Arrow keys or WASD (up/W accelerate, down/S brake/reverse, left/right steer)
- **Pause:** P or the pause button
- **Menus:** mouse — Start Race, Resume, Restart, Race Again

## Layout

- `main.ts` — hand-in program (Node 22, standard library only): copies `game/` and `screenshots/` into `MAKEFUN_OUTPUT_DIR` and writes `dossier.json`. Deterministic: two runs produce byte-identical output.
- `game/index.html` — page shell, HUD, menu, pause and results overlays
- `game/main.js` — game loop and wiring
- `game/track.js` — Northlight Circuit definition and geometry
- `game/car.js` — car physics, progress and lap tracking
- `game/opponents.js` — the 4 AI rivals
- `game/race.js` — race state machine: menu, countdown, racing, finished
- `game/render.js` — canvas rendering
- `game/input.js` — keyboard input
- `game/audio.js` — engine and race sounds
- `game/style.css` — HUD and overlay styling
- `screenshots/` — 4 screenshots (cover, action, countdown, results)
- `vendor/makefun-game.ts` — make.fun kit helper, unchanged

<!-- x8txzvb2 -->
