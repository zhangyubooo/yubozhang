// The phone you carry: a generic modern handset (sage aluminium, black glass front), plus the hands
// that hold it. Built procedurally in metres, centred on the phone, screen facing +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PH = { w: 0.074, h: 0.162, d: 0.0086, r: 0.0115 };
export const SCR = { w: PH.w - 0.0034, h: PH.h - 0.0034, r: 0.0098 };
export const SCREEN_ASPECT = SCR.h / SCR.w; // used landscape for the camera feed

export function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2, P = Math.PI;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -P / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, P / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, P / 2, P);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, P, P * 1.5);
  return s;
}
// rounded screen with UVs from a function of the local (x, y)
function screenGeo(uv) {
  const g = new THREE.ShapeGeometry(rrShape(SCR.w, SCR.h, SCR.r), 10);
  const p = g.attributes.position, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const [u, v] = uv(p.getX(i), p.getY(i)); a[i * 2] = u; a[i * 2 + 1] = v; }
  g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  return g;
}

export function makePhone({ lockMat, feedMat, frameColor = 0xD5DBDF, backColor = 0xF4F9F7 } = {}) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.75, roughness: 0.32 });
  const back = new THREE.MeshPhysicalMaterial({ color: backColor, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x060607, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151719, roughness: 0.25, metalness: 0.3 });

  const bev = 0.0016;
  const body = new THREE.ExtrudeGeometry(rrShape(PH.w - bev * 2, PH.h - bev * 2, PH.r - bev),
    { depth: PH.d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 14 });
  body.translate(0, 0, -(PH.d - bev * 2) / 2);
  g.add(new THREE.Mesh(body, [back, frame]));
  // black glass front
  const front = new THREE.Mesh(new THREE.ShapeGeometry(rrShape(PH.w - 0.0006, PH.h - 0.0006, PH.r - 0.0003), 14), glass);
  front.position.z = PH.d / 2 + 0.0001; g.add(front);
  // screens: portrait lock screen, and the landscape camera feed (image "up" = phone +x when held sideways)
  const zS = PH.d / 2 + 0.0004;
  const lock = new THREE.Mesh(screenGeo((x, y) => [(x + SCR.w / 2) / SCR.w, (y + SCR.h / 2) / SCR.h]), lockMat);
  const feed = new THREE.Mesh(screenGeo((x, y) => [(SCR.h / 2 - y) / SCR.h, (x + SCR.w / 2) / SCR.w]), feedMat);
  lock.position.z = feed.position.z = zS; feed.visible = false;
  g.add(lock, feed);
  // front camera punch-hole
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.0021, 20), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.position.set(0, SCR.h / 2 - 0.0062, zS + 0.0002); g.add(hole);
  // side keys on the right edge
  const key = (y, len) => { const k = new THREE.Mesh(new RoundedBoxGeometry(0.0016, len, 0.0034, 2, 0.0006), frame); k.position.set(PH.w / 2 + 0.0004, y, 0); g.add(k); };
  key(0.036, 0.012); key(0.012, 0.024);
  // rear camera island (small rounded square, two lenses)
  const isl = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.026, 0.002, 3, 0.006), frame);
  isl.position.set(-0.019, 0.059, -PH.d / 2 - 0.0006); g.add(isl);
  [[-0.0245, 0.0645], [-0.0135, 0.0535]].forEach(([x, y]) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.0012, 24), dark);
    ring.rotation.x = Math.PI / 2; ring.position.set(x, y, -PH.d / 2 - 0.0019); g.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0031, 24), new THREE.MeshPhysicalMaterial({ color: 0x0a0d18, roughness: 0.05, clearcoat: 1 }));
    lens.rotation.y = Math.PI; lens.position.set(x, y, -PH.d / 2 - 0.0026); g.add(lens);
  });
  return { group: g, lock, feed };
}

// ---------- hands ----------
// An articulated hand: shaped palm, three-segment fingers with knuckles and nails, a thumb with its
// muscle pad, tapered wrist/forearm and a felt sleeve. Local frame (right hand): wrist at the origin,
// fingers along +y, palm facing +z, thumb on +x. Each joint is a group you can rotate (pose()).
const Y = new THREE.Vector3(0, 1, 0);

export function handMaterials() {
  const felt = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xffe6dd), sheenRoughness: 0.6 });
  return {
    skin: new THREE.MeshPhysicalMaterial({ color: 0xF0C3A2, roughness: 0.52, sheen: 0.5, sheenColor: new THREE.Color(0xffc9b0), sheenRoughness: 0.4, emissive: 0x2a0e04, emissiveIntensity: 0.35 }),
    crease: new THREE.MeshStandardMaterial({ color: 0xE3A98A, roughness: 0.6 }),
    nail: new THREE.MeshPhysicalMaterial({ color: 0xF7D9CC, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15 }),
    sleeve: felt(0xFB877E), cuff: felt(0xF4F9F7),
  };
}

// tapered capsule from y=0 (radius r0) to y=len (radius r1), slightly flattened front-to-back
function segGeo(len, r0, r1, flat = 0.86) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.cos(a)), r0 * Math.sin(a))); }
  for (let i = 1; i <= 4; i++) { const t = i / 5; pts.push(new THREE.Vector2(r0 + (r1 - r0) * t + Math.sin(t * Math.PI) * 0.0007, len * t)); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), len + r1 * Math.sin(a))); }
  const g = new THREE.LatheGeometry(pts, 18);
  g.scale(1, 1, flat);
  return g;
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const ellip = (mat, s, p, r = [0, 0, 0]) => { const m = mesh(new THREE.SphereGeometry(1, 24, 18), mat, ...p); m.scale.set(...s); m.rotation.set(...r); return m; };

const FINGERS = [ // name, knuckle x, knuckle y, [proximal, middle, distal] lengths, base radius
  ['index', 0.0295, 0.0925, [0.043, 0.025, 0.020], 0.0089],
  ['middle', 0.0098, 0.0965, [0.047, 0.029, 0.022], 0.0092],
  ['ring', -0.0098, 0.0935, [0.044, 0.027, 0.021], 0.0087],
  ['pinky', -0.0285, 0.085, [0.034, 0.020, 0.018], 0.0076],
];

export function makeHand(mats) {
  const root = new THREE.Group();
  const S = mats.skin;
  // palm: rounded slab, narrower at the wrist, knuckle line sloping down to the little finger
  const pg = new RoundedBoxGeometry(0.083, 0.1, 0.027, 5, 0.011);
  const pa = pg.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i) + 0.05, z = pa.getZ(i);
    const t = THREE.MathUtils.clamp(y / 0.1, 0, 1);
    x *= 0.8 + 0.2 * Math.sqrt(t);
    if (y > 0.06) y -= 0.011 * THREE.MathUtils.clamp(-x / 0.04, 0, 1) * ((y - 0.06) / 0.04);
    z *= 0.85 + 0.15 * Math.sin(t * Math.PI);
    if (z > 0) z -= 0.0025 * Math.sin(t * Math.PI) * Math.cos((x / 0.042) * Math.PI / 2); // slight hollow of the palm
    pa.setXYZ(i, x, y, z);
  }
  pg.computeVertexNormals();
  const palm = mesh(pg, S); root.add(palm);
  root.add(ellip(S, [0.021, 0.033, 0.0125], [0.021, 0.03, 0.0085], [0, 0, -0.35]));   // thumb pad (thenar)
  root.add(ellip(S, [0.017, 0.036, 0.0105], [-0.025, 0.036, 0.0075], [0, 0, 0.08]));  // heel on the little-finger side
  // wrist + forearm (tapered, oval)
  const fp = [[0.0001, 0.012], [0.024, 0.012], [0.0232, -0.01], [0.0236, -0.04], [0.026, -0.1], [0.0295, -0.18], [0.031, -0.28], [0.0001, -0.28]].map(([r, y]) => new THREE.Vector2(r, y));
  const fg = new THREE.LatheGeometry(fp, 24); fg.scale(1.18, 1, 0.72);
  root.add(mesh(fg, S));
  // sleeve with a rolled cream cuff
  const sl = new THREE.CylinderGeometry(0.041, 0.044, 0.36, 28, 1, true); sl.translate(0, -0.075 - 0.18, 0); sl.scale(1.1, 1, 0.85);
  root.add(mesh(sl, mats.sleeve));
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0115, 12, 32), mats.cuff); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.072; cuff.scale.set(1.1, 0.85, 1); root.add(cuff);
  const fold = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.004, 8, 32), mats.sleeve); fold.rotation.x = Math.PI / 2; fold.position.y = -0.13; fold.scale.set(1.1, 0.85, 1); root.add(fold);

  // fingers: knuckle bump + three jointed segments, nail on the last one
  const segs = []; // [joint, length, r0, r1, isTip] for collision checks
  const chain = (lens, r, nailMat) => {
    const joints = []; let parent = null, rr = r;
    lens.forEach((L, k) => {
      const j = new THREE.Group();
      if (parent) { j.position.y = lens[k - 1]; parent.add(j); }
      const r1 = rr * (k === 2 ? 0.86 : 0.93);
      const sm = mesh(segGeo(L, rr, r1), S); j.add(sm); segs.push({ j, L, r0: rr, r1, tip: k === 2, mesh: sm });
      if (k < 2) { const c = mesh(new THREE.TorusGeometry(r1 * 0.98, 0.0006, 4, 18, Math.PI * 0.7), mats.crease, 0, L, 0); c.rotation.set(Math.PI / 2, 0, Math.PI * 0.15); c.scale.z = 0.86; j.add(c); }
      if (k === 2) { const n = ellip(nailMat, [r1 * 0.78, L * 0.42, r1 * 0.3], [0, L * 0.58, -r1 * 0.74]); j.add(n); }
      joints.push(j); parent = j; rr = r1;
    });
    return joints;
  };
  const fingers = FINGERS.map(([name, x, y, lens, r]) => {
    const base = new THREE.Group(); base.position.set(x, y, 0); root.add(base);
    base.add(ellip(S, [r * 1.05, r * 0.9, r * 0.9], [0, -0.002, -0.006])); // knuckle on the back
    const j = chain(lens, r, mats.nail); base.add(j[0]);
    return { base, j };
  });
  // thumb: set at the side of the palm, angled out and forward
  const tb = new THREE.Group(); tb.position.set(0.031, 0.02, 0.005); root.add(tb);
  tb.rotation.order = 'ZXY';
  const tj = chain([0.044, 0.032, 0.027], 0.0128, mats.nail);
  tb.add(tj[0]);

  const pose = (p) => {
    p.fingers.forEach(([spread, a, b, c], i) => {
      const f = fingers[i]; f.base.rotation.set(0, 0, spread); f.j[0].rotation.x = a; f.j[1].rotation.x = b; f.j[2].rotation.x = c;
    });
    const [tz, tx, ty, a, b, c] = p.thumb;
    tb.rotation.set(tx, ty, tz); tj[0].rotation.x = a; tj[1].rotation.x = b; tj[2].rotation.x = c;
  };
  return { root, pose, palm, segs, fingers, thumb: tj };
}

// Grips, in the phone's local frame (centre of the phone, screen +z, top +y).
// portrait: right hand, phone upright, thumb on the right edge, fingertips curling round the left edge.
// landscape: right hand on the phone's bottom end (which is on your right when it's held sideways);
// the left hand is the same grip mirrored onto the top end.
// A grip = wrist position, the direction the fingers point (f) and the direction the palm faces (n).
// Solved for a 0.88-scale hand against the phone body: no finger enters the phone or covers the
// screen, fingertips rest on the edges (≤ 3 mm), thumb on the bezel, palm just behind.
export const GRIPS = {
  portrait: {
    pos: [0.0468, -0.0849, -0.041], f: [-0.8973, 0.5392, 0.1162], n: [0.3183, 0.2258, 0.9046], 
    pose: { fingers: [[-0.2881, -0.0268, 1.42, 0.9173], [-0.059, 0.5396, 0.7934, 0.1391], [-0.0517, 0.0543, 1.4021, 0.914], [-0.1416, 0.185, 1.1276, 0.7364]], thumb: [-0.7464, 0.9219, -0.3983, 0.1509, 0.1996, 0.15] }, 
  },
  landscape: {
    pos: [-0.0765, -0.1108, -0.0306], f: [0.9512, 0.2284, 0.0464], n: [-0.2506, 1.0036, 0.1623], 
    pose: { fingers: [[0.0778, 0.0363, 0.9248, 0.5907], [-0.2488, 1.6, 0.7317, 0.5406], [-0.3, 0.4458, 0.7158, 0.4616], [-0.3, 0.5451, 0.0135, 0.0014]], thumb: [-0.2762, -0.0292, -1.3356, 0.3216, 0.5803, 0.509] }, 
  },
};

const _m = new THREE.Matrix4();
export function placeHand(hand, g, k = 1) {
  hand.root.scale.setScalar(k); // hand size scales about the wrist; the grip position stays put
  hand.root.position.set(...g.pos);
  const y = new THREE.Vector3(...g.f).normalize();
  const z = new THREE.Vector3(...g.n); z.addScaledVector(y, -z.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  hand.root.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
  hand.pose(g.pose);
}

// one hand holding the phone upright
export function portraitHand(mats, k = 1) {
  const h = makeHand(mats); placeHand(h, GRIPS.portrait, k);
  const g = new THREE.Group(); g.add(h.root); g.userData.hand = h; return g;
}
// sideways grip on one end; s = -1 → right hand on the bottom end, +1 → left hand on the top end (mirror)
export function landscapeHand(mats, s, k = 1) {
  const h = makeHand(mats); placeHand(h, GRIPS.landscape, k);
  const g = new THREE.Group(); g.add(h.root); g.userData.hand = h;
  if (s > 0) g.scale.y = -1; // mirror across the phone's middle → a left hand on the other end
  return g;
}
