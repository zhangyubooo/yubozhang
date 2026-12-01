// Look & atmosphere: materials, lights, set dressing, particles.
// Everything is keyed to object NAMES from the Rhino file, so a more detailed Rhino model
// with the same names gets the same materials automatically.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { canvasTex } from './textures.js';
import { buildSurfaces, applySurface } from './surface.js';

// ---------- tiny helpers ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rnd = mulberry32(12);
const R = (a, b) => a + (b - a) * rnd();
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const GOOGLE = ['#FB877E', '#FFA2A3', '#63A177', '#202132'];
// soft Pixel palette (from the team's research deck): cream, mint, coral, olive/sage
// Colour kit: Pastel Red, Soft Green, Obsidian Navy, Pixel Snow White (+ each one's plaid stripe colour)
export const KIT = {
  red: '#FB877E', redStripe: '#FFA2A3', green: '#63A177', greenStripe: '#6CB18F',
  navy: '#110E1E', navyStripe: '#202132', snow: '#F4F9F7',
};
// working tones derived from the kit (tints/shades for depth on large surfaces)
const PAL = { cream: KIT.snow, mint: '#E8F1EC', coral: KIT.red, coralDeep: '#E46A62', sage: KIT.green, sageDeep: '#4C8A61', blush: '#FFC9C6', oak: '#E4DCCD', navy: KIT.navy };
const SOFT = [KIT.red, PAL.coralDeep, KIT.snow, KIT.redStripe, KIT.green, PAL.blush];
// the kit's plaid: stripe colour laid over the base at 55–60 %, a wide band and a narrow band each way
export function plaid(g, w, h, base, stripe, alpha = 0.55, tiles = 1) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  g.fillStyle = stripe; g.globalAlpha = alpha;
  const t = w / tiles, bands = [[0.0, 0.2], [0.52, 0.06], [0.66, 0.06]];
  for (let k = 0; k < tiles; k++) for (const [o, s] of bands) { g.fillRect(k * t + o * t, 0, s * t, h); }
  const th = h / tiles;
  for (let k = 0; k < tiles; k++) for (const [o, s] of bands) { g.fillRect(0, k * th + o * th, w, s * th); }
  g.globalAlpha = 1;
}
const PLAID = { red: [KIT.red, KIT.redStripe, 0.55], green: [KIT.green, KIT.greenStripe, 0.6], navy: [KIT.navy, KIT.navyStripe, 0.55], snow: [KIT.snow, '#E3ECE8', 0.6] };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function rep(tex) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex; }
function std(o) { return new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o }); }
function glow(color, k = 3) { const m = new THREE.MeshBasicMaterial({ color, toneMapped: false }); m.color.multiplyScalar(k); return m; }

// World-space box mapping: u/v come from world position along the face's dominant axis,
// so textures tile at real-world scale no matter how the Rhino surface was parameterised.
function boxUV(obj, sx = 1, sy = sx) {
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  obj.updateMatrixWorld(true);
  obj.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position, nn = g.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      n.fromBufferAttribute(nn, i).transformDirection(m.matrixWorld);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      let u, w;
      if (ay >= ax && ay >= az) { u = v.x; w = v.z; } else if (ax >= az) { u = v.z; w = v.y; } else { u = v.x; w = v.y; }
      uv[i * 2] = u / sx; uv[i * 2 + 1] = w / sy;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

// ---------- procedural textures ----------
function planks(g, w, h, { rows, base, vary, gap = '#1c120b', grain = 0.18 }) {
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -R(0, w * 0.5);
    while (x < w) {
      const len = R(w * 0.35, w * 0.8);
      const L = base[2] + R(-vary, vary);
      g.fillStyle = `hsl(${base[0] + R(-4, 4)}, ${base[1]}%, ${L}%)`;
      g.fillRect(x, r * rh, len, rh);
      g.strokeStyle = `rgba(0,0,0,${grain})`; g.lineWidth = 1;
      for (let k = 0; k < 7; k++) { const yy = r * rh + R(2, rh - 2); g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + R(-3, 3), x + len * 0.6, yy + R(-3, 3), x + len, yy + R(-2, 2)); g.stroke(); }
      g.fillStyle = gap; g.fillRect(x, r * rh, 2, rh);
      x += len;
    }
    g.fillStyle = gap; g.fillRect(0, r * rh, w, 2);
  }
}
function grain(g, w, h, { base, dark = 0.22, lines = 90 }) {
  g.fillStyle = `hsl(${base[0]}, ${base[1]}%, ${base[2]}%)`; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) { g.fillStyle = `hsla(${base[0] + R(-3, 3)}, ${base[1]}%, ${base[2] + R(-5, 5)}%, .5)`; g.fillRect(0, R(0, h), w, R(4, 30)); }
  for (let i = 0; i < lines; i++) {
    const y = R(0, h), a = R(0.05, dark);
    g.strokeStyle = `rgba(30,15,5,${a})`; g.lineWidth = R(0.6, 2);
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += w / 8) g.lineTo(x, y + Math.sin(x / w * 6.28 * R(0.5, 2) + i) * R(1, 5));
    g.stroke();
  }
}
// pastel Times Square: tall towers covered in soft glowing screens, snow, taxis
function timesSquare(g, w, h, { street = true, tower = true, seed = 1 } = {}) {
  const r = mulberry32(seed); const RR = (a, b) => a + (b - a) * r(); const pk = (arr) => arr[Math.floor(r() * arr.length)];
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#D9DBE6'); sky.addColorStop(0.7, '#F4F9F7'); sky.addColorStop(1, '#F4F9F7');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const ground = street ? h * 0.82 : h;
  const facade = ['#EEF3F0', '#E9EFEC', '#DCEBE2', '#F6D9D6', '#E3E4EC', '#EEF4F1'];
  const screen = [['#FB877E', '#FFC9C6'], ['#63A177', '#DCEBE2'], ['#FFA2A3', '#FFE3E1'], ['#110E1E', '#202132'], ['#E46A62', '#FB877E'], ['#63A177', '#6CB18F']];
  const drawScreen = (x, y, sw, sh) => {
    const [a, b] = pk(screen); const gr = g.createLinearGradient(x, y, x + sw, y + sh); gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, sw, sh, Math.min(sw, sh) * 0.08); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)';
    const kind = Math.floor(r() * 4);
    if (kind === 0) { for (let k = 0; k < 5; k++) { const cx = x + sw * (0.15 + k * 0.17), cy = y + sh * 0.5; g.beginPath(); for (let q = 0; q < 10; q++) { const an = (q / 10) * Math.PI * 2 - Math.PI / 2, rr = q % 2 ? sh * 0.08 : sh * 0.2; g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); } g.fill(); } }
    else if (kind === 1) { g.font = `bold ${Math.floor(sh * 0.32)}px "Google Sans", Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pk(['HAPPY HOLIDAYS', 'LET IT SNOW', 'JOY', 'MAKE A WISH', 'SEASON\'S GREETINGS']), x + sw / 2, y + sh / 2, sw * 0.9); }
    else if (kind === 2) { g.beginPath(); g.arc(x + sw * 0.5, y + sh * 0.55, Math.min(sw, sh) * 0.3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x + sw * 0.1, y + sh * 0.15, sw * 0.8, sh * 0.08); }
    else { for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(255,255,255,${0.25 + k * 0.15})`; g.beginPath(); g.roundRect(x + sw * 0.08 + k * sw * 0.22, y + sh * 0.25, sw * 0.18, sh * 0.5, 6); g.fill(); } }
  };
  // background towers
  let x = -RR(0, w * 0.05);
  while (x < w) {
    const bw = RR(w * 0.08, w * 0.16), bh = RR(h * 0.45, h * 0.85);
    g.fillStyle = pk(facade); g.fillRect(x, ground - bh, bw, bh);
    g.fillStyle = 'rgba(120,130,150,.18)';
    for (let yy = ground - bh + 10; yy < ground - 10; yy += 14) for (let xx = x + 6; xx < x + bw - 6; xx += 12) g.fillRect(xx, yy, 6, 8);
    if (r() < 0.8) drawScreen(x + bw * 0.08, ground - bh * RR(0.45, 0.85), bw * 0.84, bh * RR(0.15, 0.28));
    if (r() < 0.5) drawScreen(x + bw * 0.12, ground - bh * RR(0.2, 0.35), bw * 0.76, bh * 0.12);
    x += bw + RR(2, 10);
  }
  if (tower) { // the slim tower at the head of the square, stacked with screens, crystal ball on top
    const tw = w * 0.12, tx = w * 0.5 - tw / 2, top = h * 0.12;
    g.fillStyle = '#EEF1F3'; g.fillRect(tx, top, tw, ground - top);
    let yy = top + h * 0.06;
    while (yy < ground - h * 0.08) { const sh = RR(h * 0.06, h * 0.1); drawScreen(tx + 4, yy, tw - 8, sh); yy += sh + 6; }
    g.fillStyle = '#9A9CB0'; g.fillRect(w * 0.5 - 2, top - h * 0.06, 4, h * 0.06);
    const ball = g.createRadialGradient(w * 0.5 - 6, top - h * 0.08, 2, w * 0.5, top - h * 0.07, h * 0.035);
    ball.addColorStop(0, '#ffffff'); ball.addColorStop(1, '#DCDDE8'); g.fillStyle = ball; g.beginPath(); g.arc(w * 0.5, top - h * 0.07, h * 0.03, 0, 7); g.fill();
  }
  if (street) {
    g.fillStyle = '#DDE3E6'; g.fillRect(0, ground, w, h - ground);
    g.fillStyle = '#F4F9F7'; g.fillRect(0, ground, w, (h - ground) * 0.25);
    for (let k = 0; k < 7; k++) { const cx = RR(0, w), cy = ground + (h - ground) * RR(0.4, 0.75), tw2 = w * 0.06; g.fillStyle = '#FB877E'; g.beginPath(); g.roundRect(cx, cy, tw2, tw2 * 0.38, 6); g.fill(); g.fillStyle = '#3c3c3c'; g.beginPath(); g.arc(cx + tw2 * 0.22, cy + tw2 * 0.38, tw2 * 0.08, 0, 7); g.arc(cx + tw2 * 0.78, cy + tw2 * 0.38, tw2 * 0.08, 0, 7); g.fill(); }
  }
  for (let i = 0; i < (w * h) / 2500; i++) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(RR(0, w), RR(0, h), RR(1, 3), 0, 7); g.fill(); }
}
// wall mural: towers that run off the top edge (the ceiling continues them), screens, storefronts at the bottom
function tsqWall(g, w, h, seed) {
  const r = mulberry32(seed); const RR = (a, b) => a + (b - a) * r(); const pk = (arr) => arr[Math.floor(r() * arr.length)];
  const facade = ['#EEF3F0', '#E9EFEC', '#DCEBE2', '#F6D9D6', '#E3E4EC', '#EEF4F1'];
  const screen = [['#FB877E', '#FFC9C6'], ['#63A177', '#DCEBE2'], ['#FFA2A3', '#FFE3E1'], ['#110E1E', '#202132'], ['#E46A62', '#FB877E'], ['#63A177', '#6CB18F']];
  const words = ['HAPPY HOLIDAYS', 'LET IT SNOW', 'JOY', 'MAKE A WISH', "SEASON'S GREETINGS", 'MERRY & BRIGHT'];
  g.fillStyle = '#E8EEEB'; g.fillRect(0, 0, w, h);
  let x = 0;
  while (x < w) {
    const bw = RR(w * 0.14, w * 0.26);
    g.fillStyle = pk(facade); g.fillRect(x, 0, bw, h);
    g.fillStyle = 'rgba(110,120,140,.16)';
    for (let yy = 10; yy < h * 0.82; yy += 22) for (let xx = x + 10; xx < x + bw - 10; xx += 18) g.fillRect(xx, yy, 9, 13);
    g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x + bw - 6, 0, 6, h);
    let yy = RR(0, h * 0.08);
    while (yy < h * 0.66) {
      const sh = RR(h * 0.1, h * 0.22), sw = bw * RR(0.7, 0.9), sx = x + (bw - sw) / 2;
      const [a, b] = pk(screen); const gr = g.createLinearGradient(sx, yy, sx + sw, yy + sh); gr.addColorStop(0, a); gr.addColorStop(1, b);
      g.fillStyle = gr; g.beginPath(); g.roundRect(sx, yy, sw, sh, 10); g.fill();
      g.fillStyle = 'rgba(255,255,255,.8)';
      if (r() < 0.55) { g.font = `bold ${Math.floor(sh * 0.28)}px "Google Sans", Roboto, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(pk(words), sx + sw / 2, yy + sh / 2, sw * 0.9); }
      else for (let k = 0; k < 4; k++) { const cx = sx + sw * (0.2 + k * 0.2), cy = yy + sh / 2; g.beginPath(); for (let q = 0; q < 10; q++) { const an = (q / 10) * Math.PI * 2 - Math.PI / 2, rr = q % 2 ? sh * 0.08 : sh * 0.2; g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); } g.fill(); }
      yy += sh + RR(h * 0.05, h * 0.12);
    }
    // storefront: warm glass, awning, snow on the ledge
    const sf = h * 0.82;
    g.fillStyle = '#4C8A61'; g.fillRect(x, sf - 8, bw, 8);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(x, sf - 12, bw, 5);
    const glass = g.createLinearGradient(0, sf, 0, h); glass.addColorStop(0, '#FFE7C8'); glass.addColorStop(1, '#F8D3B4');
    g.fillStyle = glass; g.fillRect(x + 8, sf, bw - 16, h - sf);
    g.strokeStyle = 'rgba(76,138,97,.6)'; g.lineWidth = 6; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 8 + (bw - 16) * k / 4, sf); g.lineTo(x + 8 + (bw - 16) * k / 4, h); g.stroke(); }
    const aw = pk(['#FB877E', '#63A177', '#E46A62']);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? aw : '#F4F9F7'; g.beginPath(); g.moveTo(x + (bw * k) / 8, sf); g.lineTo(x + (bw * (k + 1)) / 8, sf); g.lineTo(x + (bw * (k + 0.5)) / 8, sf + 26); g.fill(); }
    x += bw;
  }
}
// ceiling mural: looking straight up between the towers, a patch of winter sky in the middle
function tsqCeiling(g, w, h, seed) {
  const r = mulberry32(seed); const RR = (a, b) => a + (b - a) * r(); const pk = (arr) => arr[Math.floor(r() * arr.length)];
  const cx = w / 2, cy = h / 2, inner = 0.2;
  const sky = g.createRadialGradient(cx, cy, 10, cx, cy, w * 0.35); sky.addColorStop(0, '#F4F9F7'); sky.addColorStop(1, '#D9DBE6');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const facade = ['#EEF3F0', '#E9EFEC', '#DCEBE2', '#F6D9D6', '#E3E4EC', '#EEF4F1'];
  const screen = ['#FB877E', '#63A177', '#FFA2A3', '#110E1E', '#E46A62', '#63A177'];
  const toC = (x, y, t) => [x + (cx - x) * t, y + (cy - y) * t];
  const quad = (p) => { g.beginPath(); g.moveTo(...p[0]); p.slice(1).forEach((q) => g.lineTo(...q)); g.closePath(); g.fill(); };
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const edges = [[[0, 0], [w, 0]], [[w, 0], [w, h]], [[w, h], [0, h]], [[0, h], [0, 0]]];
  edges.forEach(([A, B]) => {
    let t0 = 0;
    while (t0 < 1) {
      const t1 = Math.min(1, t0 + RR(0.12, 0.24)), depth = RR(0.62, 0.78);
      const a = lerp2(A, B, t0), b = lerp2(A, B, t1);
      const c = toC(...b, depth), d = toC(...a, depth);
      g.fillStyle = pk(facade); quad([a, b, c, d]);
      g.fillStyle = 'rgba(110,120,140,.15)'; // window rows converging upward
      for (let k = 1; k < 14; k++) { const tt = (k / 14) * depth; const p1 = toC(...a, tt), p2 = toC(...b, tt); g.fillRect(Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]), Math.abs(p2[0] - p1[0]) + 2, Math.abs(p2[1] - p1[1]) + 2.5); }
      for (let k = 0; k < 2; k++) { // screens
        const s0 = RR(0.08, 0.45) * depth, s1 = s0 + RR(0.08, 0.16) * depth;
        const i0 = lerp2(a, b, 0.1), i1 = lerp2(a, b, 0.9);
        g.fillStyle = pk(screen); quad([toC(...i0, s0), toC(...i1, s0), toC(...i1, s1), toC(...i0, s1)]);
        g.fillStyle = 'rgba(255,255,255,.35)'; quad([toC(...lerp2(a, b, 0.2), s0 + (s1 - s0) * 0.35), toC(...lerp2(a, b, 0.8), s0 + (s1 - s0) * 0.35), toC(...lerp2(a, b, 0.8), s0 + (s1 - s0) * 0.55), toC(...lerp2(a, b, 0.2), s0 + (s1 - s0) * 0.55)]);
      }
      g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 3; g.beginPath(); g.moveTo(...b); g.lineTo(...c); g.stroke();
      t0 = t1;
    }
  });
  // the crystal ball high above, and snow drifting down past the towers
  const bl = g.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, 48); bl.addColorStop(0, '#ffffff'); bl.addColorStop(1, '#DCDDE8');
  g.fillStyle = bl; g.beginPath(); g.arc(cx + w * 0.06, cy - h * 0.05, 40, 0, 7); g.fill();
  for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(RR(0, w), RR(0, h), RR(1.5, 4), 0, 7); g.fill(); }
}
const T = {};
function buildTextures() {
  T.floor = rep(canvasTex(1024, 1024, (g, w, h) => { // pale terrazzo, 2 m tile repeat with 0.5 m joints
    g.fillStyle = '#EAF0ED'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = pick(['rgba(190,200,196,.5)', 'rgba(251,135,126,.42)', 'rgba(99,161,119,.38)', 'rgba(17,14,30,.28)', 'rgba(255,255,255,.7)']); const r = R(0.8, 3.2); g.beginPath(); g.arc(R(0, w), R(0, h), r, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(120,130,140,.32)'; g.lineWidth = 2;
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); }
  }).tex);
  T.ceil = rep(canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#F2F7F5'; g.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(170,185,180,${R(0.01, 0.03)})`; g.beginPath(); g.arc(R(0, w), R(0, h), R(4, 18), 0, 7); g.fill(); } }).tex);
  T.lightWood = rep(canvasTex(512, 512, (g, w, h) => grain(g, w, h, { base: [36, 26, 84], dark: 0.06 })).tex);
  T.walnut = rep(canvasTex(512, 512, (g, w, h) => grain(g, w, h, { base: [240, 22, 15], dark: 0.12 })).tex); // navy lacquered wood
  T.siding = rep(canvasTex(512, 512, (g, w, h) => { // cream painted boards with snow on the edges
    for (let r = 0; r < 10; r++) { g.fillStyle = `hsl(155, 14%, ${R(92, 95)}%)`; g.fillRect(0, r * h / 10, w, h / 10); g.fillStyle = 'rgba(70,90,85,.16)'; g.fillRect(0, r * h / 10, w, 3); }
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let r = 0; r < 10; r++) for (let x = 0; x < w; x += 6) if (rnd() < 0.4) g.fillRect(x, r * (h / 10) + 3, R(3, 9), 2);
  }).tex);
  // wall (2 m wide × 4 m tall): cream lime plaster over a soft sage panel band
  T.wall = rep(canvasTex(512, 1024, (g, w, h) => {
    const px = h / 4, Y = (m) => h - m * px;
    g.fillStyle = '#F2F7F4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(170,190,182,${R(0.01, 0.025)})`; g.beginPath(); g.arc(R(0, w), R(0, Y(1.15)), R(3, 12), 0, 7); g.fill(); }
    g.save(); g.beginPath(); g.rect(0, Y(1.1), w, Y(0) - Y(1.1)); g.clip();
    g.translate(0, Y(1.1)); plaid(g, w, Y(0) - Y(1.1), ...PLAID.green, 2); g.restore();
    for (let x = 0; x < w; x += px * 0.5) {
      g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.roundRect(x + 16, Y(0.95), px * 0.5 - 32, Y(0.22) - Y(0.95), 22); g.fill();
      g.strokeStyle = 'rgba(76,138,97,.25)'; g.lineWidth = 3; g.stroke();
    }
  }).tex);
  T.brick = rep(canvasTex(512, 512, (g, w, h) => { // now: warm plaster with a few coral tiles
    g.fillStyle = '#EEF3F0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(160,180,172,${R(0.01, 0.03)})`; g.beginPath(); g.arc(R(0, w), R(0, h), R(5, 22), 0, 7); g.fill(); }
    return;
    const bh = h / 14, bw = w / 4;
    for (let r = 0; r < 14; r++) for (let c = -1; c < 5; c++) {
      const x = c * bw + (r % 2) * bw * 0.5;
      g.fillStyle = `hsl(${R(5, 15)}, ${R(40, 55)}%, ${R(28, 40)}%)`;
      g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
    }
  }).tex);
  T.slate = rep(canvasTex(512, 512, (g, w, h) => {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      g.fillStyle = `hsl(248, ${R(24, 32)}%, ${R(9, 14)}%)`; g.fillRect(c * 128 + 2, r * 128 + 2, 124, 124);
    }
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${R(0, 0.04)})`; g.fillRect(R(0, w), R(0, h), 2, 2); }
  }).tex);
  T.snow = rep(canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#F4F9F7'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(150,170,210,${R(0.03, 0.1)})`; g.beginPath(); g.arc(R(0, w), R(0, h), R(6, 30), 0, 7); g.fill(); }
  }).tex);
  T.rug = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = KIT.snow; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 22, 0, 7); g.clip(); plaid(g, w, h, ...PLAID.red, 3); g.restore();
    g.strokeStyle = KIT.snow; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 34, 0, 7); g.stroke();
  }).tex;
  T.door = canvasTex(256, 470, (g, w, h) => {
    planks(g, w, h, { rows: 1, base: [140, 24, 50], vary: 2, gap: '#3d6e4d', grain: 0.08 });
    g.fillStyle = 'rgba(0,0,0,.25)';
    [[0.12, 0.06, 0.76, 0.38], [0.12, 0.5, 0.76, 0.42]].forEach(([x, y, ww, hh]) => { g.fillRect(x * w, y * h, ww * w, hh * h); });
    g.fillStyle = 'rgba(255,255,255,.08)';
    [[0.16, 0.08, 0.68, 0.34], [0.16, 0.52, 0.68, 0.38]].forEach(([x, y, ww, hh]) => { g.fillRect(x * w, y * h, ww * w, hh * h); });
  }).tex;
  T.barn = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#FB877E'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += w / 5) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 3, h); }
    g.strokeStyle = KIT.snow; g.lineWidth = 16;
    g.strokeRect(8, 8, w - 16, h - 16); g.beginPath(); g.moveTo(8, h * 0.5); g.lineTo(w - 8, h * 0.5);
    g.moveTo(8, 8); g.lineTo(w - 8, h * 0.5); g.moveTo(w - 8, 8); g.lineTo(8, h * 0.5);
    g.moveTo(8, h * 0.5); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, h * 0.5); g.lineTo(8, h - 8); g.stroke();
  }).tex;
  T.nightWindow = canvasTex(512, 512, (g, w, h) => timesSquare(g, w, h, { seed: 3 })).tex;
  T.murals = [11, 23, 37, 41].map((sd) => canvasTex(2048, 1412, (g, w, h) => tsqWall(g, w, h, sd)).tex);
  T.muralCeil = canvasTex(2048, 2048, (g, w, h) => tsqCeiling(g, w, h, 5)).tex;
  T.street = rep(canvasTex(1024, 1024, (g, w, h) => { // snowy street with a crosswalk
    g.fillStyle = '#DDE3E6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(255,255,255,${R(0.25, 0.7)})`; g.beginPath(); g.ellipse(R(0, w), R(0, h), R(10, 60), R(6, 30), R(0, 3), 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.92)'; for (let k = 0; k < 8; k++) g.fillRect(k * w / 8 + 14, h * 0.38, w / 16, h * 0.24);
  }).tex);
  T.flame = canvasTex(128, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h * 0.75, 4, w / 2, h * 0.6, h * 0.55);
    grd.addColorStop(0, 'rgba(255,250,210,1)'); grd.addColorStop(0.25, 'rgba(255,190,60,.95)'); grd.addColorStop(0.6, 'rgba(255,90,20,.55)'); grd.addColorStop(1, 'rgba(255,40,0,0)');
    g.fillStyle = grd; g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w, h * 0.6, w / 2, h); g.quadraticCurveTo(0, h * 0.6, w / 2, 0); g.fill();
  }).tex;
  T.dot = canvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, '#fff'); grd.addColorStop(0.4, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  }).tex;
  T.sign = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = KIT.navy; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 70); g.fill();
    g.fillStyle = KIT.snow; g.font = 'bold 66px "Google Sans", Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('✦ SKY ROOM ✦', w / 2, h / 2 + 4);
  }).tex;
  T.wraps = [
    ['plaid', 'red'], [KIT.green, KIT.snow, 'dots'], ['plaid', 'green'], [KIT.snow, KIT.red, 'stripes'],
    [KIT.snow, KIT.green, 'dots'], [KIT.red, KIT.snow, 'flakes'], // no navy here: navy is the rare one
  ].map(([bg, fg, kind]) => rep(canvasTex(256, 256, (g, w, h) => {
    if (bg === 'plaid') { plaid(g, w, h, ...PLAID[fg], 2); return; }
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.strokeStyle = fg;
    if (kind === 'dots') for (let y = 16; y < h; y += 42) for (let x = (y / 42) % 2 ? 37 : 16; x < w; x += 42) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
    if (kind === 'stripes') { g.lineWidth = 14; for (let x = -h; x < w; x += 46) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); } }
    if (kind === 'flakes') { g.lineWidth = 3; for (let y = 24; y < h; y += 64) for (let x = (y / 64) % 2 ? 56 : 24; x < w; x += 64) for (let a = 0; a < 3; a++) { g.beginPath(); g.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); g.lineTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); g.stroke(); } }
  }).tex));
  T.rare = rep(canvasTex(256, 256, (g, w, h) => {
    plaid(g, w, h, ...PLAID.navy, 2);
    g.fillStyle = 'rgba(232,238,245,.9)';
    for (let i = 0; i < 40; i++) { const x = R(0, w), y = R(0, h); g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, r = k % 2 ? 4 : 10; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
  }).tex);
}

// ---------- materials ----------
const M = {};
const SFfelt = () => { const t = M.SF.felt.normal.clone(); t.repeat.set(4, 4); t.needsUpdate = true; return t; };
function buildMaterials() {
  M.floor = std({ map: T.floor, roughness: 0.55 });
  M.wall = std({ map: T.wall, roughness: 0.85 });
  M.ceil = std({ map: T.ceil, roughness: 0.85 });
  T.r2wall = rep(canvasTex(512, 512, (g, w, h) => plaid(g, w, h, ...PLAID.navy, 2)).tex);
  M.r2wall = std({ map: T.r2wall, roughness: 0.95 });
  M.r2ceil = std({ color: 0x07060D, roughness: 1 });
  M.r2floor = std({ map: T.slate, roughness: 0.6 });
  M.plaster = std({ map: T.brick, roughness: 0.95 });
  M.snow = std({ map: T.snow, roughness: 0.95 });
  M.street = std({ map: T.street, roughness: 0.85 });
  M.siding = std({ map: T.siding, roughness: 0.8 });
  M.metal = std({ color: 0xCCD3D6, metalness: 0.6, roughness: 0.35 });
  M.darkMetal = std({ color: 0x2E2F45, metalness: 0.4, roughness: 0.5 });
  M.brass = std({ color: 0xD5DBDF, metalness: 0.85, roughness: 0.3 });
  M.gold = std({ color: 0xE9EEF0, metalness: 1, roughness: 0.22 });
  M.walnut = std({ map: T.walnut, roughness: 0.55 });
  M.lightWood = std({ map: T.lightWood, roughness: 0.6 });
  M.enamelWhite = std({ color: 0xF2F6F4, roughness: 0.45 });
  M.enamelRed = std({ color: 0xE46A62, roughness: 0.45 });
  M.lockRed = std({ color: 0x63A177, metalness: 0.1, roughness: 0.5 });
  M.brick = std({ map: T.brick, roughness: 0.9 });
  M.black = std({ color: 0x110E1E, roughness: 1 });
  const felt = (color, sheen = 0xeef3e6) => new THREE.MeshPhysicalMaterial({ color, roughness: 1, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.6 });
  M.pine = felt(0x4C8A61); M.pineLight = felt(0x63A177);
  M.feltSage = felt(0x63A177); M.feltSageDeep = felt(0x4C8A61); M.feltCoral = felt(0xFB877E, 0xffe6dd); M.feltCream = felt(0xF4F9F7, 0xffffff);
  M.bark = std({ color: 0x2E2F45, roughness: 0.95 });
  M.white = std({ color: 0xF4F9F7, roughness: 0.7 });
  M.cushion = felt(0x63A177);
  M.rare = std({ map: T.rare, roughness: 0.3, metalness: 0.15, emissive: 0x1a1830 });
  M.wraps = T.wraps.map((t) => std({ map: t, roughness: 0.5 }));
  M.ribbonGold = std({ color: 0xF4F9F7, metalness: 0.25, roughness: 0.35 });
  M.ribbonRed = std({ color: 0xE46A62, roughness: 0.4 });
  M.ribbonWhite = std({ color: 0xffffff, roughness: 0.4 });
  M.sleighRed = std({ color: 0xE46A62, roughness: 0.4, metalness: 0.05 });
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0xe8f0f4, roughness: 0.08, transparent: true, opacity: 0.32 });
  M.paper = std({ color: 0xFB877E, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  M.paperCream = std({ color: 0xF4F9F7, roughness: 0.85, flatShading: true, side: THREE.DoubleSide });
  M.burlap = std({ color: 0x63A177, roughness: 0.95 });

  // ---- surface realism: bump + roughness variation, varnish and enamel coats ----
  const SF = buildSurfaces(); M.SF = SF;
  applySurface(M.floor, SF.floor, { normalScale: 0.6 });
  applySurface(M.wall, SF.wall, { normalScale: 0.9 });
  applySurface(M.ceil, SF.plaster, { normalScale: 0.5, repeat: 2 });
  applySurface(M.plaster, SF.plaster, { normalScale: 0.8 });
  applySurface(M.brick, SF.plaster, { normalScale: 0.8 });
  applySurface(M.siding, SF.wood, { normalScale: 0.4 });
  applySurface(M.r2wall, SF.plaster, { normalScale: 1.2, repeat: 2 });
  applySurface(M.r2floor, SF.slate, { normalScale: 0.8 });
  applySurface(M.snow, SF.snow, { normalScale: 0.9, repeat: 2 });
  applySurface(M.street, SF.snow, { normalScale: 0.7, repeat: 3 });
  const varnish = (old) => applySurface(new THREE.MeshPhysicalMaterial({ map: old.map, clearcoat: 0.3, clearcoatRoughness: 0.4 }), SF.wood, { normalScale: 0.5 });
  M.walnut = varnish(M.walnut); M.lightWood = varnish(M.lightWood);
  const enamel = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  M.enamelWhite = enamel(0xF2F6F4); M.enamelRed = enamel(0xE46A62); M.sleighRed = enamel(0xE46A62);
  M.brass.roughness = 0.24; M.gold.roughness = 0.2; M.metal.roughness = 0.28;
  [M.pine, M.pineLight, M.feltSage, M.feltSageDeep, M.feltCoral, M.feltCream, M.cushion].forEach((m) => applySurface(m, SF.felt, { normalScale: 0.5, repeat: 3 }));
}

export function setupLook(E) {
  const { scene, renderer } = E;
  buildTextures();
  buildMaterials();

  // soft reflections for metal / enamel
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;
  scene.background = new THREE.Color(0xD9DBE6); // soft winter sky over the courtyard
  scene.fog = new THREE.FogExp2(0x110E1E, 0);

  const add = (obj, collide = false) => {
    scene.add(obj);
    obj.traverse((m) => { if (m.isMesh && !(m.material?.isMeshBasicMaterial)) { m.castShadow = true; m.receiveShadow = true; } });
    if (collide) E.colliders.push({ name: 'decor', box: new THREE.Box3().setFromObject(obj), enabled: true });
    return obj;
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const boxM = (sx, sy, sz, mat, x, y, z) => mesh(new THREE.BoxGeometry(sx, sy, sz), mat, x, y, z);

  // ---------- 1. materials onto the Rhino geometry (by name) ----------
  const setMat = (o, mat) => o.traverse((m) => {
    if (!m.isMesh) return;
    m.material = m.userData.ownMat ? mat.clone() : mat;
    delete m.userData.baseEm;
    m.castShadow = true; m.receiveShadow = true;
  });
  const rules = [
    [/^room1_floor$/, M.floor, [2]], [/^room1_wall_/, M.wall, [2, 4]], [/^room1_ceiling$/, M.ceil, [1.5]],
    [/^room2_floor$/, M.r2floor, [2]], [/^room2_wall_/, M.r2wall, [3]], [/^room2_ceiling$/, M.r2ceil],
    [/^exit_floor$/, M.street, [6]], [/^exit_wall_E$/, M.siding, [2]],
    [/^conveyor_track$/, M.metal], [/^conveyor_hanger_/, M.darkMetal],
    [/^int_present_orange$/, M.rare, [0.35]],
    [/^mailbox_\d+_body$/, M.enamelWhite], [/^int_mailbox_\d+_lid$/, M.enamelRed],
    [/^letter_table$/, M.walnut, [2]],
    [/^lockbox_pedestal$/, M.walnut, [0.6]], [/^(lockbox_body|int_lockbox_lid)$/, M.lockRed], [/^int_keypad$/, M.darkMetal], [/^int_uv_flashlight$/, M.darkMetal],
    [/^calendar_frame$/, M.walnut, [1]], [/^cal_month_DEC$/, M.enamelRed], [/^clock_face$/, M.brass], [/^int_clock_(hour|minute)$/, M.darkMetal],
    [/^int_ampm_switch$/, M.darkMetal], [/^int_cal_day_/, M.enamelWhite],
    [/^int_door_room2$/, M.walnut, [1]], [/^int_exit_door_[LR]$/, M.enamelRed],
    [/^starmap_panel$/, M.walnut, [1]], [/^console_base$/, M.walnut, [0.8]],
  ];
  // detail parts carry their material in the name: "dtl_beams__walnut", "int_door_room2__brass_knob"
  const TEXTURED = { walnut: 1, lightWood: 1, brick: 1, siding: 2, floor: 2 };
  let decoy = 0;
  for (const o of E.nodes) {
    const name = o.name;
    if (/^int_present_decoy_/.test(name)) { boxUV(o, 0.35); setMat(o, M.wraps[decoy++ % M.wraps.length]); continue; }
    if (/^shrub_\d+$/.test(name) || name === 'sleigh_placeholder') { o.visible = false; continue; }
    const tok = name.match(/__([a-zA-Z]+)/);
    if (tok && M[tok[1]] && !Array.isArray(M[tok[1]])) { if (TEXTURED[tok[1]]) boxUV(o, TEXTURED[tok[1]]); setMat(o, M[tok[1]]); continue; }
    for (const [re, mat, uv] of rules) if (re.test(name)) { if (uv) boxUV(o, ...uv); setMat(o, mat); break; }
  }

  // ---------- 2. lights ----------
  const groups = { room1: [], room2: [], exit: [] };
  const L = (light, zone, base) => { light.userData.base = base; light.intensity = base; groups[zone].push(light); scene.add(light); if (light.target) scene.add(light.target); return light; };
  RectAreaLightUniformsLib.init();
  // bright, soft daylight: sky fill + a skylight + window light, one soft shadow caster
  const hemi = new THREE.HemisphereLight(0xfffaf2, 0xb9a88c, 0.16); scene.add(hemi);
  const area = (w, h, pos, look, base, color = 0xfff4e4) => {
    const a = L(new THREE.RectAreaLight(color, 0, w, h), 'room1', base);
    a.position.copy(pos); a.lookAt(look); return a;
  };
  area(4.2, 2.2, V(0, 3.97, -3.8), V(0, 0, -3.8), 3.0);
  area(1.2, 1.5, V(-4.95, 1.75, -6.0), V(0, 1.2, -6.0), 2.6, 0xf0f5ff);
  area(1.2, 1.5, V(-3.0, 1.75, -0.05), V(-3.0, 1.2, -4), 2, 0xf0f5ff);
  area(1.2, 1.5, V(3.0, 1.75, -0.05), V(3.0, 1.2, -4), 2, 0xf0f5ff);
  // skylight opening (bright sky panel framed in pale oak)
  { const sky = canvasTex(512, 256, (g, w, h) => { const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#d9e7f3'); grd.addColorStop(1, '#F4F9F7'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(R(0, w), R(0, h), R(40, 110), R(12, 26), 0, 0, 7); g.fill(); } }).tex;
    const p = mesh(new THREE.PlaneGeometry(4.2, 2.2), new THREE.MeshBasicMaterial({ map: sky, color: new THREE.Color(1.15, 1.15, 1.15), fog: false }), 0, 3.985, -3.8);
    p.rotation.x = Math.PI / 2; scene.add(p);
    [[0, -2.65, 4.4, 0.1], [0, -4.95, 4.4, 0.1], [-2.15, -3.8, 0.1, 2.4], [2.15, -3.8, 0.1, 2.4]].forEach(([x, z, sx, sz]) => add(boxM(sx, 0.08, sz, M.walnut, x, 3.95, z)));
  }
  // paper pendant lamps (coral)
  [[-2.6, -2.2], [2.6, -2.2], [-2.6, -6.3], [2.6, -6.3]].forEach(([x, z]) => {
    add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.55), M.darkMetal, x, 3.72, z));
    const shade = mesh(new THREE.SphereGeometry(0.22, 20, 14), std({ color: 0xFFC9C6, roughness: 0.9, emissive: 0xFB877E, emissiveIntensity: 0.5 }), x, 3.3, z);
    shade.scale.y = 0.8; add(shade);
    L(new THREE.PointLight(0xffd7b8, 0, 6, 1.6), 'room1', 1.6).position.set(x, 3.2, z);
  });
  // soft key from the skylight (casts the only shadows)
  const key = L(new THREE.SpotLight(0xfff3e2, 0, 16, 1.25, 1.0, 1.0), 'room1', 30);
  key.position.set(0.6, 3.95, -3.6); key.target.position.set(-0.4, 0, -4.4);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 6;
  const spotOn = (from, to, base, color = 0xfff0dc, angle = 0.42) => {
    const s = L(new THREE.SpotLight(color, 0, 9, angle, 0.8, 1.4), 'room1', base);
    s.position.copy(from); s.target.position.copy(to); return s;
  };
  const cal = E.worldCenter(E.get('calendar_frame'));
  spotOn(V(cal.x, 3.75, cal.z + 2.2), cal, 4);
  const pane = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(2px)'; g.fillStyle = '#fff';
    const x0 = w * 0.16, y0 = h * 0.12, ww = w * 0.68, hh = h * 0.76, bar = 9;
    [[x0, y0, ww / 2 - bar / 2, hh / 2 - bar / 2], [x0 + ww / 2 + bar / 2, y0, ww / 2 - bar / 2, hh / 2 - bar / 2],
     [x0, y0 + hh / 2 + bar / 2, ww / 2 - bar / 2, hh / 2 - bar / 2], [x0 + ww / 2 + bar / 2, y0 + hh / 2 + bar / 2, ww / 2 - bar / 2, hh / 2 - bar / 2]].forEach(([x, y, a, b]) => g.fillRect(x, y, a, b));
  }).tex;
  pane.colorSpace = THREE.NoColorSpace;
  const sunSpots = [];
  [[-3.0, -3.7], [3.0, -2.3]].forEach(([x, tx]) => {
    const s = L(new THREE.SpotLight(0xffe2b8, 0, 12, 0.5, 0.08, 1.0), 'room1', 34);
    s.position.set(x + 0.35, 2.6, -0.25); s.target.position.set(tx, 0, -3.4);
    s.map = pane; s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; s.shadow.radius = 3;
    s.shadow.autoUpdate = false; s.shadow.needsUpdate = true; // mostly static: refreshed a few times a second
    sunSpots.push(s);
  });

  // ---------- 3. set dressing, room 1 ----------
  // fairy lights + pine garland along the top of the walls
  const bulbs = []; // {pos, color}
  const poms = [];  // felt pom-poms on the garlands
  const garland = (pts) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    add(mesh(new THREE.TubeGeometry(curve, pts.length * 12, 0.06, 8, false), M.feltSage));
    const n = Math.floor(curve.getLength() / 0.3);
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n);
      if (i % 2) poms.push({ p: p.clone().add(V(0, -0.07, 0)), c: pick([PAL.coral, PAL.coral, PAL.cream, PAL.blush]) });
      else bulbs.push({ p: p.clone().add(V(0, -0.05, 0)), c: '#ffe2b0' });
    }
  };
  const swag = (a, b, y, sag, segLen = 1.6) => {
    const d = b.clone().sub(a), n = Math.max(1, Math.round(d.length() / segLen)), pts = [];
    for (let i = 0; i <= n * 6; i++) { const t = i / (n * 6); const p = a.clone().addScaledVector(d, t); p.y = y - Math.sin(((t * n) % 1) * Math.PI) * sag; pts.push(p); }
    garland(pts);
  };
  const gy = 3.72;
  swag(V(-4.9, 0, -0.1), V(4.9, 0, -0.1), gy, 0.25);
  swag(V(-4.9, 0, -7.9), V(4.9, 0, -7.9), gy, 0.25);
  swag(V(-4.9, 0, -0.1), V(-4.9, 0, -7.9), gy, 0.25);
  swag(V(4.9, 0, -0.1), V(4.9, 0, -7.9), gy, 0.25);
  swag(V(-1.7, 0, -7.86), V(-0.3, 0, -7.86), 2.35, 0.18, 1.4); // over the sky-room door

  // Christmas tree, front-right corner
  const tree = new THREE.Group(); tree.position.set(4.2, 0, -0.85);
  tree.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 10), M.bark, 0, 0.2, 0));
  tree.add(mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.3, 24), std({ color: 0xE46A62, roughness: 0.7 }), 0, 0.15, 0));
  [[0.72, 0.95, 0.75], [0.58, 0.85, 1.3], [0.44, 0.75, 1.8], [0.28, 0.6, 2.25]].forEach(([r, h, y]) => {
    const g = new THREE.ConeGeometry(r, h, 14, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + R(-0.12, 0.12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.computeVertexNormals();
    tree.add(mesh(g, M.pine, 0, y, 0));
  });
  const orn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 14, 10), std({ metalness: 0.05, roughness: 0.7 }), 46);
  for (let i = 0; i < 46; i++) {
    const t = rnd(), y = 0.45 + t * 1.85, r = (1 - t) * 0.66 + 0.06, a = R(0, Math.PI * 2);
    orn.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r));
    orn.setColorAt(i, new THREE.Color(pick(SOFT)));
  }
  tree.add(orn);
  const star = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.07 : 0.17; k ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  tree.add(mesh(new THREE.ExtrudeGeometry(star, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 }), M.paper, 0, 2.62, -0.02));
  add(tree, true);
  
  for (let i = 0; i < 40; i++) { const t = i / 40, y = 0.5 + t * 1.75, r = (1 - t) * 0.7 + 0.1, a = t * Math.PI * 12; bulbs.push({ p: V(4.2 + Math.cos(a) * r, y, -0.85 + Math.sin(a) * r), c: '#ffe2b0' }); }
  // presents under the tree
  const gift = (x, z, s, mat, rot = 0, y = 0) => {
    const g = new THREE.Group(); g.position.set(x, y + s.y / 2, z); g.rotation.y = rot;
    g.add(mesh(new THREE.BoxGeometry(s.x, s.y, s.z), mat));
    const rib = pick([M.ribbonGold, M.ribbonRed, M.ribbonWhite]);
    g.add(mesh(new THREE.BoxGeometry(s.x + 0.01, s.y + 0.01, 0.05), rib));
    g.add(mesh(new THREE.BoxGeometry(0.05, s.y + 0.01, s.z + 0.01), rib));
    const bow = new THREE.TorusGeometry(0.045, 0.014, 6, 14);
    const b1 = mesh(bow, rib, -0.04, s.y / 2 + 0.03, 0); b1.rotation.set(0, Math.PI / 2, 0.6);
    const b2 = mesh(bow, rib, 0.04, s.y / 2 + 0.03, 0); b2.rotation.set(0, Math.PI / 2, -0.6);
    g.add(b1, b2);
    return add(g);
  };
  [[3.6, -0.5], [4.7, -1.4], [3.7, -1.3], [4.75, -0.35]].forEach(([x, z]) => gift(x, z, V(R(0.25, 0.4), R(0.18, 0.32), R(0.25, 0.4)), pick(M.wraps), R(0, 1)));
  // gift piles under both ends of the conveyor
  const pile = (cx, cz) => { for (let i = 0; i < 6; i++) { const s = V(R(0.25, 0.45), R(0.2, 0.4), R(0.25, 0.45)); gift(cx + R(-0.35, 0.35), cz + R(-0.3, 0.3), s, pick(M.wraps), R(0, 1.5), i > 3 ? 0.35 : 0); } };
  pile(-4.45, -4.9);
  pile(4.45, -3.5);

  // fireplace on the east wall
  const fp = new THREE.Group();
  fp.add(boxM(0.45, 1.3, 1.6, M.plaster, 4.78, 0.65, -2.5));
  fp.add(boxM(0.62, 0.1, 1.9, M.walnut, 4.7, 1.35, -2.5));
  fp.add(boxM(0.75, 0.06, 1.9, std({ color: 0xd8cfc0, roughness: 0.8 }), 4.63, 0.03, -2.5));
  const mouth = mesh(new THREE.CircleGeometry(0.42, 32, 0, Math.PI), std({ color: 0x2E2F45, roughness: 1 }), 4.553, 0.08, -2.5); mouth.rotation.y = -Math.PI / 2; fp.add(mouth);
  [[-0.15, 0.4], [0.12, -0.3]].forEach(([dz, rot]) => { const log = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 10), M.bark, 4.48, 0.12, -2.5 + dz); log.rotation.set(Math.PI / 2, 0, rot); fp.add(log); });
  [PAL.coral, PAL.sage, PAL.cream].forEach((c, i) => { // stockings
    const s = new THREE.Group(); s.position.set(4.38, 1.12, -3.0 + i * 0.5);
    s.add(boxM(0.04, 0.32, 0.14, std({ color: c, roughness: 0.9 }), 0, 0, 0));
    s.add(boxM(0.04, 0.1, 0.2, std({ color: c, roughness: 0.9 }), 0, -0.13, -0.05));
    s.add(boxM(0.05, 0.07, 0.16, M.white, 0, 0.15, 0));
    fp.add(s);
  });
  add(fp, true);
  const flames = [0, 1, 2].map((i) => {
    const f = mesh(new THREE.PlaneGeometry(0.26, 0.4), new THREE.MeshBasicMaterial({ map: T.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.DoubleSide }), 4.5, 0.28, -2.5 + (i - 1) * 0.13);
    f.rotation.y = -Math.PI / 2 + (i - 1) * 0.5;
    scene.add(f); return f;
  });
  const fire = L(new THREE.PointLight(0xff9a5a, 0, 5, 1.5), 'room1', 2.5); fire.position.set(4.3, 0.45, -2.5);

  // windows (night outside)
  const windowAt = (pos, rotY) => {
    const g = new THREE.Group(); g.position.copy(pos); g.rotation.y = rotY;
    const pane = mesh(new THREE.PlaneGeometry(1.2, 1.5), new THREE.MeshBasicMaterial({ map: T.nightWindow, fog: false }), 0, 0, 0.002);
    g.add(pane);
    const fr = std({ color: 0xF4F9F7, roughness: 0.6 });
    g.add(boxM(1.36, 0.08, 0.1, fr, 0, 0.79, 0.04), boxM(1.36, 0.08, 0.1, fr, 0, -0.79, 0.04), boxM(0.08, 1.66, 0.1, fr, -0.64, 0, 0.04), boxM(0.08, 1.66, 0.1, fr, 0.64, 0, 0.04));
    g.add(boxM(0.04, 1.5, 0.06, fr, 0, 0, 0.03), boxM(1.2, 0.04, 0.06, fr, 0, 0.1, 0.03));
    g.add(boxM(1.5, 0.06, 0.24, M.walnut, 0, -0.84, 0.1));
    g.add(boxM(1.2, 0.05, 0.05, M.white, 0, -0.72, 0.02)); // snow on the outside sill
    add(g);
  };
  windowAt(V(-4.995, 1.75, -6.0), Math.PI / 2);
  windowAt(V(-3.0, 1.75, -0.005), Math.PI);
  windowAt(V(3.0, 1.75, -0.005), Math.PI);

  // rug, sign, candy canes
  const rug = mesh(new THREE.CircleGeometry(1.3, 48), std({ map: T.rug.tex ?? T.rug, roughness: 1 }), 1.2, 0.006, -2.8); rug.rotation.x = -Math.PI / 2; add(rug);
  const sign = mesh(new THREE.PlaneGeometry(1.3, 0.4), std({ map: T.sign, roughness: 0.6 }), -1.0, 2.62, -7.98); add(sign);
  const caneTex = rep(canvasTex(64, 256, (g, w, h) => { g.fillStyle = PAL.cream; g.fillRect(0, 0, w, h); g.fillStyle = PAL.coralDeep; for (let y = -w; y < h; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 32); g.lineTo(w, y + 52); g.lineTo(0, y + 20); g.fill(); } }).tex);
  [-1.9, -0.1].forEach((x) => {
    const c = new THREE.Group(); c.position.set(x, 0, -7.75);
    c.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 16), std({ map: caneTex, roughness: 0.6 }), 0, 0.85, 0));
    const hook = mesh(new THREE.TorusGeometry(0.15, 0.06, 12, 24, Math.PI), std({ map: caneTex, roughness: 0.6 }), x < -1 ? -0.15 : 0.15, 1.7, 0);
    c.add(hook); add(c);
  });

  // origami birds hanging from the ceiling (they glide gently)
  const birds = [];
  const birdGeo = (pts, tris) => { const g = new THREE.BufferGeometry(); const a = []; tris.forEach((t) => t.forEach((i) => a.push(...pts[i]))); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; };
  const makeBird = (pos, scale, mat, phase) => {
    const b = new THREE.Group(); b.position.copy(pos); b.scale.setScalar(scale);
    const P = [[0.55, 0.02, 0], [-0.45, 0.06, 0], [0.05, 0.14, 0], [0.05, -0.1, 0], [0.05, 0, 0.08], [0.05, 0, -0.08], [-0.8, 0.18, 0.13], [-0.8, 0.18, -0.13], [0.62, 0.05, 0], [0.42, 0.12, 0]];
    b.add(new THREE.Mesh(birdGeo(P, [[0, 2, 4], [0, 4, 3], [1, 4, 2], [1, 3, 4], [0, 5, 2], [0, 3, 5], [1, 2, 5], [1, 5, 3], [1, 6, 7], [0, 9, 8]]), mat));
    const wing = (sgn) => { const w = new THREE.Group(); w.position.set(0, 0.1, 0.03 * sgn);
      w.add(new THREE.Mesh(birdGeo([[0.18, 0, 0], [-0.18, 0, 0], [0.0, 0.06, 0.38 * sgn], [-0.22, 0.2, 0.8 * sgn]], [[0, 1, 2], [1, 3, 2]]), mat)); b.add(w); return w; };
    const wl = wing(1), wr = wing(-1);
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 4 - pos.y), M.white); thread.position.set(pos.x, (4 + pos.y) / 2, pos.z); scene.add(thread);
    add(b); birds.push({ b, wl, wr, phase, base: pos.clone(), thread });
  };
  makeBird(V(1.6, 2.75, -1.9), 1.6, M.paper, 0);
  makeBird(V(-2.2, 2.95, -1.6), 1.2, M.paperCream, 1.7);
  makeBird(V(-0.6, 3.05, -6.4), 1.0, M.paper, 3.1);
  // paper stars on threads
  const starShape = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.05 : 0.12; k ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const starG = new THREE.ExtrudeGeometry(starShape, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
  const stars = [];
  [[3.2, 2.9, -1.4], [3.8, 3.2, -2.2], [-3.6, 3.0, -2.8], [-1.2, 3.3, -3.0], [2.2, 3.25, -5.6], [-3.2, 3.15, -6.2], [0.6, 3.35, -1.2]].forEach(([x, y, z], i) => {
    const st = mesh(starG, i % 2 ? M.paper : M.paperCream, x, y, z); add(st); stars.push(st);
    const th = mesh(new THREE.CylinderGeometry(0.002, 0.002, 4 - y - 0.12), M.white, x, (4 + y + 0.12) / 2, z); scene.add(th);
  });
  // oversized felt paddle plants (like the reference), coral felt flowers
  const paddleGeo = new THREE.SphereGeometry(1, 24, 16);
  const tuftGeo = new THREE.ConeGeometry(0.018, 0.16, 5); tuftGeo.translate(0, 0.08, 0);
  const feltPlant = (x, z, s, { flowers = 2, tall = 1, moss = true } = {}) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    if (moss) { // a felt moss mat with grass tufts the frames can hide in
      const mat = mesh(new THREE.CylinderGeometry(0.75 * s, 0.8 * s, 0.035, 28), M.feltSage, 0, 0.0175, 0); mat.scale.z = 0.85; g.add(mat);
      const tufts = new THREE.InstancedMesh(tuftGeo, M.pineLight, 70);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (let k = 0; k < 70; k++) {
        const a = R(0, Math.PI * 2), d = Math.sqrt(rnd()) * 0.85 * s;
        e.set(R(-0.4, 0.4), R(0, 3), R(-0.4, 0.4)); q.setFromEuler(e);
        mtx.compose(V(Math.cos(a) * d, 0.03, Math.sin(a) * d * 0.85), q, V(1, R(0.6, 1.4), 1));
        tufts.setMatrixAt(k, mtx);
      }
      g.add(tufts);
    }
    const grow = (px, py, pz, sx, sy, rz, ry, depth) => {
      const m = mesh(paddleGeo, depth % 2 ? M.feltSage : M.feltSageDeep, px, py, pz);
      m.scale.set(sx, sy, sx * 0.32); m.rotation.set(0, ry, rz); g.add(m);
      if (depth >= 2) return;
      const n = depth === 0 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const ang = rz + R(-0.7, 0.7), r = sy * 0.9;
        grow(px - Math.sin(ang) * r * 0.9, py + Math.cos(ang) * r * 1.5, pz + R(-0.08, 0.08), sx * 0.78, sy * 0.78, ang * 0.9, ry + R(-0.9, 0.9), depth + 1);
      }
    };
    grow(0, 0.32 * s * tall, 0, 0.22 * s, 0.34 * s * tall, 0, R(0, 3), 0);
    for (let f = 0; f < flowers; f++) {
      const fl = new THREE.Group(); fl.position.set(R(-0.35, 0.35) * s, R(0.15, 0.35) * s, R(-0.3, 0.3) * s);
      for (let k = 0; k < 7; k++) { const pe = mesh(paddleGeo, M.feltCoral, 0, 0.08 * s, 0); pe.scale.set(0.07 * s, 0.16 * s, 0.03 * s); const a = (k / 7) * Math.PI * 2; pe.position.set(Math.cos(a) * 0.06 * s, 0.1 * s, Math.sin(a) * 0.06 * s); pe.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); fl.add(pe); }
      fl.add(mesh(new THREE.SphereGeometry(0.035 * s, 10, 8), M.feltCream, 0, 0.12 * s, 0));
      g.add(fl);
    }
    add(g); E.addOccluder(g);
    return g;
  };
  feltPlant(0.55, -7.35, 1.5, { flowers: 2, tall: 1.2, moss: false });
  E.colliders.push({ name: 'decor', box: new THREE.Box3(V(0.15, 0, -7.8), V(0.95, 2, -6.9)), enabled: true });

  // ---------- 4. hero props ----------
  // felt plants replacing the greybox shrubs (Sam's frames hide among them)
  for (let i = 1; i <= 9; i++) {
    const o = E.named[`shrub_0${i}`]; if (!o) continue;
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()), r = b.getSize(V()).x / 2;
    feltPlant(c.x, c.z, r * 1.9, { flowers: i % 2 ? 2 : 1, tall: 0.9 });
  }

  // present ribbons
  const ribbonOn = (obj, mat) => {
    const g = obj.parent, s = new THREE.Box3().setFromObject(obj).getSize(V());
    g.add(mesh(new THREE.BoxGeometry(s.x + 0.012, s.y + 0.012, 0.06), mat));
    g.add(mesh(new THREE.BoxGeometry(0.06, s.y + 0.012, s.z + 0.012), mat));
    const bow = new THREE.TorusGeometry(0.06, 0.018, 6, 14);
    const b1 = mesh(bow, mat, -0.05, s.y / 2 + 0.04, 0); b1.rotation.set(0, Math.PI / 2, 0.6);
    const b2 = mesh(bow, mat, 0.05, s.y / 2 + 0.04, 0); b2.rotation.set(0, Math.PI / 2, -0.6);
    g.add(b1, b2);
    g.traverse((m) => { if (m.isMesh && !m.material.isMeshBasicMaterial) { m.castShadow = true; } });
  };
  ribbonOn(E.get('int_present_orange'), M.ribbonGold);
  for (let i = 1; i <= 4; i++) { const d = E.named[`int_present_decoy_0${i}`]; if (d) ribbonOn(d, pick([M.ribbonGold, M.ribbonRed, M.ribbonWhite])); }

  // ---------- mailboxes: snow-white boxes, each lid in one of the kit's plaids ----------
  {
    const KINDS = ['red', 'green', 'navy'];
    const bodies = [1, 2, 3].map((i) => E.named[`mailbox_0${i}_body`]).filter(Boolean);
    const spans = bodies.map((b) => new THREE.Box3().setFromObject(b));
    const white = new THREE.MeshPhysicalMaterial({ color: KIT.snow, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    const silver = std({ color: 0xD5DBDF, metalness: 0.6, roughness: 0.28 });
    const navyM = std({ color: 0x202132, roughness: 0.45 });
    const put = (o, mat) => o && o.traverse((m) => { if (!m.isMesh) return; m.material = m.userData.ownMat ? mat.clone() : mat; delete m.userData.baseEm; });
    const lidMats = KINDS.map((k) => new THREE.MeshPhysicalMaterial({ map: rep(canvasTex(256, 256, (g, w, h) => plaid(g, w, h, ...PLAID[k], 2)).tex), roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
    bodies.forEach((b) => put(b, white));
    [1, 2, 3].forEach((i, k) => { const lid = E.named[`int_mailbox_0${i}_lid`]; if (lid) { boxUV(lid, 0.45); put(lid, lidMats[k]); } });
    // bands and flags: solid kit colour of whichever box they belong to
    const solid = KINDS.map((k) => new THREE.Color(PLAID[k][0]));
    const byBox = (o) => o && (o.updateWorldMatrix(true, true), o.traverse((m) => {
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position, col = new Float32Array(pos.count * 3), p = V();
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        let k = 0, best = Infinity; spans.forEach((sp, j) => { const d = Math.abs(p.x - (sp.min.x + sp.max.x) / 2); if (d < best) { best = d; k = j; } });
        col[i * 3] = solid[k].r; col[i * 3 + 1] = solid[k].g; col[i * 3 + 2] = solid[k].b;
      }
      m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m.material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    }));
    byBox(E.named.dtl_mailbox_bands__enamelRed); byBox(E.named.dtl_mailbox_flags__enamelRed);
    ['dtl_mailbox_slots__brass', 'dtl_mailbox_hinges__brass', 'dtl_mailbox_flagpoles__darkMetal'].forEach((n) => put(E.named[n], silver));
    [1, 2, 3].forEach((i) => put(E.named[`int_mailbox_0${i}_lid__brass_handle`], silver));
    put(E.named.dtl_mailbox_plinths__darkMetal, navyM); put(E.named.dtl_mailbox_slot_holes__black, navyM);

    // emblem plate on each front
    const MAIL_EMBLEM_URL = null; // optional: path to the team's own artwork, e.g. 'assets/mail_emblem.png'
    const plates = bodies.map((body, k) => {
      const b = spans[k], c = b.getCenter(V());
      const tex = canvasTex(512, 384, (g, w, h) => {
        g.fillStyle = KIT.snow; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 44); g.fill();
        g.save(); g.beginPath(); g.roundRect(44, 52, w - 88, 92, 46); g.clip(); g.translate(44, 52); plaid(g, w - 88, 92, ...PLAID[KINDS[k]], 1); g.restore();
        g.fillStyle = KIT.snow; g.font = '700 56px "Google Sans", Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(k + 1), w / 2, 100);
        g.fillStyle = KIT.navy; g.font = '700 54px "Google Sans", Roboto, sans-serif';
        g.fillText('Letters to Santa', w / 2, 228);
        g.fillStyle = '#4b4a5c'; g.font = '500 32px "Google Sans", Roboto, sans-serif';
        g.fillText('North Pole Mail  ·  Box ' + (k + 1) + ' of 3', w / 2, 290);
      }).tex;
      const mat = std({ map: tex, roughness: 0.35 });
      add(mesh(new THREE.PlaneGeometry(0.56, 0.36), mat, c.x, 1.06, b.max.z + 0.004));
      return mat;
    });
    if (MAIL_EMBLEM_URL) new THREE.TextureLoader().load(MAIL_EMBLEM_URL, (t) => { t.colorSpace = THREE.SRGBColorSpace; plates.forEach((m) => { m.map = t; m.needsUpdate = true; }); });
  }

  // keypad glow (front face of the keypad)
  { const kp = new THREE.Box3().setFromObject(E.get('int_keypad'));
    const keys = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#9be7a9'; g.fillRect(14 + c * 36, 10 + r * 29, 28, 22); } }).tex;
    add(mesh(new THREE.PlaneGeometry((kp.max.x - kp.min.x) * 0.9, (kp.max.y - kp.min.y) * 0.9), new THREE.MeshBasicMaterial({ map: keys, toneMapped: false, color: new THREE.Color(1.4, 1.4, 1.4) }), (kp.min.x + kp.max.x) / 2, (kp.min.y + kp.max.y) / 2, kp.max.z + 0.002));
  }
  // purple lens on the flashlight
  { const f = E.get('int_uv_flashlight'); const fb = new THREE.Box3().setFromObject(f);
    const lens = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.01, 16), glow(0x9b5cff, 2), fb.max.x + 0.004, (fb.min.y + fb.max.y) / 2, (fb.min.z + fb.max.z) / 2);
    lens.rotation.z = Math.PI / 2; f.add(lens); }

  // ---------- 5. room 2: night sky room ----------
  const cladR2 = std({ color: 0x202132, roughness: 0.95 });
  const plane = (w, h, mat, x, y, z, ry) => { const p = mesh(new THREE.PlaneGeometry(w, h), mat, x, y, z); p.rotation.y = ry; p.receiveShadow = true; scene.add(p); return p; };
  plane(4.4, 3.5, cladR2, -3.8, 1.75, -8.205, Math.PI);
  plane(0.4, 3.5, cladR2, -0.2, 1.75, -8.205, Math.PI);
  plane(1.2, 1.3, cladR2, -1.0, 2.85, -8.205, Math.PI);
  // console buttons glow + arrow glyphs
  const glyph = (ch, col) => canvasTex(128, 128, (g, w, h) => { g.fillStyle = col; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 64, 70); }).tex;
  const BTN = { up: ['↑', '#202132'], right: ['→', '#63A177'], down: ['↓', '#FFA2A3'], left: ['←', '#FB877E'], reset: ['↺', '#5f6368'] };
  for (const [n, [ch, col]] of Object.entries(BTN)) {
    const o = E.named['int_btn_' + n]; if (!o) continue;
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V());
    setMat(o, std({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.4 }));
    // the lectern top slopes up toward the star map (west); glyphs lie on that slope
    const cb = new THREE.Box3().setFromObject(E.get('console_base'));
    const slope = Math.atan2(cb.max.y - 0.86, cb.max.x - cb.min.x) || 0.18;
    const nrm = V(Math.sin(slope), Math.cos(slope), 0);
    const top = c.clone().addScaledVector(nrm, 0.0185);
    const p = mesh(new THREE.PlaneGeometry(0.092, 0.092), new THREE.MeshBasicMaterial({ map: glyph(ch, col), toneMapped: false, transparent: true, color: new THREE.Color(1.6, 1.6, 1.6) }), top.x, top.y, top.z);
    p.rotation.x = -Math.PI / 2; p.rotateOnWorldAxis(V(0, 1, 0), Math.PI / 2); p.rotateOnWorldAxis(V(0, 0, 1), -slope); // ↑ points up the slope, at the star map
    scene.add(p); o.parent.attach(p);
  }
  { const cb = new THREE.Box3().setFromObject(E.get('console_base'));
    const lab = canvasTex(720, 420, (g, w, h) => {
      g.fillStyle = '#110E1E'; g.beginPath(); g.roundRect(0, 0, w, h, 36); g.fill();
      g.strokeStyle = '#D5DBDF'; g.lineWidth = 8; g.stroke();
      g.fillStyle = '#E8F1EC'; g.textAlign = 'center';
      g.font = 'bold 64px "Google Sans", Roboto, sans-serif'; g.fillText('SLEIGH CONTROL', w / 2, 100);
      g.fillStyle = '#FB877E'; g.font = 'bold 40px "Google Sans", Roboto, sans-serif';
      g.fillText('↑ points to the star map', w / 2, 190);
      g.fillStyle = '#aab6d8'; g.font = '34px "Google Sans", Roboto, sans-serif';
      g.fillText('Stand here, face the map,', w / 2, 280);
      g.fillText('enter the four arrows in order', w / 2, 330);
    }).tex;
    const pl = mesh(new THREE.PlaneGeometry(0.5, 0.29), new THREE.MeshBasicMaterial({ map: lab, toneMapped: false, color: new THREE.Color(1.05, 1.05, 1.05), fog: false }), cb.max.x + 0.004, 0.56, (cb.min.z + cb.max.z) / 2);
    pl.rotation.y = Math.PI / 2; scene.add(pl);
    // a glowing arrow on the slope, between the buttons and the map
    const arr = canvasTex(256, 256, (g, w, h) => { g.fillStyle = 'rgba(246,165,147,.9)'; g.beginPath(); g.moveTo(w / 2, 20); g.lineTo(w - 40, 130); g.lineTo(w / 2 + 34, 130); g.lineTo(w / 2 + 34, 236); g.lineTo(w / 2 - 34, 236); g.lineTo(w / 2 - 34, 130); g.lineTo(40, 130); g.fill(); }).tex;
    const slope = Math.atan2(cb.max.y - 0.86, cb.max.x - cb.min.x) || 0.18;
    const ax = cb.min.x + 0.09, ay = cb.max.y - 0.09 * Math.tan(slope) + 0.004;
    const ap = mesh(new THREE.PlaneGeometry(0.12, 0.12), new THREE.MeshBasicMaterial({ map: arr, transparent: true, toneMapped: false, color: new THREE.Color(1.3, 1.3, 1.3), fog: false }), ax, ay, (cb.min.z + cb.max.z) / 2);
    ap.rotation.x = -Math.PI / 2; ap.rotateOnWorldAxis(V(0, 1, 0), Math.PI / 2); ap.rotateOnWorldAxis(V(0, 0, 1), -slope);
    scene.add(ap);
  }
  L(new THREE.PointLight(0x5b8cff, 0, 3.5, 1.5), 'room2', 1.4).position.set(-3, 1.3, -11);
  { const sm = E.worldBox(E.get('starmap_panel')), c = sm.getCenter(V());
    const a = L(new THREE.RectAreaLight(0x8fb0ff, 0, sm.max.z - sm.min.z, sm.max.y - sm.min.y), 'room2', 1.6);
    a.position.set(sm.max.x + 0.05, c.y, c.z); a.lookAt(c.x + 3, c.y - 0.6, c.z);
    const cb = E.worldBox(E.get('console_base')), cc = cb.getCenter(V());
    const lamp = L(new THREE.SpotLight(0xffd9a8, 0, 3, 0.55, 0.6, 1.5), 'room2', 3.2);
    lamp.position.set(cc.x + 0.25, 2.1, cc.z); lamp.target.position.set(cc.x, cb.max.y, cc.z);
    lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.bias = -0.0008; lamp.shadow.radius = 4; }
  L(new THREE.PointLight(0x9fb4ff, 0, 4, 1.5), 'room2', 0.8).position.set(-5.3, 1.7, -11);

  // ---------- 6. Times Square set (indoors on the ground floor: painted walls + ceiling) ----------
  // a wall segment shows its own slice of one mural, so the picture runs on across door openings
  const mural = (tex, wallW, wallH, segW, segH, u0, v0, x, y, z, ry) => {
    const geo = new THREE.PlaneGeometry(segW, segH), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * segW) / wallW, (v0 + uv.getY(i) * segH) / wallH);
    const p = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.06 }), x, y, z);
    p.rotation.y = ry; p.receiveShadow = true; scene.add(p); return p;
  };
  mural(T.murals[0], 5.8, 4, 5.8, 4, 0, 0, 3.1, 2, -13.995, 0);            // north
  mural(T.murals[1], 5.8, 4, 5.8, 4, 0, 0, 5.995, 2, -11.1, -Math.PI / 2); // east
  mural(T.murals[2], 5.8, 4, 5.8, 4, 0, 0, 3.1, 2, -8.205, Math.PI);       // south
  mural(T.murals[3], 5.8, 4, 2.2, 4, 0, 0, 0.205, 2, -9.3, Math.PI / 2);   // west, around the barn doors
  mural(T.murals[3], 5.8, 4, 1.2, 1.6, 2.2, 2.4, 0.205, 3.2, -11.0, Math.PI / 2);
  mural(T.murals[3], 5.8, 4, 2.4, 4, 3.4, 0, 0.205, 2, -12.8, Math.PI / 2);
  { const c = mesh(new THREE.PlaneGeometry(5.8, 5.8), new THREE.MeshStandardMaterial({ map: T.muralCeil, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.muralCeil, emissiveIntensity: 0.18 }), 3.1, 3.995, -11.1);
    c.rotation.x = Math.PI / 2; scene.add(c); }
  { const sk = () => {}; // (outdoor skyline removed: this is an indoor set)
    // street signs on the corner lamp
    const sgn = (txt) => canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#2f6b4f'; g.beginPath(); g.roundRect(0, 0, w, h, 14); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#fff'; g.font = 'bold 64px "Google Sans", Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 4); }).tex;
    const s1 = mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshStandardMaterial({ map: sgn('Broadway'), side: THREE.DoubleSide }), 5.5, 2.1, -8.7); s1.rotation.y = Math.PI / 2; scene.add(s1);
    const s2 = mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshStandardMaterial({ map: sgn('W 43 St'), side: THREE.DoubleSide }), 5.5, 1.85, -8.7); scene.add(s2);
  }
  [[0.7, -13.5], [5.5, -13.5], [5.5, -8.7]].forEach(([x, z]) => {
    const lamp = new THREE.Group(); lamp.position.set(x, 0, z);
    lamp.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.4, 16), M.feltSageDeep, 0, 1.2, 0));
    lamp.add(mesh(new THREE.SphereGeometry(0.2, 20, 14), std({ color: 0xFFC9C6, emissive: 0xFB877E, emissiveIntensity: 0.6, roughness: 0.9 }), 0, 2.55, 0));
    
    add(lamp);
    L(new THREE.PointLight(0xffcf9f, 0, 6, 1.6), 'exit', 3.4).position.set(x, 2.45, z);
  });
  { const a2 = L(new THREE.RectAreaLight(0xf2f5ff, 0, 5.2, 5.2), 'exit', 1.5); a2.position.set(3.1, 3.97, -11.1); a2.lookAt(3.1, 0, -11.1); }
  L(new THREE.HemisphereLight(0xdfe8f5, 0xd8cfc0, 0), 'exit', 0.45);
  swag(V(0.4, 0, -8.4), V(5.8, 0, -8.4), 3.4, 0.35, 1.8);
  swag(V(0.4, 0, -13.8), V(5.8, 0, -13.8), 3.4, 0.35, 1.8);
  // snow falling + stars overhead
  const snowN = 900, snowPos = new Float32Array(snowN * 3);
  for (let i = 0; i < snowN; i++) { snowPos[i * 3] = R(0.2, 6); snowPos[i * 3 + 1] = R(0, 3.9); snowPos[i * 3 + 2] = R(-14, -8.2); }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: T.dot, size: 0.06, transparent: true, depthWrite: false, color: 0xffffff, fog: false }));
  scene.add(snow);
  // all fairy bulbs as one instanced mesh
  const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
  const baseCols = [];
  bulbs.forEach((b, i) => {
    bulbMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(b.p.x, b.p.y, b.p.z));
    const c = new THREE.Color(b.c).multiplyScalar(1.6); baseCols.push(c); bulbMesh.setColorAt(i, c);
  });
  scene.add(bulbMesh);
  // a few coloured fills so the bulbs actually tint the walls
  const pomMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8), M.feltCream, poms.length);
  poms.forEach((q, i) => { pomMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(q.p.x, q.p.y, q.p.z)); pomMesh.setColorAt(i, new THREE.Color(q.c)); });
  add(pomMesh);

  // every Rhino mesh casts/receives shadows (glass doesn't)
  scene.traverse((m) => { if (m.isMesh && !(m.material?.isMeshBasicMaterial)) { m.castShadow = !m.material?.transparent; m.receiveShadow = true; } });
  // Times Square seen through the glass entrance doors
  { const bd = canvasTex(1536, 1024, (g, w, h) => timesSquare(g, w, h, { seed: 9 })).tex;
    const p = mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ map: bd, fog: false }), 0, 1.7, 1.8); p.rotation.y = Math.PI; scene.add(p); }

  // felt fibres on the characters and other soft-toy pieces built from primitives
  { const fiber = SFfelt(); scene.traverse((m) => {
      const mt = m.isMesh && m.material;
      if (mt && mt.sheen > 0 && !mt.normalMap && m.geometry.attributes.uv) { mt.normalMap = fiber; mt.normalScale = new THREE.Vector2(0.45, 0.45); mt.needsUpdate = true; }
    }); }

  // ---------- indirect light: capture each room as it really looks, use it for ambient + reflections ----------
  const envs = {}, levelsFor = { room1: { room1: 1, room2: 1, exit: 0.3 }, room2: { room1: 0.04, room2: 1, exit: 0 }, exit: { room1: 0.35, room2: 1, exit: 1 } };
  { const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(0.05, 60, cubeRT); scene.add(cubeCam);
    const centre = (n, fallback) => { const o = E.named[n]; return o ? E.worldCenter(o).setY(1.5) : fallback; };
    const spots = { room1: centre('room1_floor', V(0, 1.5, -4)), room2: centre('room2_floor', V(-3, 1.5, -11)), exit: centre('exit_floor', V(3, 1.5, -11)) };
    const saved = scene.environment, hemiI = hemi.intensity;
    for (const z of ['room1', 'room2', 'exit']) {
      for (const k of Object.keys(groups)) for (const l of groups[k]) l.intensity = l.userData.base * levelsFor[z][k];
      hemi.intensity = z === 'room2' ? 0.01 : 0.16;
      cubeCam.position.copy(spots[z]); cubeCam.update(renderer, scene);
      envs[z] = pmrem.fromCubemap(cubeRT.texture).texture;
    }
    scene.remove(cubeCam); cubeRT.dispose(); hemi.intensity = hemiI;
    scene.environment = envs.room1 || saved;
  }
  const ENV_I = { room1: 0.5, room2: 1.2, exit: 0.5 };
  const FOG = { room1: [0xEEF3F1, 0.012], room2: [0x110E1E, 0.05], exit: [0xDFE4EA, 0.026] };
  const fogC = new THREE.Color();
  let sunT = 0;

  // ---------- per-frame ----------
  const level = { room1: 1, room2: 1, exit: 0.3 };
  let tw = 0, t = 0;
  const tmpC = new THREE.Color();
  return {
    update(dt, zone) {
      t += dt;
      const target = { room1: zone === 'room2' ? 0.04 : zone === 'exit' ? 0.35 : 1, room2: 1, exit: zone === 'exit' || (E.game?.step ?? 0) >= 7 ? 1 : zone === 'room2' ? 0 : 0.3 };
      for (const k of Object.keys(level)) {
        level[k] += (target[k] - level[k]) * Math.min(1, dt * 3);
        for (const l of groups[k]) l.intensity = l.userData.base * level[k];
      }
      hemi.intensity = 0.16 * Math.max(level.room1, level.exit * 1.2) + 0.01;
      birds.forEach((q) => {
        const k = t * 0.35 + q.phase;
        q.b.position.set(q.base.x + Math.sin(k) * 0.15, q.base.y + Math.sin(k * 2.1) * 0.05, q.base.z + Math.cos(k) * 0.1);
        q.b.rotation.y = -k * 0.25; q.thread.position.x = q.b.position.x; q.thread.position.z = q.b.position.z;
        const flap = Math.sin(t * 1.6 + q.phase) * 0.25; q.wl.rotation.x = -flap; q.wr.rotation.x = flap;
      });
      stars.forEach((st, i) => { st.rotation.y = t * 0.3 + i; });
      // fire flicker
      fire.intensity = fire.userData.base * level.room1 * (0.8 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3) + 0.1 * Math.random());
      flames.forEach((f, i) => { f.scale.y = 0.85 + 0.25 * Math.abs(Math.sin(t * (6 + i * 1.7) + i)); f.scale.x = 0.9 + 0.1 * Math.sin(t * 9 + i); });
      // fairy light twinkle
      tw += dt;
      if (tw > 0.12) {
        tw = 0;
        for (let k = 0; k < 12; k++) { const i = Math.floor(Math.random() * bulbs.length); tmpC.copy(baseCols[i]).multiplyScalar(Math.random() < 0.5 ? 0.35 : 1); bulbMesh.setColorAt(i, tmpC); }
        bulbMesh.instanceColor.needsUpdate = true;
      }
      // snow
      const p = snowGeo.attributes.position;
      for (let i = 0; i < snowN; i++) {
        let y = p.getY(i) - dt * (0.5 + (i % 7) * 0.06);
        if (y < 0) y = 3.9;
        p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.08);
      }
      p.needsUpdate = true;
      // each room's own light and air: captured environment, haze colour and density
      if (envs[zone] && scene.environment !== envs[zone]) scene.environment = envs[zone];
      scene.environmentIntensity += (ENV_I[zone] - scene.environmentIntensity) * Math.min(1, dt * 3);
      const [fc, fd] = FOG[zone];
      scene.fog.color.lerp(fogC.set(fc), Math.min(1, dt * 2));
      scene.fog.density += (fd - scene.fog.density) * Math.min(1, dt * 2);
      // window sun shadows are refreshed a few times a second (enough for Sam walking through)
      sunT += dt; if (sunT > 0.25 && zone === 'room1') { sunT = 0; sunSpots.forEach((s) => { s.shadow.needsUpdate = true; }); }
    },
  };
}
