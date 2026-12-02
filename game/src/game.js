// The rules of Hollowtide: dig blocks to lighten the isle and float it up, place them to weigh it down,
// gather the six tide-shards, and keep your feet above the climbing sea. Title, play, win, lose, restart.
import {
  AIR,
  BASALT,
  BEDROCK,
  CORAL,
  DEEPROCK,
  DIG_INTERVAL,
  EYE_HEIGHT,
  HOTBAR,
  LIFT_PER_BLOCK,
  LOAM,
  MOSS,
  PLACE_INTERVAL,
  SEA_BASE,
  SHARD,
  SHARD_LIFT,
  SHARD_TOTAL,
  TIDE_RATE,
} from './config.js';
import { blocksPlayer, createPlayer, raycast, updatePlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const UNSHAKEABLE = new Set([BEDROCK]);

/** Which hotbar slot a mined block refills, or -1 when it cannot be carried. */
function slotOfBlock(id) {
  if (id === LOAM || id === MOSS) return 0;
  if (id === BASALT || id === DEEPROCK) return 1;
  if (id === CORAL) return 2;
  return -1;
}

export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world.spawnPoint());

  const game = {
    seed,
    world,
    player,
    mode: MODE_TITLE,
    lift: 0,
    tide: 0,
    seaY: SEA_BASE,
    time: 0,
    shards: 0,
    shardTotal: SHARD_TOTAL,
    inventory: [6, 3, 1],
    slot: 0,
    blocksMined: 0,
    blocksPlaced: 0,
    target: null,
    digCooldown: 0,
    placeCooldown: 0,
    toasts: [],
    danger: 0,
    stats: { time: 0, shards: 0, mined: 0, placed: 0, lift: 0 },
    audio: null,
    hintShown: false,
    lastDangerToast: -Infinity,
  };

  function sfx(name) {
    if (game.audio) game.audio.play(name);
  }

  function toast(text, kind = 'info', seconds = 3.2) {
    game.toasts.push({ text, kind, until: game.time + seconds, born: game.time });
    if (game.toasts.length > 4) game.toasts.shift();
  }

  game.reset = function reset(startPlaying = false) {
    world.reset();
    const spawn = world.spawnPoint();
    player.pos = [spawn.x, spawn.y + 0.02, spawn.z];
    player.vel = [0, 0, 0];
    player.yaw = Math.PI * 0.86;
    player.pitch = -0.22;
    player.onGround = false;
    game.lift = 0;
    game.tide = 0;
    game.seaY = SEA_BASE;
    game.time = 0;
    game.shards = 0;
    game.inventory = [6, 3, 1];
    game.slot = 0;
    game.blocksMined = 0;
    game.blocksPlaced = 0;
    game.digCooldown = 0;
    game.placeCooldown = 0;
    game.toasts = [];
    game.danger = 0;
    game.hintShown = false;
    game.lastDangerToast = -Infinity;
    game.mode = startPlaying ? MODE_PLAY : MODE_TITLE;
    game.target = null;
    game.stats = { time: 0, shards: 0, mined: 0, placed: 0, lift: 0 };
  };

  game.eye = function eye() {
    return [player.pos[0], player.pos[1] + EYE_HEIGHT, player.pos[2]];
  };

  game.margin = function margin() {
    return player.pos[1] + game.lift - game.seaY;
  };

  /** Break the block at x,y,z under the rules; returns true when something happened. */
  game.digAt = function digAt(x, y, z) {
    const id = world.get(x, y, z);
    if (id === AIR) return false;
    if (UNSHAKEABLE.has(id)) {
      toast('The anchor stone holds the isle together.', 'deny', 2.2);
      sfx('deny');
      return false;
    }
    if (id === SHARD) {
      world.set(x, y, z, AIR);
      game.shards += 1;
      game.lift += SHARD_LIFT;
      toast(`Tide-shard ${game.shards} of ${game.shardTotal} lifts the isle`, 'shard', 3.4);
      sfx('shard');
      if (game.shards >= game.shardTotal) {
        game.mode = MODE_WON;
        game.stats = { time: game.time, shards: game.shards, mined: game.blocksMined, placed: game.blocksPlaced, lift: game.lift };
        sfx('win');
      }
      return true;
    }
    const slot = slotOfBlock(id);
    world.set(x, y, z, AIR);
    if (slot >= 0) game.inventory[slot] += 1;
    game.blocksMined += 1;
    game.lift += LIFT_PER_BLOCK;
    sfx('dig');
    return true;
  };

  /** Put the selected block into the empty cell at x,y,z; returns true when it was placed. */
  game.placeAt = function placeAt(x, y, z, slot = game.slot) {
    if (world.get(x, y, z) !== AIR) return false;
    if (blocksPlayer(player, x, y, z)) {
      toast('You are standing there.', 'deny', 1.6);
      return false;
    }
    if (game.inventory[slot] <= 0) {
      toast(`No ${HOTBAR[slot].label} left — dig some more.`, 'deny', 1.8);
      sfx('deny');
      return false;
    }
    const block = HOTBAR[slot].block;
    if (!world.set(x, y, z, block)) return false;
    game.inventory[slot] -= 1;
    game.blocksPlaced += 1;
    game.lift -= LIFT_PER_BLOCK;
    sfx('place');
    return true;
  };

  game.selectSlot = function selectSlot(index) {
    if (index < 0 || index >= HOTBAR.length) return;
    if (index !== game.slot) sfx('tick');
    game.slot = index;
  };

  game.step = function step(dt, controls) {
    if (game.mode !== MODE_PLAY) return;
    game.time += dt;
    game.digCooldown = Math.max(0, game.digCooldown - dt);
    game.placeCooldown = Math.max(0, game.placeCooldown - dt);
    for (let i = game.toasts.length - 1; i >= 0; i -= 1) if (game.toasts[i].until <= game.time) game.toasts.splice(i, 1);

    updatePlayer(player, world, dt, controls);
    game.target = raycast(world, player);

    const minedBefore = game.blocksMined;
    if (controls.dig && game.digCooldown <= 0 && game.target) {
      const t = game.target;
      if (t.y > 0) game.digAt(t.x, t.y, t.z);
      game.digCooldown = DIG_INTERVAL;
    }
    if (controls.place && game.placeCooldown <= 0 && game.target) {
      const t = game.target;
      const x = t.x + t.normal[0];
      const y = t.y + t.normal[1];
      const z = t.z + t.normal[2];
      if (y > 0 && y < world.height) game.placeAt(x, y, z);
      game.placeCooldown = PLACE_INTERVAL;
    }
    void minedBefore;

    game.tide += TIDE_RATE * dt;
    game.seaY = SEA_BASE + game.tide;
    const margin = game.margin();
    game.danger = Math.max(0, Math.min(1, 1 - margin / 14));

    if (!game.hintShown && game.time > 6) {
      game.hintShown = true;
      toast('Every block you break lifts the isle. Build, and it sinks.', 'info', 5.5);
    }
    if (margin < 5.5 && margin > 0 && game.time - game.lastDangerToast > 4) {
      // One warning every four seconds: the old parity test fired on every step for half a second,
      // pushing the other toasts out and keeping the warning on screen for good.
      game.lastDangerToast = game.time;
      toast('The tide is almost at your feet — dig!', 'danger', 2.2);
    }
    if (margin <= 0.05) {
      game.mode = MODE_LOST;
      game.stats = { time: game.time, shards: game.shards, mined: game.blocksMined, placed: game.blocksPlaced, lift: game.lift };
      sfx('lose');
      return;
    }

    if (game.time > 0.5 && Math.floor(game.time * 2) !== Math.floor((game.time - dt) * 2)) {
      const underfoot = world.isSolid(Math.floor(player.pos[0]), Math.floor(player.pos[1] - 0.2), Math.floor(player.pos[2]));
      player.onGround = player.onGround || underfoot;
    }
  };

  game.collected = function collected() {
    return game.shardTotal - game.shards;
  };

  return game;
}
