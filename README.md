# Hollowtide

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/idzaer1234-crypto/hollowtide/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/idzaer1234-crypto/hollowtide/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A browser-playable voxel sandbox game built for the make.fun “Make Minecraft (with a twist!)” challenge.

## Run locally

Requirements: Node.js 22 or newer.

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
node serve.ts
```

Open http://localhost:8080 in a browser.

## Project layout

- `main.ts` — game entry point and make.fun output/dossier generation.
- `game/` — gameplay implementation and assets.
- `vendor/makefun-game.ts` — original make.fun game harness dependency; kept unchanged.
- `screenshots/` — four representative gameplay screenshots.
- `serve.ts` — local development server.
- `LICENSE` — MIT License.

## Controls and gameplay

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | walk the isle |
| `Shift` | sprint |
| `Space` | jump |
| Left click | break the block under the crosshair |
| Right click | place the selected block |
| `1` `2` `3` / mouse wheel | loam / basalt / coral |
| `Esc` | pause |
| `R` | restart the run |
| `Enter` | start, resume, or dig a new isle from a result screen |

Six tide-shards sleep in the rock: dig all six out to win. Mining a block lightens the isle and
floats it higher (a shard lifts it further), placing one weighs it back down, and the sea climbs
the whole time — when it reaches your feet, the run is lost. The title, pause, win and loss
screens are DOM overlays; the HUD shows the shard count, tide margin, buoyancy, toasts and the
hotbar.

A seed can be fixed with `?seed=9001`, and the screenshot scenes are staged with
`?shot=start|play|build|lost|win` (add `&seed=N`).

## Build output

The make.fun dossier is generated at `out/dossier.json` by running `main.ts`. The `out/` directory is generated and is not required in the source archive.
