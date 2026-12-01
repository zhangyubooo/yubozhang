// 3D felt-toy characters: Sam, the elves and Santa, built from soft primitives.
// Local +z is "forward". The root sits on the floor.
import * as THREE from 'three';
import { makePhone } from './phone.js';

const felt = (c, sheen = 0xffffff) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.5 });
const skinMat = () => new THREE.MeshStandardMaterial({ color: 0xF2C7A8, roughness: 0.65 });
const solid = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export const LOOKS = { // all in the colour kit: Soft Green, Pastel Red, Obsidian Navy, Snow White
  sam: { body: 0x63A177, trim: 0x4C8A61, hat: 0xFB877E, pom: 0xF4F9F7, shoes: 0xFB877E, hair: 0xB5653F, scale: 1 },
  elfA: { body: 0xF4F9F7, trim: 0xFB877E, hat: 0x63A177, pom: 0xF4F9F7, shoes: 0x63A177, hair: 0x6b4a33, scale: 0.92 },
  elfB: { body: 0x6CB18F, trim: 0x4C8A61, hat: 0xFB877E, pom: 0xF4F9F7, shoes: 0x202132, hair: 0x2f2a26, scale: 0.95 },
  elfC: { body: 0xFB877E, trim: 0xE46A62, hat: 0x63A177, pom: 0xF4F9F7, shoes: 0x63A177, hair: 0xC98A4B, scale: 0.9 },
  elfD: { body: 0x202132, trim: 0x110E1E, hat: 0xFB877E, pom: 0xF4F9F7, shoes: 0xFB877E, hair: 0x7a4b2f, scale: 0.93 },
  visitor: { body: 0xFB877E, trim: 0xE46A62, hat: 0x63A177, pom: 0xF4F9F7, shoes: 0x202132, hair: 0x2f2a26, scale: 1.42, human: true },
  santa: { body: 0xE46A62, trim: 0xF4F9F7, hat: 0xE46A62, pom: 0xF4F9F7, shoes: 0x110E1E, hair: 0xF4F9F7, scale: 1.45, santa: true },
};

function m(geo, mat, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }

function stripes(a, b, n = 8) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, (i * 256) / n, 64, 256 / n + 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export class Character {
  constructor(look = LOOKS.sam) {
    this.look = look;
    const L = look, isSanta = !!L.santa;
    const body = felt(L.body), trim = felt(L.trim), skin = skinMat(), cream = felt(0xF4F9F7), hatF = felt(L.hat);
    const brass = solid(0xD5DBDF, 0.3, 0.85);
    this.root = new THREE.Group();
    this.rig = new THREE.Group(); this.rig.scale.setScalar(L.scale); this.root.add(this.rig);

    // ---- legs: striped stockings, curled shoes with a little bell
    const stock = isSanta ? felt(0x110E1E) : new THREE.MeshPhysicalMaterial({ map: stripes('#F4F9F7', hex(L.hat), 10), roughness: 1, sheen: 1, sheenColor: new THREE.Color(0xffffff), sheenRoughness: 0.5 });
    this.legs = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(0.075 * s, 0.4, 0);
      p.add(m(new THREE.CapsuleGeometry(0.06, 0.22, 8, 16), stock, 0, -0.17, 0));
      const shoe = m(new THREE.SphereGeometry(1, 24, 16), felt(L.shoes), 0, -0.335, 0.045); shoe.scale.set(0.08, 0.058, 0.14); p.add(shoe);
      if (isSanta) {
        const cuff = m(new THREE.TorusGeometry(0.07, 0.025, 10, 24), felt(0xF4F9F7), 0, -0.24, 0); cuff.rotation.x = Math.PI / 2; p.add(cuff);
      } else {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.34, 0.16), new THREE.Vector3(0, -0.32, 0.22), new THREE.Vector3(0, -0.27, 0.24), new THREE.Vector3(0, -0.245, 0.215)]);
        p.add(m(new THREE.TubeGeometry(curve, 16, 0.022, 10, false), felt(L.shoes)));
        p.add(m(new THREE.SphereGeometry(0.018, 12, 8), brass, 0, -0.245, 0.21));
        const ank = m(new THREE.TorusGeometry(0.062, 0.016, 8, 20), cream, 0, -0.27, 0); ank.rotation.x = Math.PI / 2; p.add(ank);
      }
      this.rig.add(p); return p;
    });

    // ---- torso: tunic, zig-zag hem, belt with buckle and pouch, buttons
    this.torso = new THREE.Group(); this.torso.position.y = 0.42; this.rig.add(this.torso);
    const bodyR = isSanta ? 0.26 : 0.2;
    this.torso.add(m(new THREE.CapsuleGeometry(bodyR, 0.24, 10, 28), body, 0, 0.22, 0));
    this.torso.add(m(new THREE.CylinderGeometry(bodyR, bodyR + 0.07, 0.16, 32), isSanta ? body : trim, 0, 0.06, 0));
    if (isSanta) { const fur = m(new THREE.TorusGeometry(bodyR + 0.07, 0.035, 10, 36), felt(0xF4F9F7), 0, -0.01, 0); fur.rotation.x = Math.PI / 2; this.torso.add(fur); }
    else {
      for (let k = 0; k < 14; k++) { // felt points around the hem
        const a = (k / 14) * Math.PI * 2;
        const pt = m(new THREE.ConeGeometry(0.045, 0.09, 4), k % 2 ? trim : hatF, Math.sin(a) * (bodyR + 0.06), -0.045, Math.cos(a) * (bodyR + 0.06));
        pt.rotation.set(Math.PI, a, 0); pt.scale.z = 0.35; this.torso.add(pt);
      }
    }
    const belt = m(new THREE.TorusGeometry(bodyR + 0.006, 0.026, 10, 36), solid(0x5b4636, 0.6), 0, 0.2, 0); belt.rotation.x = Math.PI / 2; this.torso.add(belt);
    const buckle = new THREE.Group(); buckle.position.set(0, 0.2, bodyR + 0.025); this.torso.add(buckle);
    [[0, 0.03, 0.09, 0.012], [0, -0.03, 0.09, 0.012], [-0.04, 0, 0.012, 0.072], [0.04, 0, 0.012, 0.072]].forEach(([x, y, w, h]) => buckle.add(m(new THREE.BoxGeometry(w, h, 0.012), brass, x, y, 0)));
    if (!isSanta) {
      const pouch = m(new THREE.SphereGeometry(1, 16, 12), felt(0x7a5a40), (bodyR - 0.02) * 0.8, 0.14, (bodyR - 0.02) * 0.6); pouch.scale.set(0.05, 0.06, 0.03); pouch.rotation.y = 0.8; this.torso.add(pouch);
      [0, 1, 2].forEach((k) => this.torso.add(m(new THREE.SphereGeometry(0.019, 12, 8), hatF, 0, 0.33 - k * 0.055, bodyR + 0.004)));
    }
    // collar
    if (isSanta) { const c = m(new THREE.TorusGeometry(0.13, 0.05, 12, 28), felt(0xF4F9F7), 0, 0.42, 0); c.rotation.x = Math.PI / 2; this.torso.add(c); }
    else for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const petal = m(new THREE.ConeGeometry(0.05, 0.11, 4), k % 2 ? cream : hatF, Math.sin(a) * 0.15, 0.4, Math.cos(a) * 0.15);
      petal.rotation.set(Math.PI - 0.5, a, 0); petal.scale.z = 0.35; this.torso.add(petal);
    }

    // ---- arms: puffed shoulder, tapered upper sleeve, elbow joint, forearm with a turned-back cuff, shaped hand.
    // arms[i] = shoulder (swing), elbows[i] = elbow (bend), hands[i] = wrist (things held go here)
    const lathe = (pts, seg = 22) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const cuffM = isSanta ? felt(0xF4F9F7) : cream;
    const mit = isSanta ? felt(0x110E1E) : L.human ? skin : hatF;
    const seamM = isSanta ? felt(0x2E2F45) : L.human ? skin : trim;
    this.elbows = []; this.hands = [];
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set((bodyR + 0.02) * s, 0.36, 0);
      // shoulder: a soft puffed cap where the sleeve is set in, with a stitched seam ring
      const cap = m(new THREE.SphereGeometry(0.058, 20, 14), body, 0, -0.012, 0); cap.scale.set(1, 0.92, 1); p.add(cap);
      const seam = m(new THREE.TorusGeometry(0.052, 0.0035, 6, 28), trim, 0, -0.03, 0); seam.rotation.x = Math.PI / 2; p.add(seam);
      // upper sleeve: slightly full, tapering to the elbow, with a soft crease
      p.add(m(lathe([[0.0465, -0.118], [0.0475, -0.1], [0.051, -0.07], [0.0545, -0.04], [0.0548, -0.02], [0.052, 0]]), body));
      const crease = m(new THREE.TorusGeometry(0.0505, 0.0022, 5, 26, Math.PI * 1.2), trim, 0, -0.072, 0); crease.rotation.set(Math.PI / 2, 0, s > 0 ? Math.PI * 0.9 : -Math.PI * 0.1); p.add(crease);
      // elbow joint
      const el = new THREE.Group(); el.position.y = -0.115; p.add(el);
      el.add(m(new THREE.SphereGeometry(0.0468, 18, 12), body));
      // soft felt wrinkles on the inside of the elbow
      [[-0.012, 0.9], [0.008, 0.75]].forEach(([y, a]) => { const w = m(new THREE.TorusGeometry(0.046, 0.0032, 5, 20, a), trim, 0, y, 0); w.rotation.set(Math.PI / 2, 0, Math.PI / 2 - a / 2); el.add(w); });
      // forearm sleeve, narrowing toward the wrist
      el.add(m(lathe([[0.0418, -0.085], [0.0425, -0.06], [0.0448, -0.03], [0.0465, 0]]), body));
      // turned-back cuff: a thick rolled band with rims (Santa's is fur-fluffy)
      if (isSanta) {
        const fur = m(new THREE.TorusGeometry(0.05, 0.021, 12, 28), cuffM, 0, -0.088, 0); fur.rotation.x = Math.PI / 2; el.add(fur);
      } else {
        el.add(m(lathe([[0.0495, -0.106], [0.0515, -0.096], [0.052, -0.08], [0.0498, -0.071]], 24), cuffM));
        [-0.105, -0.072].forEach((y) => { const r = m(new THREE.TorusGeometry(0.0505, 0.0052, 8, 28), cuffM, 0, y, 0); r.rotation.x = Math.PI / 2; el.add(r); });
      }
      // wrist + hand (palm faces the body: thin across x, wide front-to-back)
      const h = new THREE.Group(); h.position.y = -0.102; el.add(h);
      h.add(m(new THREE.CylinderGeometry(0.03, 0.033, 0.03, 16), mit, 0, 0, 0));
      if (L.human) {
        const palm = m(new THREE.SphereGeometry(1, 18, 14), mit, 0, -0.045, 0); palm.scale.set(0.022, 0.044, 0.04); h.add(palm);
        [-0.021, -0.007, 0.007, 0.021].forEach((z, k) => {
          const len = [0.026, 0.032, 0.03, 0.022][k];
          const f = new THREE.Group(); f.position.set(0, -0.08, z); f.rotation.set(0, 0, -s * 0.35); h.add(f);
          f.add(m(new THREE.CapsuleGeometry(0.0085, len, 4, 10), mit, 0, -len / 2, 0));
        });
        const th = new THREE.Group(); th.position.set(-s * 0.012, -0.03, 0.03); th.rotation.set(0.7, 0, -s * 0.45); h.add(th);
        th.add(m(new THREE.CapsuleGeometry(0.0105, 0.026, 4, 10), mit, 0, -0.016, 0));
      } else {
        // felt mitten: flattened, rounded at the tip, a separate thumb and a stitched seam around the edge
        const mt = m(new THREE.SphereGeometry(1, 20, 16), mit, 0, -0.052, 0); mt.scale.set(0.031, 0.058, 0.045); h.add(mt);
        const edge = m(new THREE.TorusGeometry(1, 0.08, 6, 30), seamM, 0, -0.052, 0); edge.scale.set(0.045, 0.058, 0.045); edge.rotation.y = Math.PI / 2; h.add(edge);
        const th = new THREE.Group(); th.position.set(-s * 0.012, -0.032, 0.034); th.rotation.set(0.75, 0, -s * 0.5); h.add(th);
        th.add(m(new THREE.CapsuleGeometry(0.0145, 0.022, 6, 12), mit, 0, -0.015, 0));
        const band = m(new THREE.TorusGeometry(0.035, 0.006, 6, 22), seamM, 0, -0.008, 0); band.rotation.x = Math.PI / 2; h.add(band);
      }
      this.elbows.push(el); this.hands.push(h);
      this.torso.add(p); return p;
    });
    // the visitor holds their phone out for selfies (back of the phone faces the front camera)
    if (L.human) {
      const ph = makePhone({ lockMat: new THREE.MeshBasicMaterial({ color: 0x223 }), feedMat: new THREE.MeshBasicMaterial() }).group;
      ph.scale.setScalar(1 / L.scale); ph.position.set(-0.015, -0.07, 0.01); ph.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      this.hands[0].add(ph); this.heldPhone = ph;
    }

    // ---- head
    this.head = new THREE.Group(); this.head.position.y = 0.46; this.torso.add(this.head);
    const hr = isSanta ? 0.18 : 0.17;
    this.head.add(m(new THREE.SphereGeometry(hr, 40, 28), skin, 0, hr, 0));
    if (!isSanta && !L.human) [-1, 1].forEach((s) => {
      const ear = new THREE.Group(); ear.position.set(s * (hr + 0.015), hr + 0.03, -0.01); ear.rotation.z = -s * 1.15; this.head.add(ear);
      const outer = m(new THREE.ConeGeometry(0.052, 0.18, 16), skin); outer.scale.z = 0.42; ear.add(outer);
      const inner = m(new THREE.ConeGeometry(0.03, 0.12, 12), solid(0xFB877E, 0.7), 0, -0.01, 0.012); inner.scale.z = 0.3; ear.add(inner);
    });
    // eyes: white, iris, highlight; eyelids are the blink
    this.eyes = [-1, 1].map((s) => {
      const e = new THREE.Group(); e.position.set(s * 0.062, hr + 0.03, hr * 0.88); this.head.add(e);
      const white = m(new THREE.SphereGeometry(0.032, 20, 14), solid(0xF4F9F7, 0.3)); white.scale.z = 0.55; e.add(white);
      e.add(m(new THREE.SphereGeometry(0.021, 16, 12), solid(0x3b2a20, 0.25), 0, -0.002, 0.012));
      e.add(m(new THREE.SphereGeometry(0.012, 12, 8), solid(0x111111, 0.2), 0, -0.002, 0.024));
      e.add(m(new THREE.SphereGeometry(0.006, 8, 6), solid(0xffffff, 0.1), 0.008, 0.01, 0.031));
      return e;
    });
    this.lids = [-1, 1].map((s) => { const lid = m(new THREE.SphereGeometry(0.035, 20, 14), skin, s * 0.062, hr + 0.03, hr * 0.885); lid.scale.set(1, 1, 1.05); lid.visible = false; this.head.add(lid); return lid; });
    [-1, 1].forEach((s) => { const b = m(new THREE.CapsuleGeometry(0.009, 0.045, 4, 8), solid(isSanta ? 0xf2f2f2 : L.hair, 0.8), s * 0.064, hr + 0.082, hr * 0.84); b.rotation.z = Math.PI / 2 + s * 0.22; this.head.add(b); });
    const nose = m(new THREE.SphereGeometry(0.034, 16, 12), solid(0xFB877E, 0.55), 0, hr - 0.012, hr * 0.98); nose.scale.set(1, 0.9, 0.9); this.head.add(nose);
    [-1, 1].forEach((s) => {
      const c = m(new THREE.SphereGeometry(0.036, 14, 10), solid(0xFFA2A3, 0.8), s * 0.108, hr - 0.04, hr * 0.76); c.scale.z = 0.3; this.head.add(c);
      if (!isSanta) for (let k = 0; k < 3; k++) this.head.add(m(new THREE.SphereGeometry(0.004, 6, 4), solid(0xb07a5a, 0.8), s * (0.09 + k * 0.014), hr - 0.025 - (k % 2) * 0.01, hr * 0.82));
    });
    // a calm, fixed smile
    const smile = m(new THREE.TorusGeometry(0.036, 0.0075, 8, 20, Math.PI * 0.8), solid(0x7a3b2e, 0.6), 0, hr - 0.055, hr * 0.92); smile.rotation.z = Math.PI + Math.PI * 0.1; this.head.add(smile);
    this.mouth = smile;
    // hair: fringe + side tufts
    for (let k = 0; k < 9; k++) { const a = -1.3 + (k / 8) * 2.6; this.head.add(m(new THREE.SphereGeometry(0.038, 12, 8), felt(L.hair), Math.sin(a) * hr * 0.96, hr + 0.1 + Math.cos(a * 2) * 0.01, Math.cos(a) * hr * (isSanta ? 0.4 : 0.62))); }
    [-1, 1].forEach((s) => { for (let k = 0; k < 3; k++) this.head.add(m(new THREE.SphereGeometry(0.035, 10, 8), felt(L.hair), s * (hr * 0.9), hr - 0.01 + k * 0.045, -0.06 - k * 0.02)); });
    if (isSanta) {
      const beard = felt(0xF4F9F7);
      for (let k = 0; k < 18; k++) { const a = -1.5 + (k / 17) * 3.0; this.head.add(m(new THREE.SphereGeometry(0.06, 14, 10), beard, Math.sin(a) * hr * 0.85, hr - 0.11 - Math.cos(a) * 0.05 - (k % 2) * 0.03, Math.cos(a) * hr * 0.75)); }
      [-1, 1].forEach((s) => { const mo = m(new THREE.SphereGeometry(0.042, 12, 8), beard, s * 0.045, hr - 0.045, hr * 0.93); mo.scale.set(1.3, 0.6, 0.7); mo.rotation.z = s * 0.3; this.head.add(mo); });
      smile.visible = false;
      // little round glasses
      [-1, 1].forEach((s) => this.head.add(m(new THREE.TorusGeometry(0.03, 0.004, 6, 20), brass, s * 0.062, hr + 0.03, hr * 0.98)));
    }
    // ---- floppy hat with a fold, stitched brim, pom-pom
    const hat = new THREE.Group(); hat.position.y = hr * 1.55; this.head.add(hat);
    const brim = m(new THREE.TorusGeometry(hr * 0.96, 0.045, 12, 36), felt(L.pom), 0, 0, 0); brim.rotation.x = Math.PI / 2; hat.add(brim);
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; const st = m(new THREE.CapsuleGeometry(0.003, 0.012, 2, 4), solid(0xd8cfc0, 0.9), Math.cos(a) * (hr * 0.96 + 0.044), 0, Math.sin(a) * (hr * 0.96 + 0.044)); st.rotation.set(0, -a, 0); hat.add(st); }
    const cone = new THREE.ConeGeometry(hr * 0.95, 0.46, 32, 16);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), t = (y + 0.23) / 0.46; pos.setX(i, pos.getX(i) - t * t * 0.22); pos.setY(i, y - t * t * 0.07); }
    cone.computeVertexNormals();
    hat.add(m(cone, hatF, 0, 0.23, 0));
    const fold = m(new THREE.TorusGeometry(hr * 0.62, 0.012, 8, 28), felt(L.trim), -0.03, 0.2, 0); fold.rotation.x = Math.PI / 2; hat.add(fold);
    hat.add(m(new THREE.SphereGeometry(0.06, 18, 14), felt(L.pom), -0.22, 0.4, 0));

    // carried present (Sam only)
    this.present = new THREE.Group();
    this.present.add(m(new THREE.BoxGeometry(0.2, 0.18, 0.2), solid(0x202132, 0.4)));
    this.present.add(m(new THREE.BoxGeometry(0.21, 0.19, 0.04), solid(0xFFA2A3, 0.3, 0.5)));
    this.present.add(m(new THREE.BoxGeometry(0.04, 0.19, 0.21), solid(0xFFA2A3, 0.3, 0.5)));
    [-1, 1].forEach((s) => { const bow = m(new THREE.TorusGeometry(0.03, 0.01, 6, 14), solid(0xFFA2A3, 0.3, 0.5), s * 0.025, 0.11, 0); bow.rotation.set(0, Math.PI / 2, s * 0.6); this.present.add(bow); });
    this.present.position.set(0.0, 0.62, 0.26); this.present.visible = false;
    this.rig.add(this.present);

    this.t = Math.random() * 10; this.yaw = 0; this.path = null; this.mode = 'idle'; this.talkLeft = 0; this.blink = 2 + Math.random() * 3;
    this.speed = 1.0;
  }

  holdPresent(on) { this.present.visible = on; }
  talk(sec) { this.talkLeft += sec; }
  walkTo(points, onArrive, speed = 1.0) { this.path = points.map((p) => p.clone()); this.onArrive = onArrive; this.speed = speed; this.mode = 'walk'; }
  work(facingYaw) { this.mode = 'work'; this.workYaw = facingYaw; }
  cheer() { this.mode = 'cheer'; }
  idle() { this.mode = 'idle'; }
  placeAt(v, yaw = 0) { this.root.position.set(v.x, 0, v.z); this.yaw = yaw; this.root.rotation.y = yaw; }

  _turn(target, dt, k = 6) {
    let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * k); this.root.rotation.y = this.yaw;
  }

  update(dt, cam) {
    this.t += dt;
    const t = this.t, r = this.root.position;
    let legSwing = 0, armL = 0, armR = 0, armLz = 0.2, armRz = -0.2, bob = 0, headPitch = 0, headYaw = 0; // arms rest a little away from the tunic
    let elL = -0.14, elR = -0.14; // relaxed: a slight natural bend
    if (this.mode === 'walk' && this.path?.length) {
      const target = this.path[0];
      const dx = target.x - r.x, dz = target.z - r.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { this.path.shift(); if (!this.path.length) { this.mode = 'idle'; this.onArrive?.(); } }
      else {
        const step = Math.min(d, this.speed * dt);
        r.x += (dx / d) * step; r.z += (dz / d) * step;
        this._turn(Math.atan2(dx, dz), dt, 10);
        legSwing = Math.sin(t * 9 * this.speed) * 0.55; armL = -legSwing * 0.8; armR = legSwing * 0.8;
        elL = -0.3 - Math.max(0, -armL) * 0.6; elR = -0.3 - Math.max(0, -armR) * 0.6; // forearm lifts on the forward swing
        bob = Math.abs(Math.sin(t * 9 * this.speed)) * 0.035;
      }
    } else if (this.mode === 'work') {
      this._turn(this.workYaw, dt);
      armL = -0.65 + Math.sin(t * 6) * 0.18; armR = -0.65 + Math.sin(t * 6 + 1.6) * 0.18;
      elL = -0.95 + Math.sin(t * 6 + 0.8) * 0.25; elR = -0.95 + Math.sin(t * 6 + 2.4) * 0.25;
      headPitch = 0.35; bob = Math.abs(Math.sin(t * 3)) * 0.01;
    } else if (this.mode === 'cheer') {
      if (cam) this._turn(Math.atan2(cam.position.x - r.x, cam.position.z - r.z), dt, 3);
      const hop = Math.max(0, Math.sin(t * 5)); bob = hop * 0.12;
      armLz = 2.4 + Math.sin(t * 10) * 0.25; armRz = -2.4 - Math.sin(t * 10) * 0.25;
      elL = elR = -0.35 - Math.sin(t * 10) * 0.15;
    } else if (cam) { // idle: face the player and look at them
      const dx = cam.position.x - r.x, dz = cam.position.z - r.z;
      this._turn(Math.atan2(dx, dz), dt, 3);
      headPitch = -Math.atan2(cam.position.y - 1.0 * this.look.scale, Math.hypot(dx, dz)) * 0.6;
      bob = Math.sin(t * 2) * 0.006;
    }
    if (this.present.visible) { armL = -0.8; armR = -0.8; armLz = 0.3; armRz = -0.3; elL = elR = -0.85; }
    if (this.selfieHold) { armR = -1.95; armRz = -0.32; elR = -0.12; }
    if (this.talkLeft > 0) {
      this.talkLeft -= dt;
      if (!this.present.visible && this.mode !== 'cheer' && this.mode !== 'walk') { armR = -0.45 + Math.sin(t * 3.2) * 0.2; armRz = -0.3 + Math.sin(t * 2.1) * 0.12; elR = -1.05 + Math.sin(t * 3.2 + 0.7) * 0.3; }
      headYaw = Math.sin(t * 1.7) * 0.1; headPitch += Math.sin(t * 3.4) * 0.05;
    }
    this.legs[0].rotation.x = legSwing; this.legs[1].rotation.x = -legSwing;
    this.arms[0].rotation.set(armR, 0, armRz); this.arms[1].rotation.set(armL, 0, armLz);
    this.elbows[0].rotation.x = elR; this.elbows[1].rotation.x = elL;
    this.rig.position.y = bob;
    this.head.rotation.set(headPitch, headYaw, 0);
    this.torso.rotation.z = Math.sin(t * 1.3) * 0.02;
    // blink
    this.blink -= dt;
    const closed = this.blink < 0.12 && this.blink > 0;
    this.lids.forEach((l) => { l.visible = closed; });
    if (this.blink <= 0) this.blink = 2 + Math.random() * 3.5;
  }
}

// Stop-motion frames of the 3D Sam (rendered off-screen) for step 3.
export function renderSamFrames(renderer) {
  const W = 384, H = 576, IW = 300, IH = 500;
  const rt = new THREE.WebGLRenderTarget(IW, IH);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xF4F9F7);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ccb4, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(2, 4, 3); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0xECF1EE })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const box = new THREE.Group(); box.position.set(0.75, 0, -0.1); scene.add(box);
  box.add(m(new THREE.BoxGeometry(0.5, 0.75, 0.4), new THREE.MeshStandardMaterial({ color: 0xF2F6F4, roughness: 0.45 }), 0, 0.375, 0));
  box.add(m(new THREE.BoxGeometry(0.54, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: 0xE46A62, roughness: 0.45 }), 0, 0.78, 0));
  const sam = new Character(LOOKS.sam); scene.add(sam.root);
  const torch = m(new THREE.CylinderGeometry(0.025, 0.035, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x2E2F45 }), 0, -0.32, 0.05);
  torch.rotation.x = Math.PI / 2; torch.position.set(0, -0.1, 0.05); sam.hands[0].add(torch);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xb388ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, -0.1, 0.33); sam.hands[0].add(beam);
  const cam = new THREE.PerspectiveCamera(32, IW / IH, 0.1, 20); cam.position.set(0.42, 0.85, 4.8); cam.lookAt(0.42, 0.6, 0);
  const poses = [
    { x: -0.3, yaw: 0.25, arm: -0.9, lean: 0, beam: false },
    { x: 0.0, yaw: 1.1, arm: -1.2, lean: 0.1, beam: false, walk: 0.5 },
    { x: 0.3, yaw: 1.45, arm: -1.5, lean: 0.45, beam: true },
  ];
  const out = [];
  const px = new Uint8Array(IW * IH * 4);
  poses.forEach((p, i) => {
    sam.placeAt(new THREE.Vector3(p.x, 0, 0.1), p.yaw);
    sam.update(0, null);
    sam.arms[0].rotation.set(p.arm, 0, 0); sam.arms[1].rotation.set(p.walk ? 0.4 : 0, 0, 0.1);
    sam.elbows[0].rotation.x = 0; sam.elbows[1].rotation.x = p.walk ? -0.35 : -0.15;
    sam.legs[0].rotation.x = p.walk || 0; sam.legs[1].rotation.x = -(p.walk || 0);
    sam.torso.rotation.x = p.lean; sam.head.rotation.x = p.lean * 0.6;
    beam.visible = p.beam;
    const prevTM = renderer.toneMapping;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, IW, IH, px); renderer.setRenderTarget(null);
    renderer.toneMapping = prevTM;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#1d1b19'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#F4F9F7';
    for (let y = H * 0.04; y < H; y += H * 0.1) { g.fillRect(W * 0.025, y, W * 0.06, H * 0.05); g.fillRect(W * 0.915, y, W * 0.06, H * 0.05); }
    const img = g.createImageData(IW, IH);
    for (let y = 0; y < IH; y++) img.data.set(px.subarray((IH - 1 - y) * IW * 4, (IH - y) * IW * 4), y * IW * 4); // flip
    g.putImageData(img, (W - IW) / 2, (H - IH) / 2);
    g.fillStyle = '#1d1b19'; g.font = 'bold 26px "Google Sans", Roboto, sans-serif'; g.fillText(`${i + 1}/3`, (W - IW) / 2 + 12, (H - IH) / 2 + 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    out.push({ tex, canvas: c });
  });
  rt.dispose();
  return out;
}
