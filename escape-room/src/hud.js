// First-person phone: always in your hand (lowered, bottom-right), raised to the centre when you take
// photos. Drawn in its own small scene on top of the world, so it never clips into walls. When raised,
// the world is rendered from the phone's camera into a texture that shows on its screen.
import * as THREE from 'three';
import { makePhone, handMaterials, portraitHand, landscapeHand, PH, SCREEN_ASPECT } from './phone.js';

const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
// a long, narrow lens for the overlay keeps the hands in natural proportion (no wide-angle bulge)
const HUD_FOV = 24;
const TAN = Math.tan(THREE.MathUtils.degToRad(HUD_FOV / 2));

function lockScreen() {
  const w = 512, h = Math.round(512 * SCREEN_ASPECT);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    const g = c.getContext('2d');
    // wallpaper: the kit's pastel-red plaid
    g.fillStyle = '#FB877E'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#FFA2A3'; g.globalAlpha = 0.55;
    const t = w / 1.5, bands = [[0, 0.2], [0.52, 0.06], [0.66, 0.06]];
    for (let k = 0; k * t < Math.max(w, h); k++) for (const [o, s] of bands) { g.fillRect(k * t + o * t, 0, s * t, h); g.fillRect(0, k * t + o * t, w, s * t); }
    g.globalAlpha = 1;
    const now = new Date();
    g.fillStyle = '#F4F9F7'; g.textAlign = 'center';
    g.font = '500 150px "Google Sans", Roboto, system-ui, sans-serif';
    g.fillText(String(now.getHours()).padStart(2, '0'), w / 2, h * 0.2);
    g.fillText(String(now.getMinutes()).padStart(2, '0'), w / 2, h * 0.2 + 140);
    g.font = '500 30px "Google Sans", Roboto, system-ui, sans-serif'; g.fillStyle = '#F4F9F7';
    g.fillText('Thu, Dec 24  ·  ❄ -2°', w / 2, h * 0.2 + 205);
    // hint pill
    g.fillStyle = 'rgba(244,249,247,.92)'; g.beginPath(); g.roundRect(w / 2 - 190, h - 190, 380, 74, 37); g.fill();
    g.fillStyle = '#110E1E'; g.font = '500 28px "Google Sans", Roboto, system-ui, sans-serif';
    g.fillText('Right-click  ·  Camera', w / 2, h - 142);
    g.fillStyle = 'rgba(244,249,247,.7)'; g.beginPath(); g.roundRect(w / 2 - 70, h - 46, 140, 8, 4); g.fill();
    tex.needsUpdate = true;
  };
  draw();
  return { tex, draw };
}

export class PhoneHUD {
  constructor(E) {
    this.E = E;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(HUD_FOV, window.innerWidth / window.innerHeight, 0.02, 10);
    this.scene.add(new THREE.HemisphereLight(0xfffaf2, 0x9a9488, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-0.6, 1, 0.9); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xdfe9ff, 0.6); rim.position.set(1, 0.3, -0.5); this.scene.add(rim);

    this.lock = lockScreen(); this.lastMinute = new Date().getMinutes();
    this.feedRT = new THREE.WebGLRenderTarget(1024, Math.round(1024 / SCREEN_ASPECT), { type: THREE.HalfFloatType, samples: 4 });
    const lockMat = new THREE.MeshBasicMaterial({ map: this.lock.tex, toneMapped: false });
    this.feedMat = new THREE.MeshBasicMaterial({ map: this.feedRT.texture });
    const P = makePhone({ lockMat, feedMat: this.feedMat });
    this.phone = P.group; this.lockMesh = P.lock; this.feedMesh = P.feed;
    this.scene.add(this.phone);
    const mats = handMaterials();
    // hands a touch smaller than life (as first-person games do), scaled about the phone's centre
    this.handP = portraitHand(mats, 0.88); this.handR = landscapeHand(mats, -1, 0.88); this.handL = landscapeHand(mats, 1, 0.88);
    this.phone.add(this.handP, this.handR, this.handL);

    // a photo "pulled up" on the phone for reference (the Night Sight sky while you steer)
    this.refC = document.createElement('canvas'); this.refC.width = 1024; this.refC.height = Math.round(1024 / SCREEN_ASPECT);
    this.refTex = new THREE.CanvasTexture(this.refC); this.refTex.colorSpace = THREE.SRGBColorSpace;
    this.refMat = new THREE.MeshBasicMaterial({ map: this.refTex, toneMapped: false });
    this.refUrl = null; this.refWant = false; this.r = 0;

    this.t = 0; this.feedOn = false;
    this.sway = new THREE.Vector2(); this.walkT = 0; this.walkK = 0;
    this.lastYaw = null; this.lastPitch = 0;
    this.qLow = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, -0.32, 0.1));
    this.qHigh = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
    this._p = new THREE.Vector3(); this._q = new THREE.Quaternion();
    this.rect = null;
  }

  // show a photo on the phone (held up at the lower left), or null to put it away
  setRef(url, caption = 'Night Sight') {
    this.refWant = !!url;
    if (!url || url === this.refUrl) return;
    this.refUrl = url;
    const img = new Image();
    img.onload = () => {
      const c = this.refC, g = c.getContext('2d'), w = c.width, h = c.height;
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.drawImage(img, 0, 0, w, h);
      // Photos-style viewer chrome
      const top = g.createLinearGradient(0, 0, 0, 90); top.addColorStop(0, 'rgba(0,0,0,.55)'); top.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = top; g.fillRect(0, 0, w, 90);
      g.fillStyle = '#fff'; g.font = '500 30px "Google Sans", Roboto, sans-serif'; g.textBaseline = 'middle';
      g.fillText('←', 34, 44);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(84, 22, 236, 44, 22); g.fill();
      g.fillStyle = '#fff'; g.font = '500 24px "Google Sans", Roboto, sans-serif'; g.fillText('☾  ' + caption, 104, 45);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.roundRect(w / 2 - 250, h - 70, 500, 46, 23); g.fill();
      g.fillStyle = '#fff'; g.font = '500 22px "Google Sans", Roboto, sans-serif'; g.textAlign = 'center';
      g.fillText('Compare with the star map while you steer', w / 2, h - 47); g.textAlign = 'left';
      this.refTex.needsUpdate = true;
    };
    img.src = url;
  }

  resize() { this.cam.aspect = window.innerWidth / window.innerHeight; this.cam.updateProjectionMatrix(); }

  update(dt, active) {
    const E = this.E, A = this.cam.aspect;
    const step = dt / 0.3;
    this.t = active ? Math.min(1, this.t + step) : Math.max(0, this.t - step);
    const k = ease(this.t);
    this.r = this.refWant && this.refUrl ? Math.min(1, this.r + step) : Math.max(0, this.r - step);
    const kr = ease(this.r);

    // follow-through: the lowered phone lags a little when you turn, and bobs as you walk
    const dir = E.camera.getWorldDirection(this._p);
    const yaw = Math.atan2(dir.x, dir.z), pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
    if (this.lastYaw === null) this.lastYaw = yaw;
    const dyaw = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)), dp = pitch - this.lastPitch;
    this.lastYaw = yaw; this.lastPitch = pitch;
    const f = Math.min(1, dt * 7);
    this.sway.x += (THREE.MathUtils.clamp(dyaw * 1.2, -0.03, 0.03) - this.sway.x) * f;
    this.sway.y += (THREE.MathUtils.clamp(-dp * 1.2, -0.03, 0.03) - this.sway.y) * f;
    this.walkK += ((E.walking ? 1 : 0) - this.walkK) * Math.min(1, dt * 6);
    this.walkT += dt * this.walkK;
    const loose = (1 - k) * (1 - kr);

    // poses
    const dL = 0.8;
    const low = new THREE.Vector3(0.62 * dL * TAN * A, -0.5 * dL * TAN, -dL);
    low.x += (this.sway.x + Math.cos(this.walkT * 4.6) * 0.004 * this.walkK) * loose * 2;
    low.y += (this.sway.y - Math.abs(Math.sin(this.walkT * 9.2)) * 0.006 * this.walkK) * loose * 2;
    const dH = Math.max(PH.h / (0.6 * 2 * TAN * A), PH.w / (0.52 * 2 * TAN));
    const high = new THREE.Vector3(0, -0.03 * dH * TAN, -dH);
    // reference pose: sideways at the lower left, screen turned a little toward you
    const dR = PH.h / (0.36 * 2 * TAN * A);
    const refP = new THREE.Vector3(-0.58 * dR * TAN * A, -0.5 * dR * TAN, -dR);
    this.qRef ??= new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.16, Math.PI / 2 - 0.04));
    const pose = low.clone().lerp(refP, kr), q = this.qLow.clone().slerp(this.qRef, kr);
    this.phone.position.lerpVectors(pose, high, k);
    this.phone.quaternion.slerpQuaternions(q, this.qHigh, k);

    // hands: one-handed when lowered, both hands on the ends when raised (they slide in from below)
    const up = Math.max(this.t, this.r);
    this.handP.visible = up < 0.5;
    const kk = ease(clamp01((up - 0.5) / 0.5));
    this.handR.visible = this.handL.visible = up >= 0.5;
    this.handR.position.x = this.handL.position.x = -(1 - kk) * 0.2;

    // screen: live camera feed once raised, lock screen otherwise
    this.feedOn = this.t > 0.12;
    const showRef = !this.feedOn && this.r > 0.12;
    this.feedMesh.visible = this.feedOn || showRef; this.lockMesh.visible = !this.feedMesh.visible;
    this.feedMesh.material = showRef ? this.refMat : this.feedMat;
    this.feedMat.color.setScalar(E.feedExposure());
    const m = new Date().getMinutes();
    if (m !== this.lastMinute) { this.lastMinute = m; this.lock.draw(); }

    // where the screen is on the page, so the camera UI can sit exactly on it
    if (this.t >= 1) {
      this.phone.updateMatrixWorld(true);
      const bb = this.feedMesh.geometry.boundingBox || (this.feedMesh.geometry.computeBoundingBox(), this.feedMesh.geometry.boundingBox);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of [[bb.min.x, bb.min.y], [bb.max.x, bb.min.y], [bb.min.x, bb.max.y], [bb.max.x, bb.max.y]]) {
        const p = new THREE.Vector3(x, y, 0).applyMatrix4(this.feedMesh.matrixWorld).project(this.cam);
        const px = (p.x + 1) / 2 * window.innerWidth, py = (1 - p.y) / 2 * window.innerHeight;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      this.rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    } else this.rect = null;
    E.ui.vfRect(this.rect);
  }

  renderFeed(renderer) {
    const E = this.E, cam = E.selfie ? E.selfieCam : E.phoneCam;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // reuse this frame's shadow maps
    renderer.setRenderTarget(this.feedRT);
    renderer.clear();
    renderer.render(E.scene, cam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
  }

  render(renderer) {
    this.scene.environment = this.E.scene.environment;
    const ex = renderer.toneMappingExposure, ac = renderer.autoClear;
    renderer.toneMappingExposure = 1; renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    renderer.toneMappingExposure = ex; renderer.autoClear = ac;
  }
}
