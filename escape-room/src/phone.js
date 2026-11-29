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

export function makePhone({ lockMat, feedMat, frameColor = 0xB9D1C5, backColor = 0xDCE9E2 } = {}) {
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
const Y = new THREE.Vector3(0, 1, 0);
const v = (x, y, z) => new THREE.Vector3(x, y, z);
function limb(a, b, r, mat) {
  const d = b.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 6, 14), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  return m;
}
function blob(p, s, mat, rz = 0) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.position.copy(p); m.scale.set(...s); m.rotation.z = rz; return m; }
function forearm(g, a, dir, mats) {
  dir.normalize();
  g.add(limb(a, a.clone().addScaledVector(dir, 0.32), 0.022, mats.skin));
  const s0 = a.clone().addScaledVector(dir, 0.075), s1 = a.clone().addScaledVector(dir, 0.45);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, s1.distanceTo(s0), 20, 1, true), mats.sleeve);
  sleeve.position.copy(s0).add(s1).multiplyScalar(0.5); sleeve.quaternion.setFromUnitVectors(Y, dir); g.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.009, 10, 24), mats.cuff);
  cuff.position.copy(s0); cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); g.add(cuff);
}

export function handMaterials() {
  const felt = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xffe6dd), sheenRoughness: 0.6 });
  return { skin: new THREE.MeshStandardMaterial({ color: 0xF2C7A8, roughness: 0.65 }), sleeve: felt(0xF6A593), cuff: felt(0xF5F2EB) };
}

// one hand holding the phone upright: thumb up the right edge, fingertips curling round the left edge
export function portraitHand(mats) {
  const g = new THREE.Group(), S = mats.skin;
  g.add(blob(v(0.03, -0.052, -0.024), [0.043, 0.05, 0.019], S, -0.35));
  g.add(limb(v(0.052, -0.08, -0.008), v(0.042, -0.048, 0.004), 0.0098, S));
  g.add(limb(v(0.042, -0.048, 0.004), v(0.0345, -0.024, 0.0086), 0.0086, S));
  [[-0.004, 0.0078], [-0.026, 0.0082], [-0.047, 0.0079], [-0.066, 0.0071]].forEach(([y, r]) => {
    g.add(limb(v(0.024, y - 0.005, -0.017), v(-0.03, y, -0.013), r, S));
    g.add(limb(v(-0.034, y, -0.011), v(-0.0405, y + 0.002, 0.0028), r * 0.95, S));
  });
  forearm(g, v(0.05, -0.088, -0.03), v(0.55, -0.75, -0.37), mats);
  return g;
}

// sideways (landscape) grip on one end; s = -1 → right hand on the phone's bottom end, +1 → left hand on the top end
export function landscapeHand(mats, s) {
  const g = new THREE.Group(), S = mats.skin;
  g.add(blob(v(-0.004, s * 0.087, -0.017), [0.031, 0.022, 0.016], S));
  g.add(limb(v(-0.048, s * 0.094, -0.012), v(-0.041, s * 0.077, 0.002), 0.0092, S));
  g.add(limb(v(-0.041, s * 0.077, 0.002), v(-0.0342, s * 0.067, 0.0082), 0.008, S));
  g.add(limb(v(0.028, s * 0.1, -0.014), v(0.0405, s * 0.08, -0.004), 0.0078, S));
  g.add(limb(v(0.0405, s * 0.08, -0.004), v(0.0398, s * 0.063, 0.0008), 0.0071, S));
  [0.022, 0.006, -0.01].forEach((x) => g.add(limb(v(x, s * 0.074, -0.014), v(x + 0.003, s * 0.036, -0.0115), 0.0068, S)));
  forearm(g, v(-0.022, s * 0.1, -0.034), v(-0.85, s * 0.3, -0.43), mats);
  return g;
}
