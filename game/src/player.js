// The player: an AABB that walks, jumps and collides with the voxel grid, plus the crosshair ray that
// finds the block under the mouse. Feet at `pos`, eyes at pos.y + EYE_HEIGHT, camera yaw/pitch in radians.
import {
  AIR_CONTROL,
  EYE_HEIGHT,
  GRAVITY,
  JUMP_SPEED,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  REACH,
  SPRINT_SPEED,
  WALK_SPEED,
} from './config.js';

export function createPlayer(spawn) {
  return {
    pos: [spawn.x, spawn.y + 0.02, spawn.z],
    vel: [0, 0, 0],
    yaw: Math.PI * 0.86,
    pitch: -0.22,
    onGround: false,
    walkTime: 0,
  };
}

function overlapsSolid(world, x, y, z) {
  const r = PLAYER_RADIUS;
  const x0 = Math.floor(x - r);
  const x1 = Math.floor(x + r);
  const y0 = Math.floor(y + 0.001);
  const y1 = Math.floor(y + PLAYER_HEIGHT - 0.001);
  const z0 = Math.floor(z - r);
  const z1 = Math.floor(z + r);
  for (let bx = x0; bx <= x1; bx += 1) {
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        if (world.isSolid(bx, by, bz)) return true;
      }
    }
  }
  return false;
}

/** Move along one axis and stop at the first solid block, reporting whether it hit. */
function moveAxis(player, world, axis, amount) {
  if (amount === 0) return false;
  const next = player.pos.slice();
  next[axis] += amount;
  if (!overlapsSolid(world, next[0], next[1], next[2])) {
    player.pos[axis] = next[axis];
    return false;
  }
  // Snap flush against the block face: try small steps back to the contact point.
  let lo = 0;
  let hi = amount;
  for (let i = 0; i < 6; i += 1) {
    const mid = (lo + hi) / 2;
    const probe = player.pos.slice();
    probe[axis] += mid;
    if (overlapsSolid(world, probe[0], probe[1], probe[2])) hi = mid;
    else lo = mid;
  }
  player.pos[axis] += lo;
  return true;
}

export function updatePlayer(player, world, dt, controls) {
  const forward = (controls.forward ? 1 : 0) - (controls.back ? 1 : 0);
  const strafe = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  const speed = controls.sprint ? SPRINT_SPEED : WALK_SPEED;

  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  // Forward on the ground plane is (-sin, 0, -cos); right is (cos, 0, -sin).
  let wishX = -sin * forward + cos * strafe;
  let wishZ = -cos * forward - sin * strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0) {
    wishX = (wishX / wishLen) * speed;
    wishZ = (wishZ / wishLen) * speed;
  }

  const control = player.onGround ? 1 : AIR_CONTROL;
  const accel = 42 * control;
  const blend = Math.min(1, accel * dt);
  player.vel[0] += (wishX - player.vel[0]) * blend;
  player.vel[2] += (wishZ - player.vel[2]) * blend;
  if (wishLen === 0 && player.onGround) {
    const friction = Math.max(0, 1 - 12 * dt);
    player.vel[0] *= friction;
    player.vel[2] *= friction;
  }

  if (controls.jump && player.onGround) {
    player.vel[1] = JUMP_SPEED;
    player.onGround = false;
  }
  player.vel[1] -= GRAVITY * dt;
  if (player.vel[1] < -46) player.vel[1] = -46;

  const hitX = moveAxis(player, world, 0, player.vel[0] * dt);
  if (hitX) player.vel[0] = 0;
  const hitZ = moveAxis(player, world, 2, player.vel[2] * dt);
  if (hitZ) player.vel[2] = 0;
  const hitY = moveAxis(player, world, 1, player.vel[1] * dt);
  if (hitY) {
    if (player.vel[1] < 0) player.onGround = true;
    player.vel[1] = 0;
  } else {
    player.onGround = false;
  }

  player.walkTime += Math.hypot(player.vel[0], player.vel[2]) * dt;
  if (player.pos[1] < -4) {
    // Back to the isle's own spawn point. world.height is one past the top cell, so respawning there
    // dropped the player from above the whole island; the spawn point lands on solid ground.
    const spawn = world.spawnPoint();
    player.pos[0] = spawn.x;
    player.pos[1] = spawn.y + 0.02;
    player.pos[2] = spawn.z;
    player.vel = [0, 0, 0];
    player.onGround = false;
  }
}

/** Walk the voxel grid from the eye along the look direction; return the first solid block and its face. */
export function raycast(world, player) {
  const cp = Math.cos(player.pitch);
  const dir = [-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp];
  const ox = player.pos[0];
  const oy = player.pos[1] + EYE_HEIGHT;
  const oz = player.pos[2];

  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);
  const stepX = dir[0] > 0 ? 1 : -1;
  const stepY = dir[1] > 0 ? 1 : -1;
  const stepZ = dir[2] > 0 ? 1 : -1;
  const deltaX = dir[0] === 0 ? Infinity : Math.abs(1 / dir[0]);
  const deltaY = dir[1] === 0 ? Infinity : Math.abs(1 / dir[1]);
  const deltaZ = dir[2] === 0 ? Infinity : Math.abs(1 / dir[2]);
  let maxX = dir[0] === 0 ? Infinity : (dir[0] > 0 ? x + 1 - ox : ox - x) * deltaX;
  let maxY = dir[1] === 0 ? Infinity : (dir[1] > 0 ? y + 1 - oy : oy - y) * deltaY;
  let maxZ = dir[2] === 0 ? Infinity : (dir[2] > 0 ? z + 1 - oz : oz - z) * deltaZ;
  let normal = [0, 0, 0];

  for (let i = 0; i < 240; i += 1) {
    const distance = Math.min(maxX, maxY, maxZ);
    if (distance > REACH) break;
    const id = world.get(x, y, z);
    if (id !== 0 && world.isSolid(x, y, z)) return { x, y, z, normal: normal.slice(), distance };
    if (maxX <= maxY && maxX <= maxZ) {
      x += stepX;
      maxX += deltaX;
      normal = [-stepX, 0, 0];
    } else if (maxY <= maxZ) {
      y += stepY;
      maxY += deltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      maxZ += deltaZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

/** Would a block placed at x,y,z be inside the player's body? */
export function blocksPlayer(player, x, y, z) {
  const r = PLAYER_RADIUS;
  const px = player.pos[0];
  const py = player.pos[1];
  const pz = player.pos[2];
  return x + 1 > px - r && x < px + r && z + 1 > pz - r && z < pz + r && y + 1 > py + 0.02 && y < py + PLAYER_HEIGHT;
}

export { AIR_CONTROL };
