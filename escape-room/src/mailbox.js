// Felt mailboxes (the classic arched kind): snow-white felt tunnel with thick stitched piping, a door
// hinged at the bottom with a latch strap, a felt flag, an appliqué envelope on the door, on a navy post.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { feltNormal } from './surface.js';

const SNOW_FELT = 0xEEF3EF;
const UP = new THREE.Vector3(0, 1, 0);

function felt(color, repeat = 7) {
  const n = feltNormal().clone(); n.repeat.set(repeat, repeat); n.needsUpdate = true;
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xffffff).lerp(new THREE.Color(color), 0.3), sheenRoughness: 0.55,
    normalMap: n, normalScale: new THREE.Vector2(0.55, 0.55),
  });
}

// arch outline (flat bottom, straight sides, half-round top), optionally inset
function archShape(r, hR, inset = 0) {
  const s = new THREE.Shape(), R = r - inset, b = inset, h = hR;
  s.moveTo(-R, b); s.lineTo(R, b); s.lineTo(R, h); s.absarc(0, h, R, 0, Math.PI, false); s.lineTo(-R, b);
  return s;
}
// evenly spaced points around the arch outline (closed loop), at z
function archLoop(r, hR, inset, z, step = 0.012) {
  const R = r - inset, b = inset, h = hR, pts = [];
  const seg = (a, c) => { const n = Math.max(1, Math.round(a.distanceTo(c) / step)); for (let i = 0; i < n; i++) pts.push(a.clone().lerp(c, i / n)); };
  seg(new THREE.Vector3(-R, b, z), new THREE.Vector3(R, b, z));
  seg(new THREE.Vector3(R, b, z), new THREE.Vector3(R, h, z));
  const na = Math.max(8, Math.round((Math.PI * R) / step));
  for (let i = 0; i < na; i++) { const a = (i / na) * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * R, h + Math.sin(a) * R, z)); }
  seg(new THREE.Vector3(-R, h, z), new THREE.Vector3(-R, b, z));
  return pts;
}
function piping(pts, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(64, pts.length * 2), radius, 10, true), mat);
}
// running stitches along a closed path (short dashes with gaps)
function stitches(pts, mat, { len = 0.011, gap = 0.009, r = 0.0018, offset = new THREE.Vector3() } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const L = curve.getLength(), n = Math.floor(L / (len + gap));
  const geo = new THREE.CapsuleGeometry(r, len, 3, 6);
  const im = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) {
    const u = (i * (len + gap) + len / 2) / L;
    const p = curve.getPointAt(u).add(offset), t = curve.getTangentAt(u);
    q.setFromUnitVectors(UP, t); m.compose(p, q, sc); im.setMatrixAt(i, m);
  }
  return im;
}
const rrShape = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
const loopOf = (shape, z, n = 90) => shape.getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, z));
function heartShape(s) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.5 * s);
  h.bezierCurveTo(0.55 * s, -0.05 * s, 0.6 * s, 0.45 * s, 0.25 * s, 0.5 * s);
  h.bezierCurveTo(0.08 * s, 0.52 * s, 0, 0.38 * s, 0, 0.3 * s);
  h.bezierCurveTo(0, 0.38 * s, -0.08 * s, 0.52 * s, -0.25 * s, 0.5 * s);
  h.bezierCurveTo(-0.6 * s, 0.45 * s, -0.55 * s, -0.05 * s, 0, -0.5 * s);
  return h;
}

// An original heavy slab-serif "M" (100 × 80 design grid), as a closed outline
const M_PTS = [[0, 0], [34, 0], [34, 10], [27, 10], [27, 50], [44, 15], [56, 15], [73, 50], [73, 10], [66, 10], [66, 0], [100, 0], [100, 10], [92, 10],
  [92, 70], [100, 70], [100, 80], [69, 80], [50, 40], [31, 80], [0, 80], [0, 70], [8, 70], [8, 10], [0, 10]];
function mOutline(size) { // centred, in metres; size = width
  const k = size / 100;
  return M_PTS.map(([x, y]) => new THREE.Vector2((x - 50) * k, (y - 40) * k));
}
// offset a closed polygon outward (d > 0) or inward (d < 0), mitred corners (clamped)
function offsetPoly(pts, d) {
  const n = pts.length; let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a.x * b.y - b.x * a.y; }
  const sgn = area > 0 ? 1 : -1; // CCW: outward normal of edge (dx, dy) is (dy, -dx)
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const e1 = p.clone().sub(a).normalize(), e2 = b.clone().sub(p).normalize();
    const n1 = new THREE.Vector2(e1.y, -e1.x).multiplyScalar(sgn), n2 = new THREE.Vector2(e2.y, -e2.x).multiplyScalar(sgn);
    const bis = n1.clone().add(n2); const len = bis.length() || 1; bis.divideScalar(len);
    const m = Math.min(3, 1 / Math.max(0.2, bis.dot(n1)));
    return p.clone().addScaledVector(bis, d * m);
  });
}
// points along a polygon's straight edges (so stitches follow it closely), at z
function densePoly(pts, z, step = 0.004) {
  const out = [];
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.round(a.distanceTo(b) / step)); for (let k = 0; k < n; k++) { const p = a.clone().lerp(b, k / n); out.push(new THREE.Vector3(p.x, p.y, z)); } });
  return out;
}
// running stitches that follow a path closely (no smoothing; short straight dashes)
function polyStitches(pts, mat, { len = 0.008, gap = 0.006, r = 0.0014 } = {}) {
  const segs = []; let L = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = a.distanceTo(b); segs.push([a, b, L, l]); L += l; }
  const n = Math.floor(L / (len + gap)), im = new THREE.InstancedMesh(new THREE.CapsuleGeometry(r, len, 3, 6), mat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1); let si = 0;
  for (let i = 0; i < n; i++) {
    const at = i * (len + gap) + len / 2; while (si < segs.length - 1 && segs[si][2] + segs[si][3] < at) si++;
    const [a, b, s0, l] = segs[si], p = a.clone().lerp(b, Math.min(1, (at - s0) / l)), t = b.clone().sub(a).normalize();
    q.setFromUnitVectors(UP, t); m4.compose(p, q, one); im.setMatrixAt(i, m4);
  }
  return im;
}
// Outline of a thick round-capped, round-joined stroke along a polyline (metres), traced from a raster
// so overlapping strokes become one smooth shape.
function strokeOutline(path, lw, res = 0.0007) {
  const pad = lw, xs = path.map((p) => p.x), ys = path.map((p) => p.y);
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, W = Math.ceil((Math.max(...xs) + pad - x0) / res), H = Math.ceil((Math.max(...ys) + pad - y0) / res);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.lineWidth = lw / res; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#000';
  g.beginPath(); path.forEach((p, i) => { const X = (p.x - x0) / res, Y = H - (p.y - y0) / res; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke();
  const a = g.getImageData(0, 0, W, H).data, on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[(y * W + x) * 4 + 3] > 127;
  // Moore-neighbour boundary trace (clockwise on screen) from the top-left-most filled pixel
  let sx = -1, sy = -1; outer: for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) { sx = x; sy = y; break outer; }
  const D = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const idx = (dx, dy) => D.findIndex(([a, b]) => a === dx && b === dy);
  const pts = []; let x = sx, y = sy, back = 0, guard = 0; // the pixel to the west of the start is empty
  while (guard++ < 400000) {
    pts.push([x, y]);
    let moved = false;
    for (let n = 1; n <= 8; n++) {
      const k = (back + n) % 8, nx = x + D[k][0], ny = y + D[k][1];
      if (on(nx, ny)) {
        const kp = (back + n - 1) % 8, bx = x + D[kp][0], by = y + D[kp][1];
        x = nx; y = ny; back = idx(bx - x, by - y); moved = true; break;
      }
    }
    if (!moved || (x === sx && y === sy && pts.length > 2)) break;
  }
  // smooth + thin out, back to metres
  const n = pts.length, K = 6, out = [];
  for (let i = 0; i < n; i += 3) {
    let mx = 0, my = 0; for (let d = -K; d <= K; d++) { const q = pts[(i + d + n) % n]; mx += q[0]; my += q[1]; }
    out.push(new THREE.Vector2(x0 + (mx / (2 * K + 1)) * res, y0 + (H - my / (2 * K + 1)) * res));
  }
  return out;
}
// rounded sans-serif M, patchwork: each of its four strokes is its own felt piece in a kit colour,
// sewn on in layers (diagonals over the stems), each stitched round; one smooth white felt backing behind.
const R = 0xFB877E, N = 0x202132, G = 0x63A177, P = 0xFFA2A3; // Pastel Red, Obsidian Navy, Soft Green, red-stripe pink
// colours per box along the stroke order (left stem, left diagonal, right diagonal, right stem);
// red and pink never touch, so neighbouring pieces always contrast
const M_COLOURS = [[R, N, P, G], [G, R, N, P], [N, P, G, R]];
function feltM(size, colours, backing, thread) {
  const g = new THREE.Group(), w = size / 2, h = size * 0.38, t = size * 0.2, sx = w - t / 2;
  const P = [new THREE.Vector2(-sx, -h), new THREE.Vector2(-sx, h), new THREE.Vector2(0, -h * 0.12), new THREE.Vector2(sx, h), new THREE.Vector2(sx, -h)];
  const back = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(strokeOutline(P, t + 0.024)), { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 2 }), backing);
  g.add(back);
  // [from, to, layer, colour index]: stems at the bottom, each diagonal on its own layer so nothing overlaps flush
  const pieces = [[P[0], P[1], 0, 0], [P[4], P[3], 0, 3], [P[1], P[2], 1, 1], [P[2], P[3], 2, 2]];
  pieces.forEach(([a, b, layer, ci]) => {
    const z = 0.006 + layer * 0.0065;
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(strokeOutline([a, b], t)), { depth: 0.009, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.0045, bevelSegments: 4 }), colours[ci]);
    m.position.z = z; g.add(m);
    g.add(polyStitches(strokeOutline([a, b], t - 0.017).map((p) => new THREE.Vector3(p.x, p.y, z + 0.0195)), thread));
  });
  return g;
}

/**
 * Build one felt mailbox. Returns { root, doorPivot, door, mouth }:
 *  - door: the clickable door group (rotate doorPivot.rotation.x up to ~1.2 to drop it open toward +z)
 *  - mouth: world-space point just inside the opening (letters fly out from here)
 */
export function feltMailbox({ x, z, front, accent, accentLight, number, width = 0.66, length = 0.62, y0 = 0.9, post = 0x202132, emblem = null }) {
  const root = new THREE.Group(); root.position.set(x, 0, z);
  const r = width / 2, hR = 0.3, doorT = 0.024, zF = front - z; // body-local z of the front face
  const body = felt(SNOW_FELT), acc = felt(accent, 5), accL = felt(accentLight, 5), white = felt(0xFAFCFB, 4);
  const thread = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.7 });
  const threadA = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.7 });
  const wood = new THREE.MeshStandardMaterial({ color: post, roughness: 0.62 });

  // post + mounting board + number plate
  const p = new THREE.Mesh(new RoundedBoxGeometry(0.095, y0 - 0.03, 0.095, 3, 0.012), wood); p.position.set(0, (y0 - 0.03) / 2, zF - length * 0.5); root.add(p);
  const board = new THREE.Mesh(new RoundedBoxGeometry(width * 0.62, 0.03, length * 0.86, 2, 0.008), wood); board.position.set(0, y0 - 0.015, zF - length * 0.5); root.add(board);
  const plate = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#F4F9F7'; g.beginPath(); g.roundRect(6, 6, 116, 116, 22); g.fill(); g.fillStyle = '#110E1E'; g.font = '700 84px "Google Sans", Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(number), 64, 70); return c; })());
  plate.colorSpace = THREE.SRGBColorSpace;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 }));
  pl.position.set(0, y0 * 0.62, zF - length * 0.5 + 0.0485); root.add(pl);

  const box = new THREE.Group(); box.position.set(0, y0, 0); root.add(box);
  // body: a felt shell (open at the front), with a back cap
  const zBack = zF - length, bodyLen = length - doorT;
  const shell = new THREE.Shape(archShape(r, hR).getPoints(48)); shell.holes.push(new THREE.Path(archShape(r, hR, 0.026).getPoints(48)));
  const bodyGeo = new THREE.ExtrudeGeometry(shell, { depth: bodyLen, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 40 });
  const bm = new THREE.Mesh(bodyGeo, body); bm.position.z = zBack; box.add(bm);
  const cap = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(r, hR), { depth: 0.02, bevelEnabled: false, curveSegments: 40 }), body); cap.position.z = zBack; box.add(cap);
  // inside: a slightly darker felt lining so the open mouth reads as hollow
  const lining = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(r, hR, 0.027), { depth: 0.004, bevelEnabled: false, curveSegments: 40 }), felt(0xC9D3CD)); lining.position.z = zBack + 0.021; box.add(lining);
  // back piping + its stitches, and a stitched seam where the shell meets the cap
  box.add(piping(archLoop(r + 0.004, hR, 0, zBack + 0.004), 0.017, acc));
  box.add(stitches(archLoop(r + 0.004, hR, 0, zBack + 0.004), thread, { offset: new THREE.Vector3(0, 0, -0.016) }));

  // door: same arch, hinged along its bottom front edge
  const doorPivot = new THREE.Group(); doorPivot.position.set(0, 0, zF - doorT); box.add(doorPivot);
  const door = new THREE.Group(); doorPivot.add(door);
  const dm = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(r - 0.002, hR), { depth: doorT - 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 40 }), body);
  door.add(dm);
  const zDF = doorT; // door front face (door-local)
  door.add(piping(archLoop(r + 0.004, hR, 0, zDF - 0.004), 0.019, acc));
  door.add(stitches(archLoop(r + 0.004, hR, 0, zDF - 0.004), thread, { offset: new THREE.Vector3(0, 0, 0.018) }));
  door.add(stitches(archLoop(r, hR, 0.04, zDF + 0.0015), threadA, { len: 0.012, gap: 0.01, r: 0.0016 }));
  // latch strap over the top
  const tabF = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.105, 0.016, 3, 0.007), white); tabF.position.set(0, hR + r - 0.04, zDF + 0.01); door.add(tabF);
  const tabT = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.016, 0.07, 3, 0.007), white); tabT.position.set(0, hR + r + 0.004, zDF - 0.02); door.add(tabT);
  door.add(stitches(loopOf(rrShape(0.056, 0.084, 0.012), 0).map((v) => v.add(new THREE.Vector3(0, hR + r - 0.042, zDF + 0.0185))), threadA, { len: 0.008, gap: 0.006, r: 0.0013 }));
  // appliqué: a puffy felt slab-serif M on a white felt backing, stitched (or the team's own artwork if given)
  const ap = new THREE.Group(); ap.position.set(0, hR * 0.98, zDF + 0.002); door.add(ap);
  if (emblem) {
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9 })); em.position.z = 0.006; ap.add(em);
    new THREE.TextureLoader().load(emblem, (t) => { t.colorSpace = THREE.SRGBColorSpace; em.material.map = t; em.material.needsUpdate = true; });
  } else {
    const cols = M_COLOURS[(number - 1) % 3].map((c) => felt(c, 5));
    ap.add(feltM(width * 0.5, cols, white, thread));
  }

  // flag on the right side, close to the opening: tall felt post with a big paddle reaching back
  const flag = new THREE.Group(); flag.position.set(r + 0.02, 0.08, zF - 0.11); flag.rotation.y = -0.75; box.add(flag); // turned out toward you
  const pole = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.44, 0.032, 2, 0.008), acc); pole.position.y = 0.17; flag.add(pole);
  const pad = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(0.2, 0.13, 0.03), { depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }), acc);
  pad.rotation.y = Math.PI / 2; pad.position.set(-0.009, 0.33, -0.085); flag.add(pad);
  const ps = stitches(loopOf(rrShape(0.17, 0.1, 0.018), 0.024), thread, { len: 0.009, gap: 0.007, r: 0.0016 }); ps.rotation.y = Math.PI / 2; ps.position.set(-0.009, 0.33, -0.085); flag.add(ps);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const mouth = new THREE.Vector3(x, y0 + hR * 0.7, front - 0.12);
  return { root, doorPivot, door, flag, mouth };
}
