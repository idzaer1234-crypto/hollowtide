// The four screenshot scenes behind ?shot=start|play|build|lost|win (with &seed=N). Each one stages a
// real run of the rules: blocks are broken and placed through the game's own calls, so the frame shows
// what play really looks like. The camera is the player's, except on the title scene.
import { AIR } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

/** Look from a point toward a target point, returning the yaw/pitch the player camera uses. */
function lookAt(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return { yaw: Math.atan2(-dx / len, -dz / len), pitch: Math.asin(dy / len) };
}

/** Find a standable air cell near a point: two air blocks over a solid one. */
function standNear(world, x, y, z, radius = 7) {
  for (let r = 0; r <= radius; r += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (let dy = 2; dy >= -3; dy -= 1) {
          const px = x + dx;
          const py = y + dy;
          const pz = z + dz;
          if (world.get(px, py, pz) === AIR && world.get(px, py + 1, pz) === AIR && world.isSolid(px, py - 1, pz) && !world.isSolid(px, py - 2, pz)) {
            return { x: px + 0.5, y: py, z: pz + 0.5 };
          }
        }
      }
    }
  }
  return null;
}

/** Build a straight run of blocks (by the game's own placement rule) and return how many landed. */
function buildLine(game, from, to, slot, step = 1) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const length = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  let placed = 0;
  for (let i = 0; i <= length; i += step) {
    const t = length === 0 ? 0 : i / length;
    const x = Math.round(from[0] + dx * t);
    const y = Math.round(from[1] + dy * t);
    const z = Math.round(from[2] + dz * t);
    if (game.placeAt(x, y, z, slot)) placed += 1;
  }
  return placed;
}

/**
 * Stage the named scene on `game`. Returns { title: boolean } so the main module knows whether to use
 * the orbit camera instead of the player's eyes.
 */
export function stageShot(name, game) {
  game.reset(false);
  if (name !== 'play' && name !== 'build' && name !== 'lost' && name !== 'win') {
    game.mode = MODE_TITLE;
    return { title: true };
  }

  game.mode = MODE_PLAY;
  game.inventory = [26, 24, 9];
  game.lift = 7.4;
  game.tide = 10.5;
  game.seaY = 4 + game.tide;
  game.shards = 2;
  game.blocksMined = 74;
  game.time = 64;

  const world = game.world;
  const player = game.player;

  if (name === 'play') {
    // On the eastern rim, looking out along the coast over the climbing sea.
    const center = [world.width / 2, world.depth / 2];
    const islet = [world.width / 2 + 39, 45, world.depth / 2 + 15];
    const dx = islet[0] - center[0];
    const dz = islet[2] - center[1];
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    let rim = null;
    for (let r = 8; r < 40; r += 1) {
      const x = Math.round(center[0] + dirX * r);
      const z = Math.round(center[1] + dirZ * r);
      const top = world.surfaceY(x, z);
      if (top > 0) rim = { x, z, top };
      else if (rim) break;
    }
    if (!rim) rim = { x: Math.round(center[0]), z: Math.round(center[1]), top: world.surfaceY(Math.round(center[0]), Math.round(center[1])) };
    const top = rim.top;
    // Turn the view along the coast so the sea and sky are open, and cut a small ledge at the drop.
    const viewAngle = Math.atan2(dirZ, dirX) + 1.15;
    const vx = Math.cos(viewAngle);
    const vz = Math.sin(viewAngle);
    game.digAt(rim.x, top, rim.z);
    game.digAt(rim.x, top - 1, rim.z);
    for (let i = 0; i < 3; i += 1) {
      game.placeAt(Math.round(rim.x + vx * (i + 1)), top - 1, Math.round(rim.z + vz * (i + 1)), 1);
    }
    player.pos = [rim.x + 0.5, top + 1.05, rim.z + 0.5];
    const look = lookAt([player.pos[0], player.pos[1] + 1.62, player.pos[2]], [rim.x + vx * 26, top - 3.5, rim.z + vz * 26]);
    player.yaw = look.yaw;
    player.pitch = look.pitch;
    game.target = { x: Math.round(rim.x + vx * 2), y: top - 1, z: Math.round(rim.z + vz * 2), normal: [0, 1, 0] };
    game.lift = 9.2;
    game.blocksMined = 92;
    game.tide = 7.5;
    game.time = 71;
  }

  if (name === 'build') {
    // A basalt span built out from the western ridge toward the cloudstone islet.
    const cx = Math.floor(world.width / 2);
    const cz = Math.floor(world.depth / 2);
    const isletX = cx - 40;
    const isletZ = cz - 6;
    const isletTop = world.surfaceY(isletX, isletZ);
    const dx = isletX - cx;
    const dz = isletZ - cz;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    let rim = null;
    for (let r = 8; r < 40; r += 1) {
      const x = Math.round(cx + dirX * r);
      const z = Math.round(cz + dirZ * r);
      const top = world.surfaceY(x, z);
      if (top > 0) rim = { x, z, top };
      else if (rim) break;
    }
    if (!rim) rim = { x: cx, z: cz, top: world.surfaceY(cx, cz) };
    const y0 = rim.top + 1;
    // Two wide, running from the rim out over the water, with a coral lamp at the end.
    const endStep = 14;
    for (let step = 1; step <= endStep; step += 1) {
      const bx = Math.round(rim.x + dirX * step);
      const bz = Math.round(rim.z + dirZ * step);
      const by = y0 + (step > endStep - 3 ? step - (endStep - 3) : 0);
      for (const side of [0, 1]) {
        const sx = bx + (side === 0 ? 0 : -Math.round(dirZ));
        const sz = bz + (side === 0 ? 0 : Math.round(dirX));
        game.placeAt(sx, by, sz, 1);
      }
    }
    const endX = Math.round(rim.x + dirX * endStep);
    const endZ = Math.round(rim.z + dirZ * endStep);
    game.placeAt(endX, y0 + 2, endZ, 2);
    game.placeAt(Math.round(rim.x + dirX * 7), y0 + 2, Math.round(rim.z + dirZ * 7), 2);
    player.pos = [rim.x - dirX * 2.5 + 0.5, rim.top + 1.02, rim.z - dirZ * 2.5 + 0.5];
    const look = lookAt([player.pos[0], player.pos[1] + 1.62, player.pos[2]], [endX, y0 + 2.2, endZ]);
    player.yaw = look.yaw;
    player.pitch = look.pitch - 0.05;
    game.target = { x: endX, y: y0 + 1, z: endZ, normal: [0, 1, 0] };
    game.shards = 3;
    game.lift = 4.2;
    game.tide = 8.2;
    game.time = 138;
    game.inventory = [12, 6, 4];
    game.slot = 1;
    void isletTop;
    void buildLine;
  }

  if (name === 'lost') {
    const cx = Math.floor(world.width / 2);
    const cz = Math.floor(world.depth / 2);
    const top = world.surfaceY(cx + 18, cz + 4);
    player.pos = [cx + 18.5, top + 1.02, cz + 4.5];
    player.yaw = 0.7;
    player.pitch = -0.12;
    game.lift = -0.6;
    game.tide = top + 1.6 - 4;
    game.seaY = 4 + game.tide;
    game.shards = 4;
    game.time = 191;
    game.blocksMined = 131;
    game.mode = MODE_LOST;
    game.stats = { time: game.time, shards: 4, mined: 131, placed: 22, lift: game.lift };
  }

  if (name === 'win') {
    const cx = Math.floor(world.width / 2);
    const cz = Math.floor(world.depth / 2);
    const top = world.surfaceY(cx + 11, cz + 9);
    player.pos = [cx + 11.5, top + 1.02, cz + 9.5];
    player.yaw = -1.9;
    player.pitch = 0.06;
    game.shards = 6;
    game.lift = 18.5;
    game.tide = 12;
    game.seaY = 4 + game.tide;
    game.time = 164;
    game.blocksMined = 143;
    game.mode = MODE_WON;
    game.stats = { time: game.time, shards: 6, mined: 143, placed: 31, lift: game.lift };
  }

  player.vel = [0, 0, 0];
  player.onGround = true;
  return { title: false };
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]