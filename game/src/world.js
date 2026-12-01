// The world: one floating rock of voxels, its caves, its six buried shards, two small islets above it,
// and the chunk mesher that turns the block grid into triangles with baked ambient occlusion.
// Nothing here knows about the camera or the tide; it only stores blocks and builds meshes.
import {
  AIR,
  BASALT,
  BEDROCK,
  CHUNK,
  CLOUDSTONE,
  CORAL,
  DEEPROCK,
  LOAM,
  MOSS,
  SHARD,
  WORLD_D,
  WORLD_H,
  WORLD_W,
  BLOCKS,
  SHARD_TOTAL,
} from './config.js';
import { createRandom, fbm2, fbm3, makeTable } from './random.js';

const CENTER_X = WORLD_W / 2;
const CENTER_Z = WORLD_D / 2;

/** The six face directions: normal, the two tangents of the face, and its four corners (CCW outside). */
const FACES = [
  {
    n: [1, 0, 0],
    u: [0, 0, -1],
    v: [0, 1, 0],
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    shade: 0.82,
    key: 'side',
  },
  {
    n: [-1, 0, 0],
    u: [0, 0, 1],
    v: [0, 1, 0],
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    shade: 0.74,
    key: 'side',
  },
  {
    n: [0, 1, 0],
    u: [1, 0, 0],
    v: [0, 0, -1],
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    shade: 1,
    key: 'top',
  },
  {
    n: [0, -1, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    shade: 0.48,
    key: 'bottom',
  },
  {
    n: [0, 0, 1],
    u: [1, 0, 0],
    v: [0, 1, 0],
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    shade: 0.68,
    key: 'side',
  },
  {
    n: [0, 0, -1],
    u: [-1, 0, 0],
    v: [0, 1, 0],
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    shade: 0.62,
    key: 'side',
  },
];

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function createWorld(seed) {
  const blocks = new Uint8Array(WORLD_W * WORLD_H * WORLD_D);
  const dirty = new Set();
  const meshes = new Map();
  const shards = [];
  const lights = [];

  function index(x, y, z) {
    return x + WORLD_W * (z + WORLD_D * y);
  }

  function inBounds(x, y, z) {
    return x >= 0 && x < WORLD_W && z >= 0 && z < WORLD_D && y >= 0 && y < WORLD_H;
  }

  function get(x, y, z) {
    if (y < 0) return BEDROCK;
    if (!inBounds(x, y, z)) return AIR;
    return blocks[index(x, y, z)];
  }

  function isSolid(x, y, z) {
    const id = get(x, y, z);
    return id !== AIR && BLOCKS[id] !== null && BLOCKS[id].solid;
  }

  function markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    dirty.add(cz * (WORLD_W / CHUNK) + cx);
    if (x % CHUNK === 0 && cx > 0) dirty.add(cz * (WORLD_W / CHUNK) + cx - 1);
    if (x % CHUNK === CHUNK - 1 && cx < WORLD_W / CHUNK - 1) dirty.add(cz * (WORLD_W / CHUNK) + cx + 1);
    if (z % CHUNK === 0 && cz > 0) dirty.add((cz - 1) * (WORLD_W / CHUNK) + cx);
    if (z % CHUNK === CHUNK - 1 && cz < WORLD_D / CHUNK - 1) dirty.add((cz + 1) * (WORLD_W / CHUNK) + cx);
  }

  function set(x, y, z, id) {
    if (!inBounds(x, y, z)) return false;
    const i = index(x, y, z);
    if (blocks[i] === id) return false;
    blocks[i] = id;
    if (id === SHARD || id === CORAL) {
      lights.push({ x, y, z, kind: id });
    } else {
      for (let k = lights.length - 1; k >= 0; k -= 1) {
        if (lights[k].x === x && lights[k].y === y && lights[k].z === z) lights.splice(k, 1);
      }
    }
    markDirty(x, z);
    return true;
  }

  function surfaceY(x, z) {
    for (let y = WORLD_H - 1; y >= 0; y -= 1) if (isSolid(x, y, z)) return y;
    return -1;
  }

  // ---------------------------------------------------------------- generation

  const table = makeTable(seed);
  const rng = createRandom(seed ^ 0x51ed270b);

  function islandRadius(x, z) {
    const dx = x - CENTER_X;
    const dz = z - CENTER_Z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const bays = (fbm2(table, x * 0.055 + 11, z * 0.055 - 7, 3) - 0.5) * 12;
    return 30 + bays - dist;
  }

  function islandTop(x, z) {
    const inner = Math.min(1, islandRadius(x, z) / 11);
    const rolling = (fbm2(table, x * 0.075, z * 0.075, 4) - 0.5) * 9;
    const rimDrop = (1 - Math.max(0, inner)) * 7;
    return Math.floor(32 + rolling + rimDrop * 0.35);
  }

  function islandBottom(x, z) {
    const rolling = (fbm2(table, x * 0.11 + 40, z * 0.11 - 22, 3) - 0.5) * 9;
    return Math.floor(9 + rolling);
  }

  function carveIsland() {
    for (let x = 0; x < WORLD_W; x += 1) {
      for (let z = 0; z < WORLD_D; z += 1) {
        const edge = islandRadius(x, z);
        if (edge < 0) continue;
        const top = islandTop(x, z);
        const bottom = Math.min(top - 3, islandBottom(x, z));
        for (let y = Math.max(1, bottom); y <= top; y += 1) {
          const depth = top - y;
          let id = BASALT;
          if (depth === 0) id = MOSS;
          else if (depth <= 2) id = LOAM;
          else if (depth > 13) id = DEEPROCK;
          if (y <= bottom + 1) id = BEDROCK;
          // Caves: broken pockets through the middle of the rock, never through the crust.
          if (y > Math.max(2, bottom + 2) && y < top - 3) {
            const cave = fbm3(table, x * 0.085, y * 0.16, z * 0.085, 3);
            const tunnel = fbm2(table, x * 0.05 + y * 0.2, z * 0.05 - y * 0.15, 2);
            if (cave > 0.605 || tunnel > 0.72) id = AIR;
          }
          blocks[index(x, y, z)] = id;
        }
      }
    }
  }

  /** A rough ball of air, used for the central hollow the shards live in. */
  function carveSphere(cx, cy, cz, radius) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(WORLD_W - 1, cx + radius); x += 1) {
      for (let y = Math.max(1, cy - radius); y <= Math.min(WORLD_H - 1, cy + radius); y += 1) {
        for (let z = Math.max(0, cz - radius); z <= Math.min(WORLD_D - 1, cz + radius); z += 1) {
          const dx = (x - cx) / radius;
          const dy = (y - cy) / (radius * 0.72);
          const dz = (z - cz) / radius;
          if (dx * dx + dy * dy + dz * dz < 1) {
            if (blocks[index(x, y, z)] !== BEDROCK) blocks[index(x, y, z)] = AIR;
          }
        }
      }
    }
  }

  /** Find an air pocket inside the rock for a shard, searching near a preferred point. */
  function findPocket(px, py, pz, minAir) {
    let best = null;
    let bestScore = -Infinity;
    for (let x = Math.max(2, px - 10); x <= Math.min(WORLD_W - 3, px + 10); x += 1) {
      for (let y = Math.max(4, py - 8); y <= Math.min(WORLD_H - 6, py + 8); y += 1) {
        for (let z = Math.max(2, pz - 10); z <= Math.min(WORLD_D - 3, pz + 10); z += 1) {
          if (blocks[index(x, y, z)] !== AIR) continue;
          if (isSolid(x, y - 1, z) !== true) continue;
          let airAround = 0;
          for (let ox = -1; ox <= 1; ox += 1) for (let oy = 0; oy <= 2; oy += 1) for (let oz = -1; oz <= 1; oz += 1) if (get(x + ox, y + oy, z + oz) === AIR) airAround += 1;
          if (airAround < minAir) continue;
          const d = Math.hypot(x - px, y - py, z - pz);
          const score = airAround * 2 - d;
          if (score > bestScore) {
            bestScore = score;
            best = [x, y, z];
          }
        }
      }
    }
    return best;
  }

  function placeShard(x, y, z) {
    blocks[index(x, y, z)] = SHARD;
    shards.push([x, y, z]);
  }

  function buildSkyIslet(cx, cy, cz, radius) {
    for (let x = cx - radius - 2; x <= cx + radius + 2; x += 1) {
      for (let z = cz - radius - 2; z <= cz + radius + 2; z += 1) {
        if (!inBounds(x, 0, z)) continue;
        const dx = (x - cx) / radius;
        const dz = (z - cz) / radius;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d > 1.12) continue;
        const bulge = (fbm2(table, x * 0.2 + 90, z * 0.2, 3) - 0.5) * 2;
        const top = cy + Math.round(bulge) - Math.round(d * d * 1.5);
        const depth = 3 + Math.round((1 - d) * 4) + Math.round(bulge);
        for (let y = top - depth; y <= top; y += 1) {
          if (!inBounds(x, y, z)) continue;
          const id = y === top ? CLOUDSTONE : y < top - depth + 2 ? BEDROCK : CLOUDSTONE;
          if (id === BEDROCK && d > 0.85) continue;
          blocks[index(x, y, z)] = id;
        }
      }
    }
  }

  function sprinkleCoral() {
    let placed = 0;
    const target = 120;
    for (let attempt = 0; attempt < 4000 && placed < target; attempt += 1) {
      const x = rng.int(4, WORLD_W - 5);
      const z = rng.int(4, WORLD_D - 5);
      const y = rng.int(6, 30);
      if (get(x, y, z) !== AIR) continue;
      let walls = 0;
      if (isSolid(x + 1, y, z)) walls += 1;
      if (isSolid(x - 1, y, z)) walls += 1;
      if (isSolid(x, y, z + 1)) walls += 1;
      if (isSolid(x, y, z - 1)) walls += 1;
      if (isSolid(x, y + 1, z)) walls += 1;
      if (walls < 2) continue;
      blocks[index(x, y, z)] = CORAL;
      placed += 1;
    }
  }

  function sprinkleSurfaceGrowth() {
    for (let x = 3; x < WORLD_W - 3; x += 1) {
      for (let z = 3; z < WORLD_D - 3; z += 1) {
        if (islandRadius(x, z) < 3) continue;
        const top = surfaceY(x, z);
        if (top < 0 || get(x, top, z) !== MOSS) continue;
        const patch = fbm2(table, x * 0.18 + 200, z * 0.18, 2);
        if (patch > 0.68 && !isSolid(x, top + 1, z)) {
          blocks[index(x, top + 1, z)] = CORAL;
          if (patch > 0.78) blocks[index(x, top + 2, z)] = CORAL;
        }
      }
    }
  }

  function generate() {
    blocks.fill(AIR);
    shards.length = 0;
    carveIsland();
    carveSphere(CENTER_X, 20, CENTER_Z, 8);
    carveSphere(CENTER_X - 12, 24, CENTER_Z + 6, 4);
    carveSphere(CENTER_X + 10, 26, CENTER_Z - 9, 4);

    // Four shards buried in the rock, each under a spire of glowcoral so the surface shows where to dig.
    const buried = [
      [CENTER_X - 3, 19, CENTER_Z + 2],
      [CENTER_X + 13, 25, CENTER_Z + 8],
      [CENTER_X - 14, 27, CENTER_Z - 11],
      [CENTER_X + 5, 30, CENTER_Z - 15],
    ];
    for (const [px, py, pz] of buried) {
      const pocket = findPocket(px, py, pz, 12);
      if (!pocket) continue;
      placeShard(pocket[0], pocket[1], pocket[2]);
      const top = surfaceY(pocket[0], pocket[2]);
      if (top > 0) {
        const height = rng.int(1, 2);
        for (let i = 1; i <= height; i += 1) if (get(pocket[0], top + i, pocket[2]) === AIR) blocks[index(pocket[0], top + i, pocket[2])] = CORAL;
      }
    }

    // Two islets out past the rim, each holding one shard.
    buildSkyIslet(CENTER_X - 40, 39, CENTER_Z - 6, 6);
    buildSkyIslet(CENTER_X + 39, 42, CENTER_Z + 15, 5);
    const isletShards = [
      [CENTER_X - 40, 40, CENTER_Z - 6],
      [CENTER_X + 39, 43, CENTER_Z + 15],
    ];
    for (const [x, y, z] of isletShards) {
      for (let yy = y + 3; yy >= y - 4; yy -= 1) {
        if (isSolid(x, yy, z)) {
          placeShard(x, yy + 1, z);
          break;
        }
      }
    }

    // Fill up to the wanted total if a couple of pockets missed.
    let tries = 0;
    while (shards.length < SHARD_TOTAL && tries < 200) {
      tries += 1;
      const pocket = findPocket(rng.int(20, 76), rng.int(14, 34), rng.int(20, 76), 10);
      if (!pocket) continue;
      if (shards.some((s) => s[0] === pocket[0] && s[1] === pocket[1] && s[2] === pocket[2])) continue;
      placeShard(pocket[0], pocket[1], pocket[2]);
    }

    sprinkleCoral();
    sprinkleSurfaceGrowth();
    for (let i = 0; i < dirtySeedCount(); i += 1) dirty.add(i);
    lights.length = 0;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let z = 0; z < WORLD_D; z += 1) {
        for (let x = 0; x < WORLD_W; x += 1) {
          const id = blocks[index(x, y, z)];
          if (id === SHARD || id === CORAL) lights.push({ x, y, z, kind: id });
        }
      }
    }
  }

  function dirtySeedCount() {
    return (WORLD_W / CHUNK) * (WORLD_D / CHUNK);
  }

  // ---------------------------------------------------------------- meshing

  function buildMesh(cx, cz) {
    const positions = [];
    const uvs = [];
    const shades = [];
    const glows = [];
    const indices = [];
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;
    let vertex = 0;

    for (let y = 0; y < WORLD_H; y += 1) {
      for (let z = z0; z < z0 + CHUNK; z += 1) {
        for (let x = x0; x < x0 + CHUNK; x += 1) {
          const id = get(x, y, z);
          if (id === AIR) continue;
          const def = BLOCKS[id];
          if (!def) continue;
          const glow = def.glow;
          for (let f = 0; f < FACES.length; f += 1) {
            const face = FACES[f];
            const nx = x + face.n[0];
            const ny = y + face.n[1];
            const nz = z + face.n[2];
            if (isSolid(nx, ny, nz)) continue;
            const tile = def.tiles[face.key];
            const tu = (tile % 4) / 4;
            const tv = Math.floor(tile / 4) / 4;
            const inset = 0.25 / 64;
            const ao = {};
            for (let c = 0; c < 4; c += 1) {
              const p = face.corners[c];
              const du = dot([p[0] - 0.5, p[1] - 0.5, p[2] - 0.5], face.u) > 0 ? face.u : [-face.u[0], -face.u[1], -face.u[2]];
              const dv = dot([p[0] - 0.5, p[1] - 0.5, p[2] - 0.5], face.v) > 0 ? face.v : [-face.v[0], -face.v[1], -face.v[2]];
              const s1 = isSolid(nx + du[0], ny + du[1], nz + du[2]) ? 1 : 0;
              const s2 = isSolid(nx + dv[0], ny + dv[1], nz + dv[2]) ? 1 : 0;
              const corner = isSolid(nx + du[0] + dv[0], ny + du[1] + dv[1], nz + du[2] + dv[2]) ? 1 : 0;
              const level = s1 && s2 ? 0 : 3 - s1 - s2 - corner;
              ao[c] = 0.46 + (level / 3) * 0.54;

              const u = 0.5 + dot([p[0] - 0.5, p[1] - 0.5, p[2] - 0.5], face.u);
              const v = 0.5 + dot([p[0] - 0.5, p[1] - 0.5, p[2] - 0.5], face.v);
              positions.push(x + p[0], y + p[1], z + p[2]);
              uvs.push(tu + inset + u * (0.25 - inset * 2), tv + inset + (1 - v) * (0.25 - inset * 2));
              shades.push(face.shade * ao[c]);
              glows.push(glow);
            }
            indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
            vertex += 4;
          }
        }
      }
    }

    return {
      positions: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      shades: new Float32Array(shades),
      glows: new Float32Array(glows),
      indices: new Uint32Array(indices),
      count: indices.length,
    };
  }

  function meshFor(cx, cz) {
    const key = cz * (WORLD_W / CHUNK) + cx;
    let mesh = meshes.get(key);
    if (!mesh) {
      mesh = buildMesh(cx, cz);
      meshes.set(key, mesh);
    }
    return mesh;
  }

  function consumeDirty() {
    const list = [];
    for (const key of dirty) {
      const cz = Math.floor(key / (WORLD_W / CHUNK));
      const cx = key % (WORLD_W / CHUNK);
      meshes.delete(key);
      list.push({ cx, cz, mesh: meshFor(cx, cz) });
    }
    dirty.clear();
    return list;
  }

  function spawnPoint() {
    for (let r = 0; r < 12; r += 1) {
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
        const x = CENTER_X + dx;
        const z = CENTER_Z + dz;
        const top = surfaceY(x, z);
        if (top > 0 && get(x, top, z) === MOSS && !isSolid(x, top + 1, z) && !isSolid(x, top + 2, z)) {
          return { x: x + 0.5, y: top + 1, z: z + 0.5 };
        }
      }
    }
    return { x: CENTER_X + 0.5, y: surfaceY(CENTER_X, CENTER_Z) + 1, z: CENTER_Z + 0.5 };
  }

  let snapshot = null;
  let shardSnapshot = [];

  function reset() {
    if (!snapshot) return;
    blocks.set(snapshot);
    shards.length = 0;
    for (const s of shardSnapshot) shards.push(s.slice());
    dirty.clear();
    meshes.clear();
    for (let i = 0; i < dirtySeedCount(); i += 1) dirty.add(i);
    lights.length = 0;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let z = 0; z < WORLD_D; z += 1) {
        for (let x = 0; x < WORLD_W; x += 1) {
          const id = blocks[index(x, y, z)];
          if (id === SHARD || id === CORAL) lights.push({ x, y, z, kind: id });
        }
      }
    }
  }

  generate();
  snapshot = blocks.slice();
  shardSnapshot = shards.map((s) => s.slice());

  return {
    width: WORLD_W,
    height: WORLD_H,
    depth: WORLD_D,
    get,
    set,
    isSolid,
    surfaceY,
    meshFor,
    consumeDirty,
    spawnPoint,
    shards,
    lights,
    reset,
    shardTotal: SHARD_TOTAL,
  };
}

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]