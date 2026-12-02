// Procedural surface detail: normal maps (from height fields) and roughness maps, so floors, walls,
// wood, felt, snow and slate catch light like real materials instead of flat colour.
import * as THREE from 'three';

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// tileable value noise on an n×n lattice, sampled at (x, y) in [0, 1)
function makeNoise(n, seed) {
  const r = mulberry(seed), v = new Float32Array(n * n);
  for (let i = 0; i < v.length; i++) v[i] = r();
  return (x, y) => {
    const fx = x * n, fy = y * n, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = (i, j) => v[((j % n + n) % n) * n + ((i % n + n) % n)];
    const top = a(x0, y0) + (a(x0 + 1, y0) - a(x0, y0)) * sx, bot = a(x0, y0 + 1) + (a(x0 + 1, y0 + 1) - a(x0, y0 + 1)) * sx;
    return top + (bot - top) * sy;
  };
}
function fbm(seed, base = 4, oct = 4) {
  const ns = Array.from({ length: oct }, (_, k) => makeNoise(base << k, seed + k * 101));
  return (x, y) => { let s = 0, a = 0.5, t = 0; for (const f of ns) { s += f(x, y) * a; t += a; a *= 0.5; } return s / t; };
}

// height (Float32Array w×h, wraps) → tangent-space normal map
function toNormal(H, w, h, strength) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c);
}
function toGray(R, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let i = 0; i < w * h; i++) { const v = Math.max(0, Math.min(255, R[i] * 255)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return tex(c);
}
function tex(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t; }
// rasterise canvas drawing into a height array (red channel)
function drawHeight(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); fn(g, w, h);
  const d = g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = d[i * 4] / 255;
  return H;
}
function field(w, h, f) { const H = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = f(x / w, y / h, x, y); return H; }

// just the felt fibre normal map (cached), for things built outside setupLook
let _felt = null;
export function feltNormal() {
  if (_felt) return _felt;
  const w = 256, a = makeNoise(128, 31), b = makeNoise(64, 37);
  _felt = toNormal(field(w, w, (u, v) => a(u, v) * 0.6 + b(u, v) * 0.4), w, w, 1.4);
  return _felt;
}

export function buildSurfaces() {
  const S = {};
  // terrazzo floor (same 2 m tile as the colour map): polished, with chips and sunken joints
  {
    const w = 512, n = fbm(7, 8, 4), r = mulberry(3);
    const chips = drawHeight(w, w, (g) => { for (let i = 0; i < 2600; i++) { g.fillStyle = `rgb(${150 + r() * 80},0,0)`; g.beginPath(); g.arc(r() * w, r() * w, 0.5 + r() * 1.6, 0, 7); g.fill(); } });
    const H = field(w, w, (u, v, x, y) => {
      const jx = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => Math.abs(u - k))), jy = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => Math.abs(v - k)));
      const joint = Math.max(0, 1 - Math.min(jx, jy) * w / 2.2);
      return n(u, v) * 0.15 + (chips[y * w + x] - 0.5) * 0.25 - joint * 0.9;
    });
    const Rg = field(w, w, (u, v, x, y) => 0.34 + n(u * 2, v * 2) * 0.18 + (H[y * w + x] < -0.3 ? 0.35 : 0));
    S.floor = { normal: toNormal(H, w, w, 2.2), rough: toGray(Rg, w, w) };
  }
  // lime plaster wall with the wainscot panels raised (layout matches the 2 m × 4 m colour map)
  {
    const w = 256, h = 512, n = fbm(11, 4, 5), px = h / 4, Y = (m) => h - m * px;
    const panels = drawHeight(w, h, (g) => {
      g.fillStyle = '#9a9a9a'; g.fillRect(0, Y(1.1), w, Y(0) - Y(1.1));          // panel band slightly proud
      g.fillStyle = '#c8c8c8'; g.fillRect(0, Y(1.12), w, 5);                     // dado rail lip
      for (let x = 0; x < w; x += px * 0.5) {
        g.fillStyle = '#b4b4b4'; g.beginPath(); g.roundRect(x + 8, Y(0.95), px * 0.5 - 16, Y(0.22) - Y(0.95), 11); g.fill();
        g.fillStyle = '#a4a4a4'; g.beginPath(); g.roundRect(x + 12, Y(0.93), px * 0.5 - 24, Y(0.24) - Y(0.93), 9); g.fill();
      }
    });
    const H = field(w, h, (u, v, x, y) => panels[y * w + x] + (y < Y(1.15) ? (n(u, v * 2) - 0.5) * 0.09 : (n(u * 3, v * 6) - 0.5) * 0.02));
    S.wall = { normal: toNormal(H, w, h, 3.0), rough: toGray(field(w, h, (u, v, x, y) => (y < Y(1.12) ? 0.88 : 0.55) + (n(u * 2, v * 4) - 0.5) * 0.1), w, h) };
  }
  // generic plaster (ceiling, fireplace, room 2 walls)
  {
    const w = 256, n = fbm(17, 4, 5);
    S.plaster = { normal: toNormal(field(w, w, (u, v) => n(u, v) * 0.5), w, w, 2.0) };
  }
  // wood grain running along u
  {
    const w = 512, n = fbm(23, 4, 4), m = makeNoise(64, 5);
    const H = field(w, w, (u, v) => { const k = v * 60 + n(u, v) * 6; return Math.pow(Math.abs(Math.sin(k * Math.PI)), 6) * 0.35 + m(u * 0.5, v * 8) * 0.3; });
    S.wood = { normal: toNormal(H, w, w, 1.6), rough: toGray(field(w, w, (u, v, x, y) => 0.42 + H[y * w + x] * 0.35), w, w) };
  }
  // felt: dense fibre fuzz
  {
    const w = 256, a = makeNoise(128, 31), b = makeNoise(64, 37);
    S.felt = { normal: toNormal(field(w, w, (u, v) => a(u, v) * 0.6 + b(u, v) * 0.4), w, w, 1.4) };
  }
  // snow: soft drifts, with glinting crystals in the roughness
  {
    const w = 512, n = fbm(41, 4, 5), r = mulberry(9), R = new Float32Array(w * w).fill(0.85);
    for (let i = 0; i < 2600; i++) R[Math.floor(r() * w * w)] = 0.08;
    S.snow = { normal: toNormal(field(w, w, (u, v) => n(u, v)), w, w, 3.5), rough: toGray(R, w, w) };
  }
  // slate tiles (4 × 4 per texture repeat), cleft surface, satin sheen that varies tile to tile
  {
    const w = 512, n = fbm(53, 8, 4), r = mulberry(13), tileR = Array.from({ length: 16 }, () => 0.22 + r() * 0.3);
    const H = field(w, w, (u, v) => {
      const gu = Math.abs((u * 4) % 1 - 0.5), gv = Math.abs((v * 4) % 1 - 0.5);
      const groove = Math.max(0, (Math.max(gu, gv) - 0.485) / 0.015);
      return n(u, v) * 0.35 - groove * 0.8;
    });
    const Rg = field(w, w, (u, v, x, y) => tileR[Math.floor(v * 4) * 4 + Math.floor(u * 4)] + (n(u * 3, v * 3) - 0.5) * 0.15 + (H[y * w + x] < -0.3 ? 0.4 : 0));
    S.slate = { normal: toNormal(H, w, w, 3.0), rough: toGray(Rg, w, w) };
  }
  return S;
}

// adaptive extra: put a surface's maps onto a material (keeps its colour map)
export function applySurface(mat, s, { normalScale = 1, repeat = null, roughness = null } = {}) {
  if (!mat || !s) return mat;
  const r = (t) => { if (!t || !repeat) return t; const c = t.clone(); c.repeat.set(repeat, repeat); c.needsUpdate = true; return c; };
  if (s.normal) { mat.normalMap = r(s.normal); mat.normalScale = new THREE.Vector2(normalScale, normalScale); }
  if (s.rough) { mat.roughnessMap = r(s.rough); mat.roughness = roughness ?? 1; }
  else if (roughness != null) mat.roughness = roughness;
  mat.needsUpdate = true;
  return mat;
}
