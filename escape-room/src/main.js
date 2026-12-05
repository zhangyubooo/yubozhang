// Engine: scene, model loading, first-person movement, collision, interaction, photo helpers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { setupLook } from './look.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { PhoneHUD } from './hud.js';
import { SCREEN_ASPECT } from './phone.js';

const MODEL_URL = 'models/escape_room.glb';
const EYE = 1.6;      // eye height (m)
const RADIUS = 0.3;   // player radius (m)
const SPEED = 2.6;    // walk speed (m/s)

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; // keeps the pastel palette true
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d1a);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
scene.add(camera);

// post: bloom makes the fairy lights, fire and lamps glow
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
// the phone's cameras: rear (follows your eyes, zooms) and front (selfies; the game places it at arm's length).
// Their pictures show on the phone screen; layer 2 = your own avatar (selfie only), layer 3 = Night Sight extras.
const PHONE_FOV = 60;
const phoneCam = new THREE.PerspectiveCamera(PHONE_FOV, SCREEN_ASPECT, 0.05, 200);
phoneCam.layers.enable(3);
const selfieCam = new THREE.PerspectiveCamera(60, SCREEN_ASPECT, 0.05, 200);
selfieCam.layers.enable(2);
scene.add(selfieCam);
// ambient occlusion: soft contact shadows where things meet
const gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight, undefined,
  { radius: 0.4, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 10 },
  { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, samples: 8 });
gtao.blendIntensity = 0.9;
// particles, sprites and see-through things don't belong in the occlusion depth pass
{ const ro = gtao.renderOverride.bind(gtao);
  gtao.renderOverride = (...a) => {
    const hid = [];
    scene.traverse((o) => { if (o.visible && (o.isPoints || o.isSprite || o.isLine || (o.isMesh && o.material && (o.material.transparent || o.material.isMeshBasicMaterial)))) { o.visible = false; hid.push(o); } });
    ro(...a); hid.forEach((o) => { o.visible = true; });
  }; }
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.5, 1.25);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// camera finish: gentle contrast curve, warm highlights / cool shadows, vignette, fine grain
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.32 }, grain: { value: 0.022 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, vignette, grain; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c += vec3(0.014, 0.005, -0.012) * smoothstep(0.55, 1.0, l) + vec3(-0.01, 0.0, 0.014) * (1.0 - smoothstep(0.0, 0.4, l));
      vec2 d = vUv - 0.5; c *= 1.0 - vignette * dot(d, d) * 1.7;
      c += (hash(gl_FragCoord.xy + fract(time) * 97.0) - 0.5) * grain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
});
composer.addPass(finish);

// quality: ?q=low / ?q=high, otherwise measured for a few seconds after you start and lowered if slow
const Q = new URLSearchParams(location.search).get('q');
const quality = { level: Q === 'low' ? 0 : 2, auto: !Q, frames: 0, time: 0 };
const setQuality = (lv) => {
  quality.level = lv;
  gtao.enabled = lv >= 2;
  const pr = lv >= 1 ? Math.min(window.devicePixelRatio, 2) : 1;
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight); composer.setSize(window.innerWidth, window.innerHeight);
};
if (quality.level === 0) setQuality(0);

const controls = new PointerLockControls(camera, renderer.domElement);
const ui = new UI();

// ---------- shared engine object (passed to the game) ----------
const E = {
  THREE, scene, camera, renderer, controls, ui,
  named: {}, colliders: [], occluders: [], clickables: new Set(),
  night: false, game: null, look: null, bloom, selfie: false, selfieCam, phoneCam, walking: false,
};

E.get = (n) => { const o = E.named[n]; if (!o) console.warn('[missing object]', n); return o; };
E.worldCenter = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
E.worldBox = (o) => new THREE.Box3().setFromObject(o);
E.markerPos = (n) => E.worldCenter(E.get(n));
// Rhino exports every mesh with its origin at the world origin, so anything that moves or
// rotates gets re-parented to a group placed at its pivot (a marker or its own centre).
// parts named "<object>__<material>_..." belong to <object> and move with it
E.partsOf = (obj) => (E.nodes || []).filter((n) => n !== obj && obj && n.name.startsWith(obj.name + '__'));
E.pivotize = (obj, pivotPos) => {
  const g = new THREE.Group(); g.position.copy(pivotPos); scene.add(g);
  g.attach(obj);
  for (const p of E.partsOf(obj)) g.attach(p);
  return g;
};
E.groupAtCenter = (obj) => E.pivotize(obj, E.worldCenter(obj));
E.addOccluder = (o) => o.traverse((c) => { if (c.isMesh && !E.occluders.includes(c)) E.occluders.push(c); });
E.addClickable = (obj, label, onClick) => {
  if (!obj) return;
  for (const o of [obj, ...E.partsOf(obj)]) {
    o.userData.onClick = onClick; o.userData.label = label;
    o.traverse((m) => {
      if (m.isMesh && m.material?.emissive && !m.userData.ownMat) { m.material = m.material.clone(); m.userData.ownMat = true; }
    });
    E.clickables.add(o); E.addOccluder(o);
  }
};
const setGlow = (obj, on) => obj?.traverse((m) => {
  if (!m.isMesh || !m.material?.emissive) return;
  m.userData.baseEm ??= m.material.emissive.clone();
  m.material.emissive.copy(m.userData.baseEm);
  if (on) m.material.emissive.addScalar(0.18);
});
E.render = () => { renderPass.camera = camera; composer.render(); E.hud?.render(renderer); };
E.syncPhoneCam = () => { phoneCam.position.copy(camera.position); phoneCam.quaternion.copy(camera.quaternion); phoneCam.updateMatrixWorld(); };
E.shotCam = () => (E.selfie ? selfieCam : phoneCam);
E.setZoom = (z) => { phoneCam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(PHONE_FOV / 2)) / z)); phoneCam.updateProjectionMatrix(); };
// Night Sight brightens only what the phone sees, not your own eyes
E.feedExposure = () => (E.night ? (E.zone() === 'room2' ? 3.5 : 1.1) : 0.88);
E.removeClickable = (obj) => { E.clickables.delete(obj); E.partsOf(obj).forEach((p) => E.clickables.delete(p)); };
E.setCollider = (name, on) => { const c = E.colliders.find((c) => c.name === name); if (c) c.enabled = on; };
E.zone = () => {
  const p = camera.position;
  if (p.z < -8.2) return p.x < 0.1 ? 'room2' : 'exit';
  return 'room1';
};

const isShown = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
const firstShownHit = (hits) => hits.find((h) => isShown(h.object));

// Is `obj` in this photo? centred-ish in frame, close enough, and not hidden behind something.
const _ray = new THREE.Raycaster();
E.inShot = (obj, { maxDist = 6, margin = 0.7, los = true, force = false, cam = E.shotCam() } = {}) => {
  if (!obj || (!force && !isShown(obj))) return false;
  if (cam === phoneCam) E.syncPhoneCam();
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  const camPos = cam.getWorldPosition(new THREE.Vector3());
  const d = c.distanceTo(camPos);
  if (d > maxDist) return false;
  const p = c.clone().project(cam);
  if (p.z > 1 || p.z < -1 || Math.abs(p.x) > margin || Math.abs(p.y) > margin) return false;
  if (!los) return true;
  _ray.set(camPos, c.clone().sub(camPos).normalize());
  _ray.far = d + 0.01;
  const h = firstShownHit(_ray.intersectObjects(E.occluders, false));
  if (!h) return true;
  for (let o = h.object; o; o = o.parent) if (o === obj) return true;
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  return h.distance > d - r;
};

// Take the picture the phone sees (rear or front camera) as a JPEG, optionally blurred.
// Renders full-screen through the same post chain, then crops to the phone's screen shape.
const snapCanvas = document.createElement('canvas');
E.snapshot = ({ w = 960, filter = '', cam: camOverride = null } = {}) => {
  const cam = camOverride || E.shotCam();
  if (cam === phoneCam) E.syncPhoneCam();
  const src = renderer.domElement, Ac = src.width / src.height, As = SCREEN_ASPECT;
  const fov0 = cam.fov, a0 = cam.aspect;
  let sx = 0, sy = 0, sw = src.width, sh = src.height;
  if (Ac >= As) { sw = Math.round(src.height * As); sx = Math.round((src.width - sw) / 2); }
  else {
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov0 / 2)) * As / Ac));
    sh = Math.round(src.width / As); sy = Math.round((src.height - sh) / 2);
  }
  cam.aspect = Ac; cam.updateProjectionMatrix();
  const ex = renderer.toneMappingExposure, bs = bloom.strength;
  renderer.toneMappingExposure = E.feedExposure(); bloom.strength = E.night ? 0.15 : 0.25;
  renderPass.camera = cam; gtao.camera = cam; composer.render(); renderPass.camera = camera; gtao.camera = camera;
  renderer.toneMappingExposure = ex; bloom.strength = bs;
  cam.fov = fov0; cam.aspect = a0; cam.updateProjectionMatrix();
  const h = Math.round(w / As);
  snapCanvas.width = w; snapCanvas.height = h;
  const g = snapCanvas.getContext('2d');
  g.filter = filter || 'none';
  g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  g.filter = 'none';
  const url = snapCanvas.toDataURL('image/jpeg', 0.88);
  E.render(); // put the normal view (with the phone) back on screen
  return url;
};
E.snapshotCanvas = () => snapCanvas;

function mergeNode(node) {
  const meshes = [];
  node.traverse((m) => { if (m.isMesh) meshes.push(m); });
  if (meshes.length < 2) return;
  const inv = node.matrixWorld.clone().invert();
  let geos = meshes.map((m) => {
    const g = m.geometry.clone();
    g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    return g;
  });
  if (!geos.every((g) => g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(geos, false);
  if (!merged) return;
  const mat = meshes[0].material;
  meshes.forEach((m) => m.parent.remove(m));
  const mm = new THREE.Mesh(merged, mat);
  mm.name = node.name + '_mesh';
  node.add(mm);
}

// ---------- load the Rhino model ----------
new GLTFLoader().load(MODEL_URL, (gltf) => {
  const root = gltf.scene;
  scene.add(root);
  root.updateMatrixWorld(true);
  // One glTF node per Rhino object. Rhino writes one mesh per surface face, so merge each
  // node's face-meshes into a single mesh (hundreds fewer draw calls).
  E.nodes = [...root.children];
  root.updateMatrixWorld(true);
  for (const node of E.nodes) mergeNode(node);
  for (const node of E.nodes) {
    const n = node.name;
    if (n) E.named[n] = node;
    if (n.startsWith('col_')) {
      node.visible = false;
      E.colliders.push({ name: n.slice(4), box: new THREE.Box3().setFromObject(node), enabled: true });
    } else if (n.startsWith('marker_') || n.startsWith('pivot_')) {
      node.visible = false;
    }
  }
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material) { o.material.metalness = 0; o.material.roughness = 0.85; }
    E.occluders.push(o); // hidden ones are skipped at hit time
  });
  const sp = E.markerPos('marker_spawn');
  camera.position.set(sp.x, EYE, sp.z);
  camera.lookAt(sp.x, EYE, sp.z - 5);
  E.game = new Game(E);
  E.game.setup();
  E.look = setupLook(E);
  ui.ready();
}, undefined, (err) => { console.error(err); ui.fatal('Could not load ' + MODEL_URL + ' — run this folder from a local server.'); });

// ---------- pointer lock ----------
ui.onStart = () => { controls.lock(); E.game?.begin(); };
ui.onResume = () => controls.lock();
ui.onModalOpen = () => controls.unlock();
ui.onModalClose = () => controls.lock();   // called from a click, so the browser allows it
controls.addEventListener('unlock', () => { if (!ui.modalOpen && ui.started) ui.showPaused(true); });
controls.addEventListener('lock', () => ui.showPaused(false));

// ---------- input ----------
const keys = {};
const k = (c) => (keys[c] ? 1 : 0);
window.addEventListener('keydown', (e) => { keys[e.code] = true; if (controls.isLocked) E.game?.onKey(e); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
document.addEventListener('mousedown', (e) => { if (controls.isLocked) E.game?.onMouse(e.button); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('wheel', (e) => { if (controls.isLocked) E.game?.onWheel(e.deltaY); }, { passive: true });

function collides(x, z) {
  for (const c of E.colliders) {
    if (!c.enabled) continue;
    const b = c.box;
    if (b.min.y > 1.8 || b.max.y < 0.2) continue; // lintels / floors
    if (x > b.min.x - RADIUS && x < b.max.x + RADIUS && z > b.min.z - RADIUS && z < b.max.z + RADIUS) return true;
  }
  return false;
}
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
function move(dt) {
  if (!controls.isLocked) { E.walking = false; return; }
  const f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
  const s = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
  E.walking = !!(f || s);
  if (!f && !s) return;
  camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
  _right.crossVectors(_fwd, camera.up).normalize();
  const v = _fwd.multiplyScalar(f).add(_right.multiplyScalar(s)).normalize().multiplyScalar(SPEED * dt);
  const p = camera.position;
  if (!collides(p.x + v.x, p.z)) p.x += v.x;
  if (!collides(p.x, p.z + v.z)) p.z += v.z;
  p.y = EYE;
}

// ---------- hover + interact ----------
const _hover = new THREE.Raycaster(); _hover.far = 3;
const _center = new THREE.Vector2(0, 0);
let hovered = null;
function updateHover() {
  let o = null;
  if (controls.isLocked && !E.game?.phone.active) {
    _hover.setFromCamera(_center, camera);
    const h = firstShownHit(_hover.intersectObjects(E.occluders, false));
    o = h ? h.object : null;
    while (o && !E.clickables.has(o)) o = o.parent;
  }
  if (o === hovered) return;
  setGlow(hovered, false);
  hovered = o;
  setGlow(o, true);
  ui.hover(o ? o.userData.label : '');
}
E.interact = () => { if (hovered) hovered.userData.onClick?.(hovered); };

// ---------- lighting by zone (room 2 is dark) ----------
function updateLighting(dt) {
  E.look?.update(dt, E.zone());
  renderer.toneMappingExposure = 0.88;
  bloom.strength = 0.25;
}

// ---------- loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  finish.uniforms.time.value += raw;
  if (quality.auto && ui.started && controls.isLocked && quality.frames < 240) {
    quality.frames++; if (quality.frames > 40) quality.time += raw;
    if (quality.frames === 240) {
      const fps = 200 / quality.time;
      if (fps < 24) setQuality(0); else if (fps < 42) setQuality(1);
      console.info('[quality]', fps.toFixed(1), 'fps → level', quality.level);
    }
  }
  move(dt);
  updateLighting(dt);
  E.game?.update(dt);
  updateHover();
  E.hud.update(dt, !!E.game?.phone.active);
  E.syncPhoneCam();
  if (E.hud.feedOn) E.hud.renderFeed(renderer);
  E.render();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  E.hud.resize();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

E.hud = new PhoneHUD(E);

window.__E = E; // handy for debugging in the browser console
