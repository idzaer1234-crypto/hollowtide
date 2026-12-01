// Boot and the one loop: input each frame, fixed 1/60 s rules steps, then the renderer paints the isle.
// Title, play, pause, win and loss screens live in the DOM; the canvas is the world behind them.
//
// ?seed=N fixes the world. ?shot=start|play|build|lost|win (with &seed=N) stages that scene, paints it
// three times and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const game = createGame(seed);
const renderer = createRenderer(canvas);
window.__game = game;
window.__renderer = renderer;
const ui = createUI();
const audio = createAudio();
game.audio = audio;
game.reset(false);

const camera = { pos: [48, 34, 60], yaw: 0, pitch: 0 };

function lookAngles(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(-dx / len, -dz / len), pitch: Math.asin(Math.max(-1, Math.min(1, dy / len))) };
}

function orbitCamera(time) {
  const angle = 2.35 + time * 0.055;
  const dist = 82;
  const pos = [48 + Math.cos(angle) * dist, 60 + Math.sin(time * 0.19) * 2.6, 48 + Math.sin(angle) * dist];
  const look = lookAngles(pos, [48, 27, 48]);
  camera.pos = pos;
  camera.yaw = look.yaw;
  camera.pitch = look.pitch;
  return camera;
}

function playerCamera() {
  const eye = game.eye();
  camera.pos = eye;
  camera.yaw = game.player.yaw;
  camera.pitch = game.player.pitch;
  return camera;
}

function pumpChunks() {
  for (const chunk of game.world.consumeDirty()) renderer.uploadChunk(chunk.cx, chunk.cz, chunk.mesh);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function storeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
  } catch {
    // private mode: the record just does not save
  }
}

function renderFrame(time) {
  pumpChunks();
  renderer.draw({
    world: game.world,
    camera: game.mode === MODE_TITLE ? orbitCamera(time) : playerCamera(),
    lift: game.lift,
    seaY: game.seaY,
    time,
    target: game.mode === MODE_PLAY ? game.target : null,
    lights: game.world.lights,
    mode: game.mode,
  });
}

function showForMode() {
  if (game.mode === MODE_TITLE) ui.showScreen('title');
  else if (game.mode === MODE_PAUSED) ui.showScreen('paused');
  else if (game.mode === MODE_WON) ui.showScreen('won');
  else if (game.mode === MODE_LOST) ui.showScreen('lost');
  else ui.showScreen(null);
}

function runShot(name) {
  const info = stageShot(name, game);
  showForMode();
  const best = readBest();
  if (game.mode === MODE_WON) ui.fillWin(game.stats, best);
  if (game.mode === MODE_LOST) ui.fillLose(game.stats);
  ui.update(game);
  const time = 11.4;
  let frames = 0;
  function paint() {
    renderFrame(time);
    frames += 1;
    if (frames < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accum = 0;
  let last = performance.now();
  let previousMode = game.mode;

  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  });

  // The screens are DOM, so a click on them is a click on the game: start, resume or restart.
  for (const id of ['screen-title', 'screen-won', 'screen-lost', 'screen-paused']) {
    const node = document.getElementById(id);
    node.addEventListener('mousedown', (event) => {
      event.preventDefault();
      audio.unlock();
      if (game.mode === MODE_PAUSED) game.mode = MODE_PLAY;
      else if (game.mode !== MODE_PLAY) game.reset(true);
      input.requestLock();
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameTime = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const snapshot = input.read();

    if ((snapshot.look.dx || snapshot.look.dy) && game.mode === MODE_PLAY) {
      game.player.yaw -= snapshot.look.dx * 0.0023;
      game.player.pitch = Math.max(-1.45, Math.min(1.45, game.player.pitch - snapshot.look.dy * 0.0021));
    }
    if (snapshot.slot >= 0) game.selectSlot(snapshot.slot);
    if (snapshot.wheel !== 0) game.selectSlot((game.slot + snapshot.wheel + 3) % 3);

    if (game.mode === MODE_TITLE || game.mode === MODE_WON || game.mode === MODE_LOST) {
      if (snapshot.confirm || snapshot.restart) {
        audio.unlock();
        game.reset(true);
        input.requestLock();
      }
    } else if (game.mode === MODE_PAUSED) {
      if (snapshot.pause || snapshot.confirm) {
        game.mode = MODE_PLAY;
        input.requestLock();
      }
    } else if (snapshot.restart) {
      game.reset(true);
    } else if (snapshot.pause) {
      game.mode = MODE_PAUSED;
    }

    accum += frameTime;
    while (accum >= STEP && game.mode === MODE_PLAY) {
      game.step(STEP, {
        forward: snapshot.forward,
        back: snapshot.back,
        left: snapshot.left,
        right: snapshot.right,
        jump: snapshot.jump,
        sprint: snapshot.sprint,
        dig: snapshot.dig,
        place: snapshot.place,
      });
      accum -= STEP;
    }
    if (game.mode !== MODE_PLAY) accum = 0;

    if (previousMode === MODE_PLAY && game.mode === MODE_WON) {
      if (best === 0 || game.time < best) {
        best = Math.floor(game.time);
        storeBest(best);
      }
    }
    if (game.mode === MODE_WON && previousMode !== MODE_WON) ui.fillWin(game.stats, best);
    if (game.mode === MODE_LOST && previousMode !== MODE_LOST) ui.fillLose(game.stats);
    previousMode = game.mode;

    audio.setDanger(game.danger);
    showForMode();
    ui.update(game);
    renderFrame(now / 1000);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]