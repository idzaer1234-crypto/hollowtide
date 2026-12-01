// Every number and colour the game plays by: world size, block kinds, palette, tide and player.
// The island floats over a glowing sea. Mining a block lightens the isle and lifts it; placing one
// weighs it down. The tide climbs the whole time, so digging is both the goal and the way to stay up.

export const WORLD_W = 96;
export const WORLD_H = 56;
export const WORLD_D = 96;
export const CHUNK = 16;

export const SEA_BASE = 4;
export const TIDE_RATE = 0.115;

export const GRAVITY = 27;
export const JUMP_SPEED = 8.4;
export const WALK_SPEED = 4.9;
export const SPRINT_SPEED = 7.4;
export const AIR_CONTROL = 0.45;
export const PLAYER_RADIUS = 0.3;
export const PLAYER_HEIGHT = 1.75;
export const EYE_HEIGHT = 1.62;
export const REACH = 6.2;
export const DIG_INTERVAL = 0.16;
export const PLACE_INTERVAL = 0.2;
export const STEP = 1 / 60;
export const LIFT_PER_BLOCK = 0.1;
export const SHARD_LIFT = 2.4;

// Block ids. Air is 0 so the block array doubles as its own emptiness test.
export const AIR = 0;
export const LOAM = 1;
export const BASALT = 2;
export const DEEPROCK = 3;
export const SHARD = 4;
export const CORAL = 5;
export const CLOUDSTONE = 6;
export const MOSS = 7;
export const BEDROCK = 8;

// Atlas tile numbers, laid out in a 4 x 4 grid of 16 px tiles.
export const TILE_LOAM_TOP = 0;
export const TILE_LOAM_SIDE = 1;
export const TILE_MOSS = 2;
export const TILE_BASALT_SIDE = 3;
export const TILE_BASALT_TOP = 4;
export const TILE_DEEPROCK = 5;
export const TILE_SHARD = 6;
export const TILE_CORAL = 7;
export const TILE_CLOUDSTONE = 8;
export const TILE_CLOUDSTONE_TOP = 9;
export const TILE_BEDROCK = 10;

// The block table the mesher, the miner and the hotbar all read. `tiles` picks a tile per face
// (+x, -x, +z, -z show `side`; +y `top`; -y `bottom`). `glow` is the emissive colour.
export const BLOCKS = [
  null,
  {
    name: 'Loam',
    tiles: { top: TILE_LOAM_TOP, side: TILE_LOAM_SIDE, bottom: TILE_LOAM_SIDE },
    solid: true,
    glow: 0,
    slot: 0,
  },
  {
    name: 'Basalt',
    tiles: { top: TILE_BASALT_TOP, side: TILE_BASALT_SIDE, bottom: TILE_BASALT_SIDE },
    solid: true,
    glow: 0,
    slot: 1,
  },
  {
    name: 'Deeprock',
    tiles: { top: TILE_DEEPROCK, side: TILE_DEEPROCK, bottom: TILE_DEEPROCK },
    solid: true,
    glow: 0,
    slot: -1,
  },
  {
    name: 'Shard',
    tiles: { top: TILE_SHARD, side: TILE_SHARD, bottom: TILE_SHARD },
    solid: true,
    glow: 1,
    slot: -1,
  },
  {
    name: 'Glowcoral',
    tiles: { top: TILE_CORAL, side: TILE_CORAL, bottom: TILE_CORAL },
    solid: true,
    glow: 2,
    slot: 2,
  },
  {
    name: 'Cloudstone',
    tiles: { top: TILE_CLOUDSTONE_TOP, side: TILE_CLOUDSTONE, bottom: TILE_CLOUDSTONE },
    solid: true,
    glow: 0,
    slot: -1,
  },
  {
    name: 'Moss',
    tiles: { top: TILE_MOSS, side: TILE_MOSS, bottom: TILE_MOSS },
    solid: true,
    glow: 0,
    slot: 0,
  },
  {
    name: 'Anchor',
    tiles: { top: TILE_BEDROCK, side: TILE_BEDROCK, bottom: TILE_BEDROCK },
    solid: true,
    glow: 0,
    slot: -1,
  },
];

export const HOTBAR = [
  { block: LOAM, key: '1', label: 'Loam' },
  { block: BASALT, key: '2', label: 'Basalt' },
  { block: CORAL, key: '3', label: 'Coral' },
];

export const SHARD_TOTAL = 6;

export const COLORS = {
  skyTop: [0.043, 0.047, 0.129],
  skyMid: [0.118, 0.106, 0.29],
  skyHorizon: [0.83, 0.42, 0.36],
  deep: [0.016, 0.03, 0.07],
  sea: [0.15, 0.86, 0.78],
  seaDeep: [0.03, 0.13, 0.26],
  shard: [1.0, 0.62, 0.2],
  coral: [0.36, 0.95, 1.0],
  fog: [0.14, 0.13, 0.3],
  danger: [1.0, 0.35, 0.3],
};

export const BEST_KEY = 'hollowtide.best';

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]