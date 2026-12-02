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
  // appliqué: a felt envelope with a heart seal (or the team's own artwork if given)
  const ap = new THREE.Group(); ap.position.set(0, hR * 0.95, zDF + 0.002); door.add(ap);
  if (emblem) {
    const em = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.9 })); em.position.z = 0.006; ap.add(em);
    new THREE.TextureLoader().load(emblem, (t) => { t.colorSpace = THREE.SRGBColorSpace; em.material.map = t; em.material.needsUpdate = true; });
  } else {
    const EW = 0.27, EH = 0.18;
    const env = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(EW, EH, 0.022), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2 }), acc); ap.add(env);
    const flap = new THREE.Shape(); flap.moveTo(-EW / 2 + 0.01, EH / 2 - 0.006); flap.lineTo(EW / 2 - 0.01, EH / 2 - 0.006); flap.lineTo(0, -0.02); flap.closePath();
    const fm = new THREE.Mesh(new THREE.ExtrudeGeometry(flap, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 2 }), accL); fm.position.z = 0.01; ap.add(fm);
    const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape(0.06), { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }), white); heart.position.set(0, -0.012, 0.018); ap.add(heart);
    ap.add(stitches(loopOf(rrShape(EW - 0.026, EH - 0.026, 0.014), 0.0125), thread, { len: 0.009, gap: 0.007, r: 0.0014 }));
  }

  // flag on the right side (felt paddle on a little post), in the box's colour
  const flag = new THREE.Group(); flag.position.set(r + 0.016, 0.13, zF - length * 0.72); box.add(flag);
  const pole = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.3, 0.024, 2, 0.006), acc); pole.position.y = 0.12; flag.add(pole);
  const pad = new THREE.Mesh(new THREE.ExtrudeGeometry(rrShape(0.13, 0.085, 0.02), { depth: 0.014, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), acc);
  pad.rotation.y = Math.PI / 2; pad.position.set(0, 0.25, -0.05); flag.add(pad);
  const ps = stitches(loopOf(rrShape(0.105, 0.06, 0.012), 0.019), thread, { len: 0.008, gap: 0.006, r: 0.0014 }); ps.rotation.y = Math.PI / 2; ps.position.set(0, 0.25, -0.05); flag.add(ps);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const mouth = new THREE.Vector3(x, y0 + hR * 0.7, front - 0.12);
  return { root, doorPivot, door, flag, mouth };
}
