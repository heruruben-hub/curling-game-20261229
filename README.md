# Pebblelight Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/heruruben-hub/curling-game-20261229/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/heruruben-hub/curling-game-20261229/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match in the browser: four ends, six stones a side, against
the Glacier skip. You throw for Ember. The sheet is seen from above — hack,
hog line, free-guard zone, house and button — with the end, hammer and score
always on screen.

## How to play

- **Mouse** aims. The dotted preview line bends with your spin.
- **A / D** (or Q / E, arrow keys, mouse wheel) set the spin: the stone curls
  left or right, more sharply as it slows.
- **Hold mouse or SPACE** to charge the weight — guard, draw, firm, hit and
  roll, takeout — and **release** to deliver.
- **Hold SPACE or mouse while the stone slides** to sweep: the brush trail
  shines on the ice, friction drops, and the line straightens. Sweep stamina
  is limited, so spend it where it matters.
- **P** pause, **R** restart, **M** mute, **H** help.

Only the team with the stone closest to the button scores, one point per
stone closer than the opponent's best. The hammer (last stone) passes to the
team that did not score; a blank end keeps it. Stones stopping before the hog
line or sliding past the back line come off, and early guards are protected
by the free-guard rule. The Glacier skip guards, draws, freezes and takes out
with human-sized errors.

All art is drawn on canvas and all sound (granite rumble, stone clacks, brush
swishes, score chime) is synthesized with WebAudio. No assets, no libraries,
no network requests.

## Run it

Serve `game/` with any static server, or:

```sh
node serve.ts   # then open the printed local address
```

## Layout

- `game/index.html`, `game/styles.css` — page shell
- `game/js/state.js` — sheet geometry, teams, ends, hammer, scoring
- `game/js/physics.js` — friction, curl, sweeping, collisions, line rules
- `game/js/ai.js` — the Glacier skip's shot selection
- `game/js/render.js` — sheet, stones, brush trail, scoreboard, overlays
- `game/js/audio.js` — synthesized WebAudio sound
- `game/js/scenes.js` — fixed demonstration positions (`?scene=cover` etc.)
- `game/js/main.js` — input and the delivery loop
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library

MIT licensed; see `LICENSE`.
