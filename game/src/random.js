// A tiny seeded PRNG plus the value-noise helpers the world generator and the texture painter use.
// Everything is deterministic from one integer seed, so a seed always grows the same isle.

export function createRandom(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  function next() {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(p) {
      return next() < p;
    },
  };
}

/** Smoothly interpolate two values. */
function smooth(t) {
  return t * t * (3 - 2 * t);
}

/** A permutation table from a seed, for the hash-based value noise below. */
function makeTable(seed) {
  const rng = createRandom(seed);
  const table = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) base[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = rng.int(0, i);
    const tmp = base[i];
    base[i] = base[j];
    base[j] = tmp;
  }
  for (let i = 0; i < 512; i += 1) table[i] = base[i & 255];
  return table;
}

/** One octave of value noise on a 2D lattice, in [0, 1). */
function value2(table, x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const zf = smooth(z - zi);
  const a = table[(table[xi & 255] + (zi & 255)) & 511] / 256;
  const b = table[(table[(xi + 1) & 255] + (zi & 255)) & 511] / 256;
  const c = table[(table[xi & 255] + ((zi + 1) & 255)) & 511] / 256;
  const d = table[(table[(xi + 1) & 255] + ((zi + 1) & 255)) & 511] / 256;
  return a + (b - a) * xf + (c - a) * zf + (a - b - c + d) * xf * zf;
}

/** Fractal 2D noise in [0, 1). */
export function fbm2(table, x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fz = z;
  for (let i = 0; i < octaves; i += 1) {
    sum += value2(table, fx, fz) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.03;
    fz *= 2.01;
  }
  return sum / norm;
}

/** Fractal 3D noise in [0, 1), built from three sliced 2D lattices so caves feel solid, not sheeted. */
function value3(table, x, y, z) {
  const xy = value2(table, x + y * 0.71, z - y * 0.37);
  const yz = value2(table, x - y * 0.43, z + y * 0.91);
  return (xy + yz) * 0.5;
}

export function fbm3(table, x, y, z, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  let fz = z;
  for (let i = 0; i < octaves; i += 1) {
    sum += value3(table, fx, fy, fz) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2.02;
    fy *= 1.97;
    fz *= 2.05;
  }
  return sum / norm;
}

export { makeTable };

[executed on device: localhost (f7b66533-5ca1-446b-85d6-162bf7b58293)]