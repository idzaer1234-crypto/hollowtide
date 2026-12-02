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

Use the on-screen controls and HUD in the browser. The game includes a title screen, sandbox exploration/building, and an ascension/fail-state flow with restart support.

## Build output

The make.fun dossier is generated at `out/dossier.json` by running `main.ts`. The `out/` directory is generated and is not required in the source archive.
