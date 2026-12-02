// The renderer: a small WebGL voxel engine with its own procedural texture atlas, a gradient sky with
// stars, a luminous tide plane, additive glows on shards and coral, rising embers, and the block outline.
// It draws the island shifted up by `lift` so mining visibly floats the rock away from the water.
import { BLOCKS, COLORS, SHARD, CORAL, WORLD_H } from './config.js';
import { createRandom } from './random.js';
import { identity, perspective, multiply, viewFromEuler } from './mat4.js';

const ATLAS_TILES = 4;
const TILE = 16;
const NEAR = 0.08;
const FAR = 420;
const FOV = (72 * Math.PI) / 180;

const TERRAIN_VERT = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute float aShade;
attribute float aGlow;
uniform mat4 uVP;
uniform float uLift;
uniform mediump vec3 uCam;
varying mediump vec2 vUV;
varying mediump float vShade;
varying mediump float vGlow;
varying mediump vec3 vWorld;
varying mediump float vDist;
void main() {
  vec3 world = aPos + vec3(0.0, uLift, 0.0);
  vUV = aUV;
  vShade = aShade;
  vGlow = aGlow;
  vWorld = world;
  vDist = distance(world, uCam);
  gl_Position = uVP * vec4(world, 1.0);
}`;

const TERRAIN_FRAG = `
precision mediump float;
uniform sampler2D uAtlas;
uniform vec3 uFog;
uniform vec3 uShardGlow;
uniform vec3 uCoralGlow;
uniform mediump vec3 uCam;
uniform mediump float uTime;
varying mediump vec2 vUV;
varying mediump float vShade;
varying mediump float vGlow;
varying mediump vec3 vWorld;
varying mediump float vDist;
void main() {
  vec3 tex = texture2D(uAtlas, vUV).rgb;
  float height = clamp((vWorld.y + 4.0) / 36.0, 0.12, 1.0);
  vec3 col = tex * vShade * (0.3 + 0.78 * height);
  float pulse = 0.72 + 0.28 * sin(uTime * 2.1 + vWorld.x * 0.8 + vWorld.z * 0.6 + vWorld.y * 0.4);
  // Mix the emissive colour in instead of adding it: an additive term clipped to white turned a
  // glowcoral block seen up close into a flat cyan rectangle, its texture gone.
  if (vGlow > 1.5) {
    col = mix(col, uCoralGlow * (0.72 + 0.2 * pulse), 0.5);
  } else if (vGlow > 0.5) {
    col = mix(col, uShardGlow * (0.8 + 0.25 * pulse), 0.45);
  }
  float under = smoothstep(uCam.y + 2.0, uCam.y - 10.0, vWorld.y);
  col *= 1.0 - under * 0.18;
  float fog = smoothstep(50.0, 170.0, vDist);
  col = mix(col, uFog, fog * 0.88);
  gl_FragColor = vec4(col, 1.0);
}`;

const SKY_VERT = `
attribute vec2 aPos;
varying mediump vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

const SKY_FRAG = `
precision mediump float;
varying mediump vec2 vNdc;
uniform vec3 uForward;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uDeep;
uniform float uTime;
float hash(vec3 p) {
  return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
void main() {
  vec3 dir = normalize(uForward + uRight * vNdc.x * uTan * uAspect + uUp * vNdc.y * uTan);
  float h = dir.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.03, 0.34, h));
  col = mix(col, uTop, smoothstep(0.22, 0.95, h));
  if (h < 0.0) col = mix(uHorizon, uDeep, smoothstep(0.0, -0.35, h));
  col += vec3(1.0, 0.42, 0.22) * exp(-abs(h - 0.02) * 9.0) * 0.32;
  vec3 cells = dir * 380.0;
  float star = step(0.9968, hash(cells));
  float twinkle = 0.65 + 0.35 * sin(uTime * 1.7 + hash(cells + 4.0) * 20.0);
  col += star * twinkle * smoothstep(0.02, 0.4, h) * vec3(0.9, 0.95, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

const WATER_VERT = `
attribute vec3 aPos;
uniform mat4 uVP;
uniform mediump float uTime;
uniform float uSeaY;
varying mediump vec3 vWorld;
void main() {
  vec3 p = aPos;
  p.y = uSeaY + sin(p.x * 0.28 + uTime * 1.1) * 0.22 + cos(p.z * 0.33 - uTime * 0.9) * 0.22;
  vWorld = p;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const WATER_FRAG = `
precision mediump float;
varying mediump vec3 vWorld;
uniform vec3 uSea;
uniform vec3 uSeaDeep;
uniform vec3 uFog;
uniform vec3 uCam;
uniform mediump float uTime;
void main() {
  float ripple = sin(vWorld.x * 0.32 + vWorld.z * 0.21 + uTime * 1.4);
  float ripple2 = sin(vWorld.x * -0.17 + vWorld.z * 0.41 - uTime * 0.8);
  float mixv = 0.5 + 0.3 * ripple + 0.2 * ripple2;
  vec3 col = mix(uSeaDeep, uSea, mixv);
  float crest = smoothstep(0.72, 1.0, ripple * 0.5 + ripple2 * 0.5 + 0.5);
  col += uSea * crest * 0.55;
  float lane = smoothstep(0.0, 0.6, abs(sin(vWorld.x * 0.06 + vWorld.z * 0.09 + uTime * 0.25)));
  col *= 0.82 + lane * 0.3;
  float far = smoothstep(40.0, 190.0, distance(vWorld.xz, uCam.xz));
  col = mix(col, uFog, far * 0.55);
  gl_FragColor = vec4(col, 0.9);
}`;

const SPRITE_VERT = `
attribute vec3 aPos;
attribute vec2 aCorner;
uniform mat4 uVP;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uSize;
uniform float uLift;
varying mediump vec2 vUV;
void main() {
  vec3 p = aPos + vec3(0.0, uLift, 0.0) + (uCamRight * aCorner.x + uCamUp * aCorner.y) * uSize;
  vUV = aCorner;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const SPRITE_FRAG = `
precision mediump float;
varying mediump vec2 vUV;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  float d = length(vUV);
  float a = smoothstep(1.0, 0.05, d);
  a *= a;
  gl_FragColor = vec4(uColor * a * uAlpha, a * uAlpha);
}`;

const PARTICLE_VERT = `
attribute vec3 aPos;
attribute float aSeed;
uniform mat4 uVP;
uniform vec3 uCam;
uniform float uTime;
uniform float uLift;
varying mediump float vFade;
void main() {
  vec3 p = aPos + vec3(0.0, uLift, 0.0);
  p.x += sin(uTime * 0.35 + aSeed * 12.0) * 1.4;
  p.z += cos(uTime * 0.31 + aSeed * 9.0) * 1.4;
  p.y += mod(uTime * 1.1 + aSeed * 30.0, 26.0);
  float d = distance(p, uCam);
  vFade = clamp(1.0 - d / 70.0, 0.0, 1.0);
  gl_PointSize = clamp(220.0 / max(d, 1.0), 1.0, 4.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;

const PARTICLE_FRAG = `
precision mediump float;
varying mediump float vFade;
uniform vec3 uColor;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float a = smoothstep(1.0, 0.1, length(c));
  gl_FragColor = vec4(uColor, a * vFade * 0.8);
}`;

const FLAT_VERT = `
attribute vec3 aPos;
uniform mat4 uVP;
uniform float uLift;
uniform vec3 uOffset;
void main() {
  gl_Position = uVP * vec4((aPos * 0.5 + uOffset) + vec3(0.0, uLift, 0.0), 1.0);
}`;

const FLAT_FRAG = `
precision mediump float;
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}\n${source}`);
  }
  return shader;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

/** Draw one atlas tile into the 2D canvas with pixel-level noise. */
function paintTile(ctx, tile, base, rng, paint) {
  const ox = (tile % ATLAS_TILES) * TILE;
  const oy = Math.floor(tile / ATLAS_TILES) * TILE;
  ctx.fillStyle = base;
  ctx.fillRect(ox, oy, TILE, TILE);
  for (let y = 0; y < TILE; y += 1) {
    for (let x = 0; x < TILE; x += 1) {
      const [r, g, b] = paint(x, y, rng);
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function makeAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = TILE * ATLAS_TILES;
  canvas.height = TILE * ATLAS_TILES;
  const ctx = canvas.getContext('2d');
  const rng = createRandom(20261130);
  const jitter = (v, amount) => v + (rng.next() - 0.5) * amount;

  paintTile(ctx, 0, 'rgb(92,116,64)', rng, (x, y) => {
    const speck = rng.chance(0.16) ? 24 : rng.chance(0.14) ? -22 : 0;
    const blade = rng.chance(0.05) ? 30 : 0;
    return [jitter(96 + speck + blade, 14), jitter(120 + speck + blade, 14), jitter(66 + speck * 0.5, 12)];
  });

  paintTile(ctx, 1, 'rgb(78,58,42)', rng, (x, y) => {
    if (y < 3) {
      const speck = rng.chance(0.2) ? 18 : 0;
      return [jitter(90 + speck, 12), jitter(116 + speck, 12), jitter(62, 10)];
    }
    const pebble = rng.chance(0.1) ? 16 : rng.chance(0.1) ? -18 : 0;
    return [jitter(76 + pebble, 16), jitter(56 + pebble, 14), jitter(40 + pebble, 12)];
  });

  paintTile(ctx, 2, 'rgb(64,96,74)', rng, (x, y) => {
    const tuft = rng.chance(0.17) ? 20 : rng.chance(0.13) ? -16 : 0;
    return [jitter(62 + tuft, 12), jitter(100 + tuft, 14), jitter(76 + tuft, 12)];
  });

  paintTile(ctx, 3, 'rgb(72,66,92)', rng, (x, y) => {
    const crack = (x * 3 + y * 5) % 11 === 0 ? -22 : 0;
    const fleck = rng.chance(0.12) ? 18 : 0;
    return [jitter(72 + crack + fleck, 12), jitter(66 + crack + fleck, 12), jitter(92 + crack + fleck, 14)];
  });

  paintTile(ctx, 4, 'rgb(86,80,108)', rng, (x, y) => {
    const fleck = rng.chance(0.2) ? 16 : rng.chance(0.1) ? -14 : 0;
    return [jitter(88 + fleck, 10), jitter(82 + fleck, 10), jitter(108 + fleck, 12)];
  });

  paintTile(ctx, 5, 'rgb(42,40,58)', rng, (x, y) => {
    const fleck = rng.chance(0.22) ? 20 : rng.chance(0.2) ? -12 : 0;
    return [jitter(44 + fleck, 10), jitter(42 + fleck, 10), jitter(60 + fleck, 12)];
  });

  paintTile(ctx, 6, 'rgb(255,178,76)', rng, (x, y) => {
    const facet = (x + y) % 5 === 0 || (x - y + 16) % 7 === 0 ? 34 : 0;
    const glint = x > 2 && x < 6 && y > 2 && y < 6 ? 30 : 0;
    return [jitter(246 + facet * 0.2 + glint * 0.3, 18), jitter(150 + facet + glint, 26), jitter(54 + facet * 0.5 + glint, 22)];
  });

  paintTile(ctx, 7, 'rgb(64,204,222)', rng, (x, y) => {
    const lattice = (x % 4 === 0 || y % 4 === 0) ? -46 : 0;
    const dot = (x % 4 === 2 && y % 4 === 2) ? 34 : 0;
    return [jitter(70 + lattice + dot, 18), jitter(214 + lattice + dot, 22), jitter(230 + lattice + dot, 20)];
  });

  paintTile(ctx, 8, 'rgb(140,136,174)', rng, (x, y) => {
    const fleck = rng.chance(0.18) ? 18 : rng.chance(0.16) ? -18 : 0;
    return [jitter(142 + fleck, 12), jitter(138 + fleck, 12), jitter(176 + fleck, 12)];
  });

  paintTile(ctx, 9, 'rgb(164,160,196)', rng, (x, y) => {
    const fleck = rng.chance(0.16) ? 16 : rng.chance(0.14) ? -14 : 0;
    return [jitter(166 + fleck, 10), jitter(162 + fleck, 10), jitter(198 + fleck, 10)];
  });

  paintTile(ctx, 10, 'rgb(30,26,44)', rng, (x, y) => {
    const fleck = rng.chance(0.26) ? 16 : rng.chance(0.2) ? -10 : 0;
    return [jitter(32 + fleck, 8), jitter(28 + fleck, 8), jitter(46 + fleck, 10)];
  });

  return canvas;
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL is not available');
  const uintIndex = gl.getExtension('OES_element_index_uint');
  // The draw type must match the index array: Uint16Array data needs UNSIGNED_SHORT, not UNSIGNED_INT.
  const indexType = uintIndex ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;

  const terrain = program(gl, TERRAIN_VERT, TERRAIN_FRAG);
  const sky = program(gl, SKY_VERT, SKY_FRAG);
  const water = program(gl, WATER_VERT, WATER_FRAG);
  const sprite = program(gl, SPRITE_VERT, SPRITE_FRAG);
  const particle = program(gl, PARTICLE_VERT, PARTICLE_FRAG);
  const flat = program(gl, FLAT_VERT, FLAT_FRAG);

  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlas());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const chunks = new Map();
  const proj = identity();
  const view = identity();
  const vp = identity();
  const eye = new Float32Array(3);

  function attr(p, name) {
    return gl.getAttribLocation(p, name);
  }

  function makeBuffer(data, target = gl.ARRAY_BUFFER) {
    const buf = gl.createBuffer();
    gl.bindBuffer(target, buf);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buf;
  }

  function uploadChunk(cx, cz, mesh) {
    if (!uintIndex) {
      let maxIndex = 0;
      for (let i = 0; i < mesh.indices.length; i += 1) if (mesh.indices[i] > maxIndex) maxIndex = mesh.indices[i];
      if (maxIndex > 65535) throw new Error(`chunk ${cx},${cz}: ${maxIndex + 1} vertices need OES_element_index_uint`);
      mesh = { ...mesh, indices: Uint16Array.from(mesh.indices) };
    }
    const key = `${cx},${cz}`;
    let entry = chunks.get(key);
    if (!entry) {
      entry = { buffers: { pos: null, uv: null, shade: null, glow: null, index: null } };
      chunks.set(key, entry);
    }
    entry.mesh = mesh;
    entry.indexType = indexType;
    if (entry.count === undefined || entry.buffers.pos === null) {
      entry.buffers.pos = makeBuffer(mesh.positions);
      entry.buffers.uv = makeBuffer(mesh.uvs);
      entry.buffers.shade = makeBuffer(mesh.shades);
      entry.buffers.glow = makeBuffer(mesh.glows);
      entry.buffers.index = makeBuffer(mesh.indices, gl.ELEMENT_ARRAY_BUFFER);
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.pos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.uv);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.shade);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.shades, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.glow);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.glows, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.buffers.index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    }
    entry.count = mesh.count;
  }

  // Sky and water and particles: one shared full-screen quad and one water grid.
  const skyBuffer = makeBuffer(new Float32Array([-1, -1, 3, -1, -1, 3]));

  const WATER_SIZE = 560;
  const WATER_SEG = 56;
  const waterVerts = [];
  const waterIdx = [];
  for (let z = 0; z <= WATER_SEG; z += 1) {
    for (let x = 0; x <= WATER_SEG; x += 1) {
      const px = (x / WATER_SEG - 0.5) * WATER_SIZE;
      const pz = (z / WATER_SEG - 0.5) * WATER_SIZE;
      waterVerts.push(px, 0, pz);
    }
  }
  for (let z = 0; z < WATER_SEG; z += 1) {
    for (let x = 0; x < WATER_SEG; x += 1) {
      const a = z * (WATER_SEG + 1) + x;
      const b = a + 1;
      const c = a + WATER_SEG + 1;
      const d = c + 1;
      waterIdx.push(a, c, b, b, c, d);
    }
  }
  const waterPosBuffer = makeBuffer(new Float32Array(waterVerts));
  // 3,136 water vertices fit a Uint16 index, so the fallback path needs no 32-bit buffer.
  const waterIndexArray = uintIndex ? new Uint32Array(waterIdx) : Uint16Array.from(waterIdx);
  const waterIndexBuffer = makeBuffer(waterIndexArray, gl.ELEMENT_ARRAY_BUFFER);

  // Embers drifting up around the island.
  const emberCount = 320;
  const emberRng = createRandom(991);
  const emberPos = new Float32Array(emberCount * 4);
  for (let i = 0; i < emberCount; i += 1) {
    const radius = 8 + emberRng.next() * 34;
    const angle = emberRng.next() * Math.PI * 2;
    emberPos[i * 4] = 48 + Math.cos(angle) * radius;
    emberPos[i * 4 + 1] = 2 + emberRng.next() * 30;
    emberPos[i * 4 + 2] = 48 + Math.sin(angle) * radius;
    emberPos[i * 4 + 3] = emberRng.next();
  }
  const emberBuffer = makeBuffer(emberPos);

  const spriteQuad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
  const spriteQuadExpanded = new Float32Array(64 * 6 * 2);
  for (let i = 0; i < 64; i += 1) spriteQuadExpanded.set(spriteQuad, i * 12);
  const spriteQuadExpandedBuffer = makeBuffer(spriteQuadExpanded);
  const spritePosArray = new Float32Array(64 * 6 * 3);
  const spritePosBuffer = makeBuffer(spritePosArray);

  const outlineVerts = new Float32Array([
    -1, -1, -1, 1, -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1, 1, 1, 1, -1, 1, -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1, -1, 1, -1, 1, 1, -1, 1, 1, 1, -1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, 1, -1, -1, 1, -1, 1, 1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1, -1, -1,
  ]);
  const outlineBuffer = makeBuffer(outlineVerts);

  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(320, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(240, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function buildSprites(lights, cameraPos, lift) {
    const count = Math.min(lights.length, 64);
    let n = 0;
    for (let i = 0; i < lights.length && n < count; i += 1) {
      const light = lights[i];
      const dx = light.x + 0.5 - cameraPos[0];
      const dy = light.y + 0.5 + lift - cameraPos[1];
      const dz = light.z + 0.5 - cameraPos[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 46) continue;
      const size = Math.min(2.4, 0.9 + 14 / Math.max(dist, 2));
      for (let v = 0; v < 6; v += 1) {
        spritePosArray[n * 18 + v * 3] = light.x + 0.5;
        spritePosArray[n * 18 + v * 3 + 1] = light.y + 0.5;
        spritePosArray[n * 18 + v * 3 + 2] = light.z + 0.5;
      }
      n += 1;
      void size;
    }
    return n;
  }

  function draw({ world, camera, lift, seaY, time, target, lights, mode }) {
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = canvas.width / canvas.height;
    perspective(proj, FOV, aspect, NEAR, FAR);
    const eyeY = camera.pos[1] + lift;
    eye[0] = camera.pos[0];
    eye[1] = eyeY;
    eye[2] = camera.pos[2];
    viewFromEuler(view, eye, camera.yaw, camera.pitch);
    multiply(vp, proj, view);
    const basis = { forward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0] };
    {
      const cy = Math.cos(camera.yaw);
      const sy = Math.sin(camera.yaw);
      const cp = Math.cos(camera.pitch);
      const sp = Math.sin(camera.pitch);
      basis.forward = [-sy * cp, sp, -cy * cp];
      basis.right = [cy, 0, -sy];
      basis.up = [
        basis.right[1] * basis.forward[2] - basis.right[2] * basis.forward[1],
        basis.right[2] * basis.forward[0] - basis.right[0] * basis.forward[2],
        basis.right[0] * basis.forward[1] - basis.right[1] * basis.forward[0],
      ];
    }

    gl.clearColor(COLORS.deep[0], COLORS.deep[1], COLORS.deep[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Sky
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(sky);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(attr(sky, 'aPos'));
    gl.vertexAttribPointer(attr(sky, 'aPos'), 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uForward'), basis.forward);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uRight'), basis.right);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uUp'), basis.up);
    gl.uniform1f(gl.getUniformLocation(sky, 'uTan'), Math.tan(FOV / 2));
    gl.uniform1f(gl.getUniformLocation(sky, 'uAspect'), aspect);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uTop'), COLORS.skyTop);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uMid'), COLORS.skyMid);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uHorizon'), COLORS.skyHorizon);
    gl.uniform3fv(gl.getUniformLocation(sky, 'uDeep'), COLORS.deep);
    gl.uniform1f(gl.getUniformLocation(sky, 'uTime'), time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    // Terrain
    gl.useProgram(terrain);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.uniform1i(gl.getUniformLocation(terrain, 'uAtlas'), 0);
    gl.uniformMatrix4fv(gl.getUniformLocation(terrain, 'uVP'), false, vp);
    gl.uniform1f(gl.getUniformLocation(terrain, 'uLift'), lift);
    gl.uniform3fv(gl.getUniformLocation(terrain, 'uCam'), eye);
    gl.uniform3fv(gl.getUniformLocation(terrain, 'uFog'), COLORS.fog);
    gl.uniform3fv(gl.getUniformLocation(terrain, 'uShardGlow'), COLORS.shard);
    gl.uniform3fv(gl.getUniformLocation(terrain, 'uCoralGlow'), COLORS.coral);
    gl.uniform1f(gl.getUniformLocation(terrain, 'uTime'), time % 1000);
    const aPos = attr(terrain, 'aPos');
    const aUV = attr(terrain, 'aUV');
    const aShade = attr(terrain, 'aShade');
    const aGlow = attr(terrain, 'aGlow');
    for (const entry of chunks.values()) {
      if (!entry.count) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.pos);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.uv);
      gl.enableVertexAttribArray(aUV);
      gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.shade);
      gl.enableVertexAttribArray(aShade);
      gl.vertexAttribPointer(aShade, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.buffers.glow);
      gl.enableVertexAttribArray(aGlow);
      gl.vertexAttribPointer(aGlow, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.buffers.index);
      gl.drawElements(gl.TRIANGLES, entry.count, entry.indexType, 0);
    }

    // Block outline under the crosshair
    if (target) {
      gl.useProgram(flat);
      gl.uniformMatrix4fv(gl.getUniformLocation(flat, 'uVP'), false, vp);
      gl.uniform1f(gl.getUniformLocation(flat, 'uLift'), lift);
      gl.uniform3fv(gl.getUniformLocation(flat, 'uColor'), [0.97, 0.99, 1.0]);
      gl.uniform3f(gl.getUniformLocation(flat, 'uOffset'), target.x + 0.5, target.y + 0.5, target.z + 0.5);
      gl.bindBuffer(gl.ARRAY_BUFFER, outlineBuffer);
      const flatPos = attr(flat, 'aPos');
      gl.enableVertexAttribArray(flatPos);
      gl.vertexAttribPointer(flatPos, 3, gl.FLOAT, false, 0, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.drawArrays(gl.LINES, 0, outlineVerts.length / 3);
    }

    // Water
    gl.useProgram(water);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniformMatrix4fv(gl.getUniformLocation(water, 'uVP'), false, vp);
    gl.uniform1f(gl.getUniformLocation(water, 'uTime'), time % 1000);
    gl.uniform1f(gl.getUniformLocation(water, 'uSeaY'), seaY);
    gl.uniform3fv(gl.getUniformLocation(water, 'uSea'), COLORS.sea);
    gl.uniform3fv(gl.getUniformLocation(water, 'uSeaDeep'), COLORS.seaDeep);
    gl.uniform3fv(gl.getUniformLocation(water, 'uFog'), COLORS.fog);
    gl.uniform3fv(gl.getUniformLocation(water, 'uCam'), eye);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterPosBuffer);
    const wPos = attr(water, 'aPos');
    gl.enableVertexAttribArray(wPos);
    gl.vertexAttribPointer(wPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, waterIndexBuffer);
    gl.drawElements(gl.TRIANGLES, waterIdx.length, indexType, 0);
    gl.depthMask(true);

    // Glow sprites for shards and coral
    if (lights && lights.length) {
      const n = buildSprites(lights, eye, lift);
      if (n > 0) {
        gl.useProgram(sprite);
        gl.disable(gl.DEPTH_TEST);
        gl.uniformMatrix4fv(gl.getUniformLocation(sprite, 'uVP'), false, vp);
        gl.uniform3fv(gl.getUniformLocation(sprite, 'uCamRight'), basis.right);
        gl.uniform3fv(gl.getUniformLocation(sprite, 'uCamUp'), basis.up);
        gl.uniform1f(gl.getUniformLocation(sprite, 'uLift'), lift);
        gl.uniform1f(gl.getUniformLocation(sprite, 'uSize'), 1.15);
        gl.bindBuffer(gl.ARRAY_BUFFER, spritePosBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, spritePosArray.subarray(0, n * 18), gl.DYNAMIC_DRAW);
        const sPos = attr(sprite, 'aPos');
        gl.enableVertexAttribArray(sPos);
        gl.vertexAttribPointer(sPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, spriteQuadExpandedBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, spriteQuadExpanded.subarray(0, n * 12), gl.DYNAMIC_DRAW);
        const sCorner = attr(sprite, 'aCorner');
        gl.enableVertexAttribArray(sCorner);
        gl.vertexAttribPointer(sCorner, 2, gl.FLOAT, false, 0, 0);
        gl.uniform3fv(gl.getUniformLocation(sprite, 'uColor'), COLORS.shard);
        gl.uniform1f(gl.getUniformLocation(sprite, 'uAlpha'), 0.55);
        gl.drawArrays(gl.TRIANGLES, 0, n * 6);
        gl.enable(gl.DEPTH_TEST);
      }
    }

    // Embers
    gl.useProgram(particle);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.disable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(gl.getUniformLocation(particle, 'uVP'), false, vp);
    gl.uniform3fv(gl.getUniformLocation(particle, 'uCam'), eye);
    gl.uniform1f(gl.getUniformLocation(particle, 'uTime'), time % 1000);
    gl.uniform1f(gl.getUniformLocation(particle, 'uLift'), lift * 0.6);
    gl.uniform3fv(gl.getUniformLocation(particle, 'uColor'), [1.0, 0.72, 0.45]);
    gl.bindBuffer(gl.ARRAY_BUFFER, emberBuffer);
    const pPos = attr(particle, 'aPos');
    gl.enableVertexAttribArray(pPos);
    gl.vertexAttribPointer(pPos, 3, gl.FLOAT, false, 16, 0);
    const pSeed = attr(particle, 'aSeed');
    gl.enableVertexAttribArray(pSeed);
    gl.vertexAttribPointer(pSeed, 1, gl.FLOAT, false, 16, 12);
    gl.drawArrays(gl.POINTS, 0, emberCount);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    gl.useProgram(null);
    void mode;
    void identity;
  }

  return {
    gl,
    uploadChunk,
    draw,
    getVP: () => Array.from(vp),
    getEye: () => Array.from(eye),
  };
}
