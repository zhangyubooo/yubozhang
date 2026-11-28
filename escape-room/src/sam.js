// 3D felt-toy characters: Sam, the elves and Santa, built from soft primitives.
// Local +z is "forward". The root sits on the floor.
import * as THREE from 'three';

const felt = (c, sheen = 0xffffff) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 1, sheen: 1, sheenColor: new THREE.Color(sheen), sheenRoughness: 0.5 });
const skinMat = () => new THREE.MeshStandardMaterial({ color: 0xF2C7A8, roughness: 0.65 });
const solid = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

export const LOOKS = {
  sam: { body: 0x8C9178, trim: 0x6F7A5E, hat: 0xE8826E, pom: 0xF5F2EB, shoes: 0xE8826E, hair: 0xB5653F, scale: 1 },
  elfA: { body: 0xE9C7B8, trim: 0xD9A08F, hat: 0x6F7A5E, pom: 0xF5F2EB, shoes: 0x6F7A5E, hair: 0x6b4a33, scale: 0.92 },
  elfB: { body: 0xA9B79A, trim: 0x8C9178, hat: 0xF6A593, pom: 0xF5F2EB, shoes: 0xF6A593, hair: 0x2f2a26, scale: 0.95 },
  elfC: { body: 0xF6A593, trim: 0xE8826E, hat: 0x8C9178, pom: 0xF5F2EB, shoes: 0x8C9178, hair: 0xC98A4B, scale: 0.9 },
  elfD: { body: 0xE7C77A, trim: 0xC9A65A, hat: 0xE8826E, pom: 0xF5F2EB, shoes: 0xE8826E, hair: 0x7a4b2f, scale: 0.93 },
  santa: { body: 0xE07A63, trim: 0xFBF8F2, hat: 0xE07A63, pom: 0xFBF8F2, shoes: 0x3b302a, hair: 0xFBF8F2, scale: 1.45, santa: true },
};

function m(geo, mat, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }

export class Character {
  constructor(look = LOOKS.sam) {
    this.look = look;
    const L = look, isSanta = !!L.santa;
    const body = felt(L.body), trim = felt(L.trim), skin = skinMat();
    this.root = new THREE.Group();
    this.rig = new THREE.Group(); this.rig.scale.setScalar(L.scale); this.root.add(this.rig);

    // legs + shoes
    this.legs = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set(0.075 * s, 0.4, 0);
      p.add(m(new THREE.CapsuleGeometry(0.065, 0.22, 6, 12), felt(isSanta ? 0x3b302a : 0x5f6b4f), 0, -0.17, 0));
      const shoe = m(new THREE.SphereGeometry(1, 16, 12), felt(L.shoes), 0, -0.34, 0.05); shoe.scale.set(0.08, 0.055, 0.14); p.add(shoe);
      if (!isSanta) { const tip = m(new THREE.ConeGeometry(0.03, 0.09, 10), felt(L.shoes), 0, -0.31, 0.2); tip.rotation.x = 1.0; p.add(tip); }
      this.rig.add(p); return p;
    });
    // torso
    this.torso = new THREE.Group(); this.torso.position.y = 0.42; this.rig.add(this.torso);
    const bodyR = isSanta ? 0.26 : 0.2;
    this.torso.add(m(new THREE.CapsuleGeometry(bodyR, 0.24, 8, 20), body, 0, 0.22, 0));
    this.torso.add(m(new THREE.CylinderGeometry(bodyR, bodyR + 0.07, 0.16, 24), isSanta ? body : trim, 0, 0.06, 0));
    if (isSanta) this.torso.add(m(new THREE.TorusGeometry(bodyR + 0.07, 0.035, 10, 32), trim, 0, -0.01, 0)).rotation.x = Math.PI / 2;
    const belt = m(new THREE.TorusGeometry(bodyR + 0.005, 0.028, 8, 32), solid(0x5b4636, 0.6), 0, 0.2, 0); belt.rotation.x = Math.PI / 2; this.torso.add(belt);
    this.torso.add(m(new THREE.BoxGeometry(0.08, 0.07, 0.03), solid(0xd6b878, 0.3, 0.8), 0, 0.2, bodyR + 0.02));
    const collar = m(new THREE.TorusGeometry(0.12, 0.045, 10, 24), felt(isSanta ? 0xFBF8F2 : 0xF5F2EB), 0, 0.42, 0); collar.rotation.x = Math.PI / 2; this.torso.add(collar);
    if (!isSanta) [-1, 0, 1].forEach((k) => this.torso.add(m(new THREE.SphereGeometry(0.018, 8, 6), felt(L.hat), 0, 0.32 - (k + 1) * 0.07, bodyR + 0.005)));

    // arms (pivot at shoulder, hang down)
    this.arms = [-1, 1].map((s) => {
      const p = new THREE.Group(); p.position.set((bodyR + 0.02) * s, 0.36, 0);
      p.add(m(new THREE.CapsuleGeometry(0.05, 0.2, 6, 12), body, 0, -0.13, 0));
      p.add(m(new THREE.SphereGeometry(0.062, 14, 10), isSanta ? felt(0x3b302a) : felt(L.hat), 0, -0.29, 0));
      this.torso.add(p); return p;
    });
    // head (pivot at neck)
    this.head = new THREE.Group(); this.head.position.y = 0.46; this.torso.add(this.head);
    const hr = isSanta ? 0.18 : 0.17;
    this.head.add(m(new THREE.SphereGeometry(hr, 28, 20), skin, 0, hr, 0));
    if (!isSanta) [-1, 1].forEach((s) => { const e = m(new THREE.ConeGeometry(0.05, 0.17, 12), skin, s * (hr + 0.02), hr + 0.03, -0.01); e.scale.z = 0.45; e.rotation.z = -s * 1.15; this.head.add(e); });
    this.eyes = [-1, 1].map((s) => {
      const e = m(new THREE.SphereGeometry(0.022, 12, 8), solid(0x2b2b2b, 0.3), s * 0.06, hr + 0.025, hr * 0.9); this.head.add(e);
      e.add(m(new THREE.SphereGeometry(0.007, 6, 4), solid(0xffffff, 0.2), 0.007, 0.008, 0.018));
      return e;
    });
    [-1, 1].forEach((s) => { const b = m(new THREE.CapsuleGeometry(0.008, 0.04, 4, 6), solid(isSanta ? 0xf2f2f2 : 0x6b4a33, 0.8), s * 0.06, hr + 0.07, hr * 0.85); b.rotation.z = Math.PI / 2 + s * 0.15; this.head.add(b); });
    this.head.add(m(new THREE.SphereGeometry(0.032, 12, 10), solid(0xE9A08C, 0.6), 0, hr - 0.01, hr * 0.98));
    [-1, 1].forEach((s) => { const c = m(new THREE.SphereGeometry(0.035, 12, 8), solid(0xF4AE9A, 0.8), s * 0.105, hr - 0.04, hr * 0.78); c.scale.z = 0.35; this.head.add(c); });
    this.mouth = m(new THREE.TorusGeometry(0.04, 0.008, 6, 16, Math.PI), solid(0x7a3b2e, 0.6), 0, hr - 0.06, hr * 0.9); this.mouth.rotation.z = Math.PI; this.head.add(this.mouth);
    // hair tufts
    for (let k = 0; k < 7; k++) { const a = -1.2 + (k / 6) * 2.4; this.head.add(m(new THREE.SphereGeometry(0.04, 10, 8), felt(L.hair), Math.sin(a) * hr * 0.95, hr + 0.1, -Math.cos(a) * hr * 0.6)); }
    if (isSanta) { // beard + moustache
      const beard = felt(0xFBF8F2);
      for (let k = 0; k < 14; k++) { const a = -1.4 + (k / 13) * 2.8; this.head.add(m(new THREE.SphereGeometry(0.06, 12, 8), beard, Math.sin(a) * hr * 0.85, hr - 0.11 - Math.cos(a) * 0.05, Math.cos(a) * hr * 0.75)); }
      [-1, 1].forEach((s) => { const mo = m(new THREE.SphereGeometry(0.04, 10, 8), beard, s * 0.045, hr - 0.045, hr * 0.92); mo.scale.set(1.3, 0.6, 0.7); this.head.add(mo); });
      this.mouth.visible = false;
    }
    // floppy hat
    const hat = new THREE.Group(); hat.position.y = hr * 1.55; this.head.add(hat);
    const brim = m(new THREE.TorusGeometry(hr * 0.95, 0.04, 10, 28), felt(L.pom), 0, 0, 0); brim.rotation.x = Math.PI / 2; hat.add(brim);
    const cone = new THREE.ConeGeometry(hr * 0.95, 0.44, 24, 10);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), t = (y + 0.22) / 0.44; pos.setX(i, pos.getX(i) - t * t * 0.2); pos.setY(i, y - t * t * 0.06); }
    cone.computeVertexNormals();
    hat.add(m(cone, felt(L.hat), 0, 0.22, 0));
    hat.add(m(new THREE.SphereGeometry(0.055, 14, 10), felt(L.pom), -0.2, 0.39, 0));

    // carried present (Sam only)
    this.present = new THREE.Group();
    this.present.add(m(new THREE.BoxGeometry(0.2, 0.18, 0.2), solid(0xff7a00, 0.4)));
    this.present.add(m(new THREE.BoxGeometry(0.21, 0.19, 0.04), solid(0xE7C77A, 0.3, 0.5)));
    this.present.add(m(new THREE.BoxGeometry(0.04, 0.19, 0.21), solid(0xE7C77A, 0.3, 0.5)));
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
    let legSwing = 0, armL = 0, armR = 0, armLz = 0, armRz = 0, bob = 0, headPitch = 0, headYaw = 0;
    if (this.mode === 'walk' && this.path?.length) {
      const target = this.path[0];
      const dx = target.x - r.x, dz = target.z - r.z, d = Math.hypot(dx, dz);
      if (d < 0.05) { this.path.shift(); if (!this.path.length) { this.mode = 'idle'; this.onArrive?.(); } }
      else {
        const step = Math.min(d, this.speed * dt);
        r.x += (dx / d) * step; r.z += (dz / d) * step;
        this._turn(Math.atan2(dx, dz), dt, 10);
        legSwing = Math.sin(t * 9 * this.speed) * 0.55; armL = -legSwing * 0.8; armR = legSwing * 0.8;
        bob = Math.abs(Math.sin(t * 9 * this.speed)) * 0.035;
      }
    } else if (this.mode === 'work') {
      this._turn(this.workYaw, dt);
      armL = -1.1 + Math.sin(t * 6) * 0.25; armR = -1.1 + Math.sin(t * 6 + 1.6) * 0.25;
      headPitch = 0.35; bob = Math.abs(Math.sin(t * 3)) * 0.01;
    } else if (this.mode === 'cheer') {
      if (cam) this._turn(Math.atan2(cam.position.x - r.x, cam.position.z - r.z), dt, 3);
      const hop = Math.max(0, Math.sin(t * 5)); bob = hop * 0.12;
      armLz = 2.4 + Math.sin(t * 10) * 0.25; armRz = -2.4 - Math.sin(t * 10) * 0.25;
    } else if (cam) { // idle: face the player and look at them
      const dx = cam.position.x - r.x, dz = cam.position.z - r.z;
      this._turn(Math.atan2(dx, dz), dt, 3);
      headPitch = -Math.atan2(cam.position.y - 1.0 * this.look.scale, Math.hypot(dx, dz)) * 0.6;
      bob = Math.sin(t * 2) * 0.006;
    }
    if (this.present.visible) { armL = -1.25; armR = -1.25; armLz = 0.25; armRz = -0.25; }
    if (this.talkLeft > 0) {
      this.talkLeft -= dt;
      if (!this.present.visible && this.mode !== 'cheer' && this.mode !== 'walk') { armRz = -2.3 + Math.sin(t * 9) * 0.35; armR = 0; }
      this.mouth.scale.y = 1 + Math.abs(Math.sin(t * 14)) * 1.2;
      headYaw = Math.sin(t * 2.3) * 0.12;
    } else this.mouth.scale.y = 1;
    this.legs[0].rotation.x = legSwing; this.legs[1].rotation.x = -legSwing;
    this.arms[0].rotation.set(armR, 0, armRz); this.arms[1].rotation.set(armL, 0, armLz);
    this.rig.position.y = bob;
    this.head.rotation.set(headPitch, headYaw, 0);
    this.torso.rotation.z = Math.sin(t * 1.3) * 0.02;
    // blink
    this.blink -= dt;
    const closed = this.blink < 0.12 && this.blink > 0;
    this.eyes.forEach((e) => { e.scale.y = closed ? 0.15 : 1; });
    if (this.blink <= 0) this.blink = 2 + Math.random() * 3.5;
  }
}

// Stop-motion frames of the 3D Sam (rendered off-screen) for step 3.
export function renderSamFrames(renderer) {
  const W = 384, H = 576, IW = 300, IH = 500;
  const rt = new THREE.WebGLRenderTarget(IW, IH);
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xF7F1E6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ccb4, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(2, 4, 3); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ color: 0xE3D9C8 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const box = new THREE.Group(); box.position.set(0.75, 0, -0.1); scene.add(box);
  box.add(m(new THREE.BoxGeometry(0.5, 0.75, 0.4), new THREE.MeshStandardMaterial({ color: 0xF3EEE4, roughness: 0.45 }), 0, 0.375, 0));
  box.add(m(new THREE.BoxGeometry(0.54, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: 0xE8826E, roughness: 0.45 }), 0, 0.78, 0));
  const sam = new Character(LOOKS.sam); scene.add(sam.root);
  const torch = m(new THREE.CylinderGeometry(0.025, 0.035, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0x8a867c }), 0, -0.32, 0.05);
  torch.rotation.x = Math.PI / 2; sam.arms[0].add(torch);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xb388ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, -0.32, 0.33); sam.arms[0].add(beam);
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
    sam.legs[0].rotation.x = p.walk || 0; sam.legs[1].rotation.x = -(p.walk || 0);
    sam.torso.rotation.x = p.lean; sam.head.rotation.x = p.lean * 0.6;
    beam.visible = p.beam;
    const prevTM = renderer.toneMapping;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, IW, IH, px); renderer.setRenderTarget(null);
    renderer.toneMapping = prevTM;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#1d1b19'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#F7F1E6';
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
