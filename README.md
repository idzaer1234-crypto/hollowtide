# Hollowtide

A browser-playable voxel sandbox game built for the make.fun Minecraft-with-a-twist challenge.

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

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]