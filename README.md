# Emberfist Arena

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/sandytaztaz-hue/emberfist-arena-v5/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/sandytaztaz-hue/emberfist-arena-v5/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

A two-player fighting game on the burning docks. **Kara "The Ember Brawler"** — fast, fire fists, burning temper — against **Bryn "The Tide Knight"** — slow, heavy, impossible to move. Best of 3 rounds, first to 2 wins, 60-second timer. Vanilla JavaScript + Canvas 2D, all art drawn in code, all sound synthesized with WebAudio. No assets, no network.

## The fighters

| | Kara | Bryn |
|---|---|---|
| Style | Fast, fire fists | Slow, heavy, armoured |
| Jab | Ember Jab — fast straight punch | Hammer Swing — wide arc, long reach |
| Heavy | Ember Uppercut — rising fist, launches the foe | Tide Slam — overhead slam, crushes guards |
| Special | Ember Burst — flame explosion (25 super meter) | Anchor Toss — chained anchor projectile |
| Air | Cinder Dive — diving kick from the air | Anchor Drop — falling hammer from the air |

## Systems

- **Block** with chip damage (Tide Slam crushes guards)
- **Hitstop** on every hit, **super meter** that builds as you fight
- **Combo counter**, floating damage numbers, impact sparks and flames
- **Round-win pips**, 60-second timer, K.O. and match-results screens with full stats
- Dense 3D HUD: beveled health bars with damage-lag ghosts, raised timer medallion, super meters with a 25-meter burst tick, controls bar

## Controls

| | P1 — Kara | P2 — Bryn |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S | ↓ |
| Jab | J | , (comma) |
| Heavy | K | . (period) |
| Special | L | / (slash) |
| Air move | K in the air (Cinder Dive) | / in the air (Anchor Drop) |

Enter advances: title → character select → fight. On the results screen, Enter goes to the next stage (The Sunken Pier), R rematches, S saves the replay. Clicking works too. M mutes.

## Play it

Serve `game/` with any static server and open `index.html`, for example:

```sh
cd game && python3 -m http.server 8080
```

## Layout

- `game/index.html` — the page
- `game/src/fighters.js` — fighter data: stats, palettes, moves
- `game/src/engine.js` — physics, hitboxes, rounds, timer, meter, combos
- `game/src/input.js` — keyboard + mouse intents for both players
- `game/src/render.js` — stage, shaded 3D fighters, HUD, screens
- `game/src/audio.js` — synthesized WebAudio sound effects
- `game/src/shots.js` — staged screenshot states (`?shot=1..4`)
- `game/src/main.js` — 60 fps loop and screen flow
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — four real frames from the running game

## License

MIT — see `LICENSE`.

<sub>Entered on [make.fun](https://make.fun/?ref=6sv3wnda&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
