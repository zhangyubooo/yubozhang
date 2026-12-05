// Puzzle logic for the 7 steps + the Pixel camera.
import * as THREE from 'three';
import * as TX from './textures.js';
import { Character, LOOKS, renderSamFrames } from './sam.js';
import { feltMailbox } from './mailbox.js';

// optional: path to the team's own artwork for the mailbox doors, e.g. 'assets/mail_emblem.png'
const MAIL_EMBLEM_URL = null;

// The lockbox is a 5-letter word lock (a Wordle-style game). Sam already played two guesses — they're
// printed on the rare present's tag, which you only get clearly with Magic Capture. Answer: MAGIC.
const WORD = 'MAGIC';
const SAM_GUESSES = ['PIXEL', 'GAMES'];
export function scoreWord(guess, answer = WORD) { // 'g' right spot, 'y' wrong spot, 'b' not in word (handles repeats)
  const res = Array(5).fill('b'), used = Array(5).fill(false);
  for (let i = 0; i < 5; i++) if (guess[i] === answer[i]) { res[i] = 'g'; used[i] = true; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'g') { const j = [...answer].findIndex((c, k) => !used[k] && c === guess[i]); if (j >= 0) { res[i] = 'y'; used[j] = true; } }
  return res;
}
const MEETING = { day: 24, hour: 11, pm: true };
const COURSE = ['right', 'up', 'left', 'down'];
const ARROW = { up: '↑', right: '→', down: '↓', left: '←' };

const OBJECTIVES = {
  1: 'Say hi to Sam — right-click to raise your Pixel, then left-click to take his photo.',
  2: 'Something rare is riding the overhead line. Get a clear shot of its tag.',
  3: 'Sam has gone quiet… search the bushes for anything suspicious.',
  4: "Check Santa's mail. Some writing might be invisible to the naked eye.",
  5: 'Work out when Santa meets Sam. Set it on the giant calendar, then photograph it.',
  6: 'Santa is lost! Photograph the sky with Night Sight, then steer his sleigh with the console.',
  7: 'Christmas is saved! Switch to Selfie (4) and take a group photo.',
  8: 'You did it — thanks for playing!',
};
const HINTS = {
  1: 'Right-click to raise your Pixel, then left-click to take a photo of me!',
  2: 'Normal photos are too slow for that spinning present. Press 2 for Magic Capture and keep it in frame while it records.',
  3: "I've been rushing around all day… I think I left bits of myself among the felt plants in the front-left corner. Photograph every one!",
  4: "The tag in your Magic Capture photo shows my two guesses at the word lock (G opens Photos). Green = right spot, pink = wrong spot, navy = not in it. And here's a nudge: the word is how you caught my present!",
  5: "Santa's notes give the date and his last stop. Add the hour he needs to get back.",
  6: 'Face the star map, look up with Night Sight (3), and compare how each constellation is turned.',
  7: 'Press 4 for Selfie and get Santa and the elves behind you!',
};
const LETTERS = [
  { text: "Dear Santa, I've been really good this year (mostly). Could I please have a red bike? — Maya, 7" },
  { text: 'Dear Santa, my little brother wants a puppy. I want a telescope! — Leo', uv: 'Dec 24 — last stop: Times Square, NYC, 10:00 PM. — S.' },
  { text: 'Dear Santa, do reindeer like carrots or cookies more? — Priya' },
  { text: 'Dear Santa, please bring snow. Lots and lots of snow. — Ben' },
  { text: 'Dear Santa, how do you visit every house in one night?? — Ava', uv: 'Back at the workshop exactly 1 hour after my last stop. — S.' },
  { text: "Dear Santa, I'd like a camera so I can take pictures of you! — Noah" },
];
// Constellations in "screen" coordinates (x right, y up) as seen when facing the star-map wall and looking up.
const CONSTELLATIONS = [
  { name: 'Orion', rot: 90, pts: [[0, 1.0], [-0.45, 0.7], [0.45, 0.75], [-0.15, 0.05], [0, 0], [0.15, -0.05], [-0.4, -0.7], [0.5, -0.65]], lines: [[1, 0], [0, 2], [1, 3], [2, 5], [3, 4], [4, 5], [3, 6], [5, 7]] },
  { name: 'Big Dipper', rot: 0, pts: [[-0.9, 0.1], [-0.55, 0.2], [-0.25, 0.15], [0.05, 0.0], [0.15, -0.4], [0.65, -0.45], [0.7, -0.05]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  { name: 'Cassiopeia', rot: 270, pts: [[-0.8, 0.3], [-0.4, -0.25], [0, 0.1], [0.4, -0.3], [0.8, 0.25]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: 'Cygnus', rot: 180, pts: [[0, 0.55], [0, 0.25], [0, -0.15], [0, -0.95], [-0.6, 0.25], [0.6, 0.25]], lines: [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5]] },
];

export class Game {
  constructor(E) {
    this.E = E; this.ui = E.ui;
    this.step = 0;
    this.phone = { active: false, mode: 'photo', fov: 70 };
    this.photos = [];
    this.anims = [];
    this.billboards = [];
    this.recording = null;
    this.hasCode = false;
    this.frames = new Set();
    this.uvFound = new Set();
    this.flashlight = { owned: false, on: false, light: null };
    this.cal = { t: 0, o: 1, h: 12, pm: false };
    this.seq = [];
    this.starsCaptured = false;
    this.lastProgress = 0;
  }

  // ================= setup =================
  setup() {
    const { E } = this;
    this.buildCharacters();
    this.buildPresents();
    this.buildFrames();
    this.buildMail();
    this.buildLockbox();
    this.buildCalendar();
    this.buildRoom2();
    this.buildFinale();
    E.get('int_door_room2') && (this.doorRoom2 = E.pivotize(E.get('int_door_room2'), E.markerPos('pivot_door_room2')));
  }

  cutout(tex, w, h, pos) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }));
    m.position.set(pos.x, h / 2, pos.z);
    this.E.scene.add(m);
    this.billboards.push(m);
    return m;
  }

  buildCharacters() {
    const E = this.E;
    this.samChar = new Character(LOOKS.sam);
    this.samChar.placeAt(E.markerPos('marker_sam_intro'), Math.PI);
    this.samChar.holdPresent(true);
    E.scene.add(this.samChar.root);
    this.sam = this.samChar.root;
    this.chars = [this.samChar];
    E.addOccluder(this.sam);
    E.addClickable(this.sam, 'Talk to Sam', () => this.talkToSam());
    this.samLine = 0;
    // you, as seen by the front camera (only shown in selfie mode)
    this.avatar = new Character(LOOKS.visitor);
    this.avatar.selfieHold = true; // arm out, phone in hand
    this.avatar.root.traverse((o) => o.layers.set(2)); // only the front camera sees you
    this.avatar.root.visible = false; E.scene.add(this.avatar.root);
  }

  buildPresents() {
    const E = this.E;
    const track = E.worldBox(E.get('conveyor_track'));
    this.belt = { min: track.min.x + 0.3, max: track.max.x - 0.3 };
    this.present = E.groupAtCenter(E.get('int_present_orange'));
    const oldTag = E.get('int_present_tag'); if (oldTag) oldTag.visible = false;
    // our own tag plane with a readable code, on the present's front (+z) face
    const half = E.worldBox(E.get('int_present_orange')).getSize(new THREE.Vector3()).z / 2;
    this.tag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshStandardMaterial({ map: TX.wordTag(SAM_GUESSES.map((w) => ({ word: w, marks: scoreWord(w) }))), roughness: 0.6 }));
    this.tag.position.set(0, 0, half + 0.024); // in front of the ribbon
    this.present.add(this.tag);
    E.addOccluder(this.tag);
    this.beltItems = [this.present];
    for (let i = 1; i <= 4; i++) {
      const d = E.get(`int_present_decoy_0${i}`);
      if (d) this.beltItems.push(E.groupAtCenter(d));
    }
  }

  buildFrames() {
    const E = this.E;
    this._frames = renderSamFrames(E.renderer);
    const shrubs = E.nodes.filter((n) => /^shrub_\d+$/.test(n.name)).map((n) => E.worldCenter(n));
    this.frameMeshes = [0, 1, 2].map((i) => {
      const p = E.markerPos(`marker_frame_0${i + 1}`);
      const t = this._frames[i];
      // small prints lying in the plants, tipped up a little toward the open side, half tucked under the leaves
      const c = shrubs.length ? shrubs.reduce((a, b) => (a.distanceToSquared(p) < b.distanceToSquared(p) ? a : b)) : p.clone().add(new THREE.Vector3(-1, 0, 0));
      const out = new THREE.Vector3(p.x - c.x, 0, p.z - c.z).normalize();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.39), new THREE.MeshStandardMaterial({ map: t.tex, side: THREE.DoubleSide, roughness: 0.85 }));
      m.rotation.order = 'YXZ';
      m.rotation.y = Math.atan2(out.x, out.z) + (i - 1) * 0.35;
      m.rotation.x = -Math.PI / 2 + 0.45;
      m.position.set(p.x - out.x * 0.1, 0.1, p.z - out.z * 0.1);
      m.userData.url = t.canvas.toDataURL();
      E.scene.add(m); E.addOccluder(m);
      return m;
    });
  }

  buildMail() {
    const E = this.E;
    this.letterMeshes = LETTERS.map((L, j) => {
      const tx = TX.letter(L.text, L.uv);
      const p = E.markerPos(`marker_letter_0${j + 1}`);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.53), new THREE.MeshStandardMaterial({ map: tx.normal, roughness: 0.95, color: 0xbfb8ad }));
      m.rotation.x = -Math.PI / 2;
      m.userData = { ...m.userData, tx, home: new THREE.Vector3(p.x, p.y - 0.045, p.z), uv: !!L.uv, revealed: false, idx: j };
      m.visible = false;
      E.scene.add(m);
      E.addClickable(m, 'Read letter', () => this.ui.letter(m.userData.revealed ? tx.uvUrl : tx.normalUrl));
      return m;
    });
    // felt mailboxes replace the modelled boxes (same footprint); each in one kit colour
    const KITC = [[0xFB877E, 0xFFA2A3], [0x63A177, 0x8FC7A3], [0x202132, 0x3A3C55]];
    this.mailboxes = [1, 2, 3].map((i) => {
      const body = E.get(`mailbox_0${i}_body`), lid = E.get(`int_mailbox_0${i}_lid`);
      const b = E.worldBox(body);
      [body, lid, ...E.partsOf(lid)].forEach((o) => { if (o) o.visible = false; });
      const fm = feltMailbox({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2, front: b.max.z, length: b.max.z - b.min.z,
        accent: KITC[i - 1][0], accentLight: KITC[i - 1][1], number: i, emblem: MAIL_EMBLEM_URL });
      fm.door.name = `felt_mailbox_0${i}_door`;
      E.scene.add(fm.root);
      const mb = { g: fm.doorPivot, open: false, lid: fm.door, mouth: fm.mouth, flag: fm.flag };
      E.addClickable(fm.door, 'Open mailbox', () => this.openMailbox(i - 1));
      return mb;
    });
    ['dtl_mailbox_letters__paperCream', 'dtl_mailbox_inner__feltCoral', 'dtl_mailbox_bands__enamelRed', 'dtl_mailbox_flags__enamelRed', 'dtl_mailbox_flagpoles__darkMetal',
     'dtl_mailbox_slot_holes__black', 'dtl_mailbox_slots__brass', 'dtl_mailbox_plinths__darkMetal', 'dtl_mailbox_hinges__brass'].forEach((n) => { const o = E.named?.[n] || E.get(n); if (o) o.visible = false; });
  }

  buildLockbox() {
    const E = this.E;
    const lid = E.get('int_lockbox_lid');
    this.lockLid = E.pivotize(lid, E.markerPos('pivot_lockbox_lid'));
    this.lockOpen = false;
    const pad = E.get('int_keypad');
    this.lockTries = [];
    const tryOpen = () => {
      if (this.lockOpen) return;
      this.ui.wordLock({
        given: SAM_GUESSES.length, tries: this.lockTries, score: scoreWord,
        onSolve: () => {
          this.lockOpen = true;
          E.look?.wordFace?.(WORD);
          this.anim(0.8, (t) => { this.lockLid.rotation.x = -1.3 * t; });
          this.ui.toast('MAGIC! The lockbox clicks open.');
          E.addClickable(E.get('int_uv_flashlight'), 'Take UV flashlight', () => this.takeFlashlight());
          this.progress();
        },
        onOut: () => {
          this.lockTries = [];
          this.ui.toast('Out of tries — the lock resets. Check the tag in your Magic Capture photo (G).');
          this.samSay?.("Ooh, close! The tag shows my two guesses. And think: how did you catch that present?");
        },
      });
    };
    E.addClickable(pad, 'Word lock', tryOpen);
    E.addClickable(lid, 'Locked — solve the word lock', tryOpen);
  }

  buildCalendar() {
    const E = this.E;
    const front = (b) => b.max.z + 0.004;
    const plane = (box, tex, z) => {
      const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.x, s.y), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
      m.position.set(c.x, c.y, z ?? front(box)); E.scene.add(m); return m;
    };
    const monthBox = E.worldBox(E.get('cal_month_DEC'));
    plane(monthBox, TX.label('DECEMBER', { bg: '#E8826E', fg: '#FFF8F0' }).tex);

    this.tens = TX.label('0', { w: 256, h: 300, size: 220 });
    this.ones = TX.label('1', { w: 256, h: 300, size: 220 });
    const tensMesh = plane(E.worldBox(E.get('int_cal_day_tens')), this.tens.tex);
    const onesMesh = plane(E.worldBox(E.get('int_cal_day_ones')), this.ones.tex);
    const cycT = () => { this.cal.t = (this.cal.t + 1) % 4; this.tens.set(String(this.cal.t)); };
    const cycO = () => { this.cal.o = (this.cal.o + 1) % 10; this.ones.set(String(this.cal.o)); };
    E.addClickable(tensMesh, 'Flip tens digit', cycT); E.addClickable(E.get('int_cal_day_tens'), 'Flip tens digit', cycT);
    E.addClickable(onesMesh, 'Flip ones digit', cycO); E.addClickable(E.get('int_cal_day_ones'), 'Flip ones digit', cycO);

    const faceBox = E.worldBox(E.get('clock_face'));
    const fc = faceBox.getCenter(new THREE.Vector3());
    const r = faceBox.getSize(new THREE.Vector3()).x / 2;
    const face = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 48), new THREE.MeshStandardMaterial({ map: TX.clockFace(), roughness: 0.5 }));
    face.position.set(fc.x, fc.y, faceBox.max.z + 0.002); E.scene.add(face);
    const hourHand = E.get('int_clock_hour');
    const pv = E.markerPos('pivot_clock');
    this.hourPivot = E.pivotize(hourHand, new THREE.Vector3(pv.x, pv.y, hourHand ? E.worldCenter(hourHand).z : pv.z));
    const advHour = () => { this.cal.h = (this.cal.h % 12) + 1; this.hourPivot.rotation.z = -(this.cal.h % 12) * (Math.PI / 6); };
    [face, hourHand, E.get('int_clock_minute'), E.get('clock_face')].forEach((o) => o && E.addClickable(o, 'Turn the hour hand', advHour));

    this.ampm = TX.label('AM', { w: 256, h: 160, size: 110, bg: '#6F7A5E', fg: '#F5F2EB' });
    const apMesh = plane(E.worldBox(E.get('int_ampm_switch')), this.ampm.tex);
    const tog = () => { this.cal.pm = !this.cal.pm; this.ampm.set(this.cal.pm ? 'PM' : 'AM'); };
    E.addClickable(apMesh, 'Switch AM / PM', tog); E.addClickable(E.get('int_ampm_switch'), 'Switch AM / PM', tog);
    this.calendar = E.get('calendar_frame');
  }

  buildRoom2() {
    const E = this.E;
    const c = E.markerPos('marker_star_center');
    const ceilY = E.worldBox(E.get('room2_ceiling')).min.y - 0.02;
    // screen (sx right, sy up) when facing the west wall and looking up → world
    const toWorld = (sx, sy) => new THREE.Vector3(c.x - sy, ceilY, c.z - sx);
    const cells = [[-1.4, 1.3], [1.4, 1.3], [-1.4, -1.3], [1.4, -1.3]];
    // shuffle which cell each constellation sits in so the order isn't 1-2-3-4
    const cellOf = [3, 0, 2, 1];
    const bright = [], faint = [], lines = [];
    CONSTELLATIONS.forEach((k, i) => {
      const [ox, oy] = cells[cellOf[i]];
      const a = (k.rot * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const W = k.pts.map(([x, y]) => toWorld(ox + (x * ca + y * sa) * 0.9, oy + (-x * sa + y * ca) * 0.9));
      W.forEach((p, j) => (j < 2 ? bright : faint).push(p));
      k.lines.forEach(([p, q]) => lines.push(W[p], W[q]));
    });
    for (let i = 0; i < 70; i++) faint.push(new THREE.Vector3(c.x + (Math.random() - 0.5) * 5.6, ceilY, c.z + (Math.random() - 0.5) * 5.6));
    const dot = TX.canvasTex(64, 64, (g) => {
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, '#fff'); grd.addColorStop(0.35, 'rgba(255,255,255,.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    }).tex;
    const pts = (arr, size, op) => {
      const g = new THREE.BufferGeometry().setFromPoints(arr);
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, map: dot, size: size * 1.1, transparent: true, opacity: op, depthWrite: false, fog: false }));
      E.scene.add(p); return p;
    };
    this.starsBright = pts(bright, 0.06, 0.55);
    this.starsFaint = pts(faint, 0.07, 1);
    const lg = new THREE.BufferGeometry().setFromPoints(lines);
    this.starLines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.35, fog: false }));
    E.scene.add(this.starLines);
    this.starsFaint.visible = this.starLines.visible = false;
    // only the phone's camera sees these (Night Sight)
    [this.starsFaint, this.starLines].forEach((o) => o.traverse((c) => c.layers.set(3)));
    this.starTarget = E.get('marker_star_center');

    // star map on the west wall (self-lit so it reads in the dark)
    const sb = E.worldBox(E.get('starmap_panel'));
    const sz = sb.getSize(new THREE.Vector3()), sc = sb.getCenter(new THREE.Vector3());
    const map = new THREE.Mesh(new THREE.PlaneGeometry(sz.z, sz.y), new THREE.MeshBasicMaterial({ map: TX.starMap(CONSTELLATIONS), color: 0x9a9a9a, fog: false }));
    map.rotation.y = Math.PI / 2; map.position.set(sb.max.x + 0.004, sc.y, sc.z);
    E.scene.add(map);

    // console
    ['up', 'down', 'left', 'right', 'reset'].forEach((n) => {
      const b = E.get('int_btn_' + n);
      if (!b) return;
      const g = E.groupAtCenter(b);
      E.addClickable(b, n === 'reset' ? 'Reset course' : `Steer ${ARROW[n]}`, () => this.pressButton(n, g));
    });
  }

  buildFinale() {
    const E = this.E;
    this.sleigh = E.groupAtCenter(E.get('sleigh_placeholder'));
    E.nodes.filter((n) => n.name.startsWith('sleigh_') && n.name !== 'sleigh_placeholder').forEach((n) => this.sleigh.attach(n));
    this.sleigh.visible = false;
    this.exitL = E.pivotize(E.get('int_exit_door_L'), E.markerPos('pivot_exit_door_L'));
    this.exitR = E.pivotize(E.get('int_exit_door_R'), E.markerPos('pivot_exit_door_R'));
    this.crowdChars = [LOOKS.elfA, LOOKS.elfB, LOOKS.elfC, LOOKS.elfD].map((look, i) => {
      const c = new Character(look);
      c.placeAt(E.markerPos(`marker_elf_0${i + 1}`), 0);
      c.root.visible = false; E.scene.add(c.root); this.chars.push(c);
      return c;
    });
    this.santaChar = new Character(LOOKS.santa);
    this.santaChar.placeAt(E.markerPos('marker_santa'), Math.PI);
    this.santaChar.root.visible = false; E.scene.add(this.santaChar.root); this.chars.push(this.santaChar);
    this.santa = this.santaChar.root;
    this.crowd = [...this.crowdChars.map((c) => c.root), this.santa];
    this.crowd.forEach((m) => E.addOccluder(m));
  }

  // ================= flow =================
  begin() {
    if (this.step) return;
    this.startTime = performance.now();
    this.enterStep(1);
    const say = (t, ms) => this.samSay(t, ms);
    say("Hi! I'm Sam, one of Santa's elves. Welcome to the workshop!");
    say("Something's off tonight — Christmas might be in trouble.");
    say('Photograph anything suspicious, collect clues, and solve the puzzles. Your Pixel is your best tool.', 4500);
    say('Let\'s practise: right-click to raise your Pixel and take a photo of me.', 5000);
  }

  samSay(text, ms = 3800) { this.ui.say('Sam', text, ms); this.samChar.talk(ms / 1000); }
  talkToSam() {
    const LINES = {
      1: ['Over here! Right-click to raise your Pixel and take my photo.'],
      2: ["Busy, busy! These presents won't wrap themselves.", 'That navy one with the silver stars, up on the line? Rare. Very rare.'],
      3: ["I'm sure I'm forgetting something… what was it?", "I've been rushing around all day — bits of me are probably all over the workshop."],
      4: ['Letters, letters, so many letters…', 'Santa always hides his schedule somewhere clever.'],
      5: ['Did you work it out? Put it on the big calendar!'],
      6: ['Hurry — Santa needs you in the sky room!'],
      7: ['We did it! Picture time!'],
    };
    const key = Math.min(7, Math.floor(this.step)) || 1;
    const opts = LINES[key];
    const line = opts[this.samLine++ % opts.length];
    const wasWorking = this.samChar.mode === 'work';
    if (wasWorking) this.samChar.idle();
    this.samSay(line, 3200);
    if (wasWorking) setTimeout(() => { if (this.samChar.mode === 'idle' && this.step >= 2 && this.step <= 4) this.samChar.work(this.samWorkYaw); }, 3300);
  }

  enterStep(n) {
    this.step = n;
    this.ui.objective(OBJECTIVES[n]);
    this.progress();
    if (n === 3) this.checkFrames();
  }
  progress() { this.lastProgress = performance.now(); this.hinted = false; }

  // ================= input =================
  onMouse(button) {
    if (button === 2) return this.togglePhone();
    if (button === 0) return this.phone.active ? this.shutter() : this.E.interact();
  }
  onWheel(dy) {
    if (!this.phone.active) return;
    this.phone.fov = THREE.MathUtils.clamp(this.phone.fov + dy * 0.02, 18, 70);
    this.applyFov();
  }
  onKey(e) {
    const modes = { Digit1: 'photo', Digit2: 'magic', Digit3: 'night', Digit4: 'selfie' };
    if (modes[e.code]) { if (!this.phone.active) this.togglePhone(); this.setMode(modes[e.code]); }
    else if (e.code === 'KeyE') this.E.interact();
    else if (e.code === 'KeyF') this.toggleFlashlight();
    else if (e.code === 'KeyG') this.ui.gallery(this.photos);
  }

  togglePhone() {
    if (this.recording) return;
    this.phone.active = !this.phone.active;
    if (!this.phone.active) this.phone.fov = 70;
    this.applyFov();
    this.setMode(this.phone.mode);
  }
  setMode(m) {
    if (this.recording) return;
    this.phone.mode = m;
    this.E.night = this.phone.active && m === 'night';
    this.ui.viewfinder(this.phone.active, m, 70 / this.phone.fov);
  }
  applyFov() {
    this.E.setZoom(70 / this.phone.fov); // zoom is the phone camera's; your eyes stay at 70°
    this.ui.viewfinder(this.phone.active, this.phone.mode, 70 / this.phone.fov);
  }

  // ================= camera =================
  addPhoto(url, label) { this.photos.push({ url, label }); this.ui.photoCount(this.photos.length); this.ui.thumb(url); }

  shutter() {
    if (this.recording) return;
    const { E, ui } = this;
    const mode = this.phone.mode;
    if (mode === 'magic') return this.startRecording();
    if (mode === 'selfie') return this.selfie();

    const sees = (o, opt) => E.inShot(o, opt);
    const presentSeen = this.step >= 2 && !this.hasCode && sees(this.present, { maxDist: 10, margin: 0.85 });
    const url = E.snapshot({ filter: presentSeen ? 'blur(5px)' : '' });
    ui.flash();
    let label = mode === 'night' ? 'Night Sight' : 'Photo';

    if (this.step === 1 && sees(this.sam, { maxDist: 7 })) { label = 'Sam'; this.samPhotographed(); }
    if (presentSeen) {
      label = 'Blurry present';
      ui.notify('Proactive Assistance', 'Too fast — the tag is just a blur. <b>Magic Capture</b> (press 2) can catch the moment for you.');
    }
    this.frameMeshes.forEach((m, i) => {
      if (!this.frames.has(i) && sees(m, { maxDist: 5, margin: 0.8 })) { this.frames.add(i); label = `Sam? (${this.frames.size}/3)`; ui.toast(`Found a stop-motion frame of Sam (${this.frames.size}/3).`); this.progress(); }
    });
    if (this.step === 3) this.checkFrames();
    this.letterMeshes.forEach((m) => {
      if (m.userData.uv && m.userData.revealed && !this.uvFound.has(m.userData.idx) && sees(m, { maxDist: 3, margin: 0.8 })) {
        this.uvFound.add(m.userData.idx); label = 'Secret note';
        ui.toast(`Secret note captured (${this.uvFound.size}/2).`); this.progress();
        if (this.uvFound.size === 2 && this.step === 4) {
          ui.notify('Proactive Assistance', 'You have two notes from Santa. Looks like enough to work out the meeting time.');
          this.toggleFlashlight(false);
          this.enterStep(5);
        }
      }
    });
    if (this.step === 5 && sees(this.calendar, { maxDist: 8, margin: 0.85 })) { label = 'Calendar'; this.checkCalendar(); }
    if (this.step === 6 && E.zone() === 'room2' && sees(this.starTarget, { los: false, force: true, maxDist: 6, margin: 0.9 })) {
      if (mode === 'night') {
        label = 'Night sky';
        this.starsPhoto = url; // pulled up on the phone at the console
        if (!this.starsCaptured) { this.starsCaptured = true; ui.toast('Night Sight: the constellations are crystal clear. Compare them with the star map.'); this.progress(); }
      } else ui.notify('Proactive Assistance', "It's too dark to see the stars. Try <b>Night Sight</b> (press 3).");
    }
    this.addPhoto(url, label);
  }

  startRecording() {
    this.ui.sound('start');
    this.recording = { t: 0, next: 0, frames: [] };
    this.ui.recording(true, 0);
  }
  updateRecording(dt) {
    const r = this.recording;
    r.t += dt;
    this.ui.recording(true, r.t);
    if (r.t >= r.next) {
      r.next += 0.08;
      const inFrame = this.E.inShot(this.present, { maxDist: 10, margin: 0.85 });
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(this.tag.getWorldQuaternion(new THREE.Quaternion()));
      const toCam = this.E.camera.position.clone().sub(this.tag.getWorldPosition(new THREE.Vector3())).normalize();
      n.y = 0; toCam.y = 0; // compare in plan: the player is always looking up at the line
      const facing = n.normalize().dot(toCam.normalize());
      r.frames.push({ url: this.E.snapshot({ w: 960 }), inFrame, facing, score: inFrame ? 1 + facing : facing - 3 });
    }
    if (r.t >= 3) this.finishRecording();
  }
  finishRecording() {
    const r = this.recording; this.recording = null;
    this.ui.recording(false);
    this.ui.sound('stop'); this.ui.flash();
    // pick 5 best, at least 3 samples apart so they aren't near-duplicates
    const sorted = r.frames.map((f, i) => ({ ...f, i })).sort((a, b) => b.score - a.score);
    const picks = [];
    for (const f of sorted) { if (picks.every((p) => Math.abs(p.i - f.i) >= 3)) picks.push(f); if (picks.length === 5) break; }
    const best = picks[0];
    const success = !this.hasCode && best && best.inFrame && best.facing > 0.9;
    picks.forEach((p, i) => this.addPhoto(p.url, i === 0 && success ? 'Present tag (Magic Capture)' : 'Magic Capture'));
    // Zoom Enhance: on a good capture, Gemini also makes a sharp close-up of the tag
    const enhanced = success ? this.zoomEnhance() : null;
    if (enhanced) this.addPhoto(enhanced, 'Zoom Enhance · present tag');
    this.ui.picker(picks, () => {
      if (success) {
        this.hasCode = true;
        this.ui.notify('Photos', 'Zoom Enhance sharpened the tag — it shows Sam\'s two guesses at the word lock. It\'s saved in Photos (G).');
        if (this.step === 2) {
          this.enterStep(3);
          setTimeout(() => this.ui.toast('Something rustled in the bushes…'), 2500);
        }
      } else if (!this.hasCode && this.step >= 2 && r.frames.some((f) => f.inFrame)) {
        this.ui.notify('Proactive Assistance', 'Close! Zoom in (wheel) and keep the present in the middle of the frame while it records.');
      }
    }, { enhanced });
  }

  // sharp, high-resolution close-up of the present's tag, rendered square-on (Zoom Enhance)
  zoomEnhance() {
    const { E } = this, tag = this.tag;
    tag.updateWorldMatrix(true, false);
    const c = tag.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(0, 0, 1).transformDirection(tag.matrixWorld);
    const cam = new THREE.PerspectiveCamera(16, 2, 0.02, 20);
    cam.position.copy(c).addScaledVector(n, 0.95); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld();
    return E.snapshot({ w: 1400, cam });
  }

  selfie() {
    const { E, ui } = this;
    this.updateSelfie(0);
    const count = this.crowd.filter((m) => m.visible && E.inShot(m, { cam: E.selfieCam, maxDist: 10, margin: 1, los: false })).length;
    const url = E.snapshot({});
    ui.flash();
    this.addPhoto(url, 'Selfie');
    if (this.step !== 7) return;
    if (count >= 2) this.finish(url);
    else ui.toast('Turn so Santa and the elves are behind you!');
  }

  // ================= steps =================
  samPhotographed() {
    this.progress();
    this.samSay("Nice shot! Okay, back to wrapping — psst, see that navy present with the silver stars up on the line? That one's special.", 5000);
    this.samWorkYaw = Math.atan2(0.65, 0.4);
    setTimeout(() => {
      this.samChar.holdPresent(false);
      this.samChar.walkTo([new THREE.Vector3(3.8, 0, -3.9)], () => this.samChar.work(this.samWorkYaw));
      this.enterStep(2);
    }, 3500);
  }

  checkFrames() {
    if (this.step !== 3 || this.frames.size < 3 || this.framesDone) return;
    this.framesDone = true;
    setTimeout(() => this.ui.card({
      title: 'These photos look like Sam',
      body: 'Turn your 3 photos into a stop-motion animation?',
      actions: [{ label: 'Not now' , onClick: () => { this.framesDone = false; } }, { label: 'Create animation', primary: true, onClick: () => this.showAnimation() }],
    }), 600);
  }
  showAnimation() {
    this.ui.animationCard({
      title: 'Stop-motion: Sam',
      frames: this.frameMeshes.map((m) => m.userData.url),
      html: `<div class="card-body">Proactive Assistance linked this to a message from Sam:</div>
             <div class="bubble"><small>Messages · Sam · Yesterday 9:41 PM</small>Santa told me when we're meeting tonight and I totally forgot 😱 He always writes his schedule on the kids' letters in secret ink…</div>`,
      actions: [{ label: 'Got it', primary: true, onClick: () => this.enterStep(4) }],
    });
  }

  openMailbox(i) {
    const mb = this.mailboxes[i];
    if (mb.open) return;
    mb.open = true;
    this.E.removeClickable(mb.lid);
    this.anim(0.6, (t) => { mb.g.rotation.x = 1.2 * Math.sin(t * Math.PI / 2); }); // the door drops forward
    this.anim(0.9, (t) => { mb.flag.rotation.x = Math.sin(t * Math.PI * 3) * 0.25 * (1 - t); });  // the flag wobbles
    const start = mb.mouth;
    [i * 2, i * 2 + 1].forEach((j, k) => {
      const m = this.letterMeshes[j];
      m.visible = true;
      const home = m.userData.home;
      setTimeout(() => this.anim(0.6, (t) => { m.position.lerpVectors(start, home, t); m.position.y += Math.sin(t * Math.PI) * 0.3; }), 300 + k * 250);
    });
    this.progress();
  }

  takeFlashlight() {
    const { E } = this;
    const f = E.get('int_uv_flashlight');
    f.visible = false; E.partsOf(f).forEach((p) => { p.visible = false; }); E.removeClickable(f);
    this.flashlight.owned = true;
    const spot = new THREE.SpotLight(0x8a4dff, 4, 6, 0.3, 0.5, 2);
    spot.position.set(0.15, -0.15, 0);
    spot.target.position.set(0, 0, -1);
    E.camera.add(spot); E.camera.add(spot.target);
    spot.visible = false;
    this.flashlight.light = spot;
    this.ui.notify('Pixel Camera', 'You picked up a <b>UV flashlight</b>. Press <b>F</b> to switch it on.');
    this.toggleFlashlight(true);
    this.progress();
  }
  toggleFlashlight(force) {
    if (!this.flashlight.owned) return;
    this.flashlight.on = force ?? !this.flashlight.on;
    this.flashlight.light.visible = this.flashlight.on;
  }
  updateUV() {
    const cam = this.E.camera;
    const fwd = cam.getWorldDirection(new THREE.Vector3());
    this.letterMeshes.forEach((m) => {
      if (!m.userData.uv || !m.visible) return;
      let rev = false;
      if (this.flashlight.on) {
        const v = m.getWorldPosition(new THREE.Vector3()).sub(cam.position);
        const d = v.length();
        rev = d < 3 && v.normalize().dot(fwd) > 0.95;
      }
      if (rev !== m.userData.revealed) {
        m.userData.revealed = rev;
        m.material.map = rev ? m.userData.tx.uv : m.userData.tx.normal;
        m.material.emissiveMap = rev ? m.userData.tx.uv : null; // secret ink glows under UV
        m.material.emissive.setHex(rev ? 0xffffff : 0x000000);
        m.material.emissiveIntensity = 0.9;
        m.material.needsUpdate = true;
      }
    });
  }

  checkCalendar() {
    const day = this.cal.t * 10 + this.cal.o;
    const ok = day === MEETING.day && this.cal.h === MEETING.hour && this.cal.pm === MEETING.pm;
    this.progress();
    if (!ok) {
      this.ui.message('Sam', 'Hmm… that doesn\'t sound right. Check Santa\'s notes again?');
      return;
    }
    setTimeout(() => this.ui.card({
      app: 'Proactive Assistance',
      title: 'Add to Calendar?',
      html: `<div class="bubble"><small>Google Calendar</small><b>Meet Santa</b><br>Thu, Dec 24 · 11:00 PM<br>Santa's Workshop</div>`,
      actions: [{ label: 'Add to Calendar', primary: true, onClick: () => this.ui.card({
        app: 'Proactive Assistance',
        title: 'Email Sam the details?',
        html: `<div class="bubble"><small>To: Sam</small>Hi Sam! Found it — you're meeting Santa on Dec 24 at 11:00 PM at the workshop. 🎄</div>`,
        actions: [{ label: 'Send', primary: true, onClick: () => this.meetingScheduled() }],
      }) }],
    }), 500);
  }
  meetingScheduled() {
    const { E, ui } = this;
    const p = E.markerPos('marker_sam_thanks');
    this.samSay('Wait — is that the email? Coming!', 2200);
    this.samChar.walkTo([new THREE.Vector3(1.0, 0, -5.4), new THREE.Vector3(p.x, 0, p.z)], () => {
      this.samChar.idle();
      this.samSay('You found it! Dec 24, 11 PM — I would have missed Santa completely. THANK YOU!', 4500);
      setTimeout(() => {
        ui.message('Santa', "Ho ho… oh no. The fog is so thick I can't find the workshop! Can anyone guide my sleigh? 🦌");
        this.samSay("Santa's lost?! Quick — the sky room is open. Guide him home! I'll get the landing spot ready.", 5000);
        this.anim(1.2, (t) => { this.doorRoom2.rotation.y = 1.45 * t; });
        E.setCollider('door_room2', false);
        this.enterStep(6);
      }, 4800);
    }, 1.7);
  }

  pressButton(n, g) {
    const { ui } = this;
    g.userData.baseY ??= g.position.y;
    this.anim(0.25, (t) => { g.position.y = g.userData.baseY - Math.sin(t * Math.PI) * 0.02; });
    if (this.step !== 6) return ui.toast('The console is dark. Nothing happens.');
    if (n === 'reset') { this.seq = []; return ui.toast('Course cleared.'); }
    this.seq.push(n);
    ui.toast('Sleigh course: ' + this.seq.map((s) => ARROW[s]).join(' '), 2500);
    if (this.seq.length < 4) return;
    const ok = this.seq.every((s, i) => s === COURSE[i]);
    this.seq = [];
    this.progress();
    if (!ok) return ui.message('Santa', 'Whoa — that took me the wrong way! Let\'s try again.');
    this.landSleigh();
  }

  landSleigh() {
    const { E, ui } = this;
    this.step = 6.5;
    ui.message('Santa', 'I can see the lights! Coming in to land… 🛷');
    const base = this.sleigh.position.y;
    this.sleigh.visible = true;
    // it's an indoor set: the sleigh is flown in from the ceiling on two cables, like a stage rig
    const cables = [-0.9, 0.9].map((dx) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 6), new THREE.MeshStandardMaterial({ color: 0x8a867c })); c.position.set(dx, 3.6, 0); this.sleigh.add(c); return c; });
    this.anim(4, (t) => { const e = 1 - (1 - t) * (1 - t); this.sleigh.position.y = base + (1 - e) * 2.7; }, () => {
      cables.forEach((c) => this.sleigh.remove(c));
      this.anim(1.6, (t) => { this.exitL.rotation.y = -2.75 * t; this.exitR.rotation.y = 2.75 * t; }); // swing back against the wall
      E.setCollider('exit_doors', false);
      this.crowd.forEach((m) => { m.visible = true; });
      this.crowdChars.forEach((c) => c.cheer());
      const sp = E.markerPos('marker_santa');
      this.samChar.placeAt(new THREE.Vector3(sp.x - 1.1, 0, sp.z), Math.PI);
      this.sam.visible = true;
      this.samChar.cheer();
      if (!this.crowd.includes(this.sam)) this.crowd.push(this.sam);
      this.santaChar.talk(5);
      ui.say('Santa', 'Ho ho ho! You saved Christmas! Come here — let\'s take a picture together!', 5000);
      this.enterStep(7);
    });
  }

  finish(selfieUrl) {
    this.step = 8;
    this.ui.objective(OBJECTIVES[8]);
    const secs = Math.round((performance.now() - this.startTime) / 1000);
    TX.keepsake(selfieUrl, (url) => {
      this.ui.card({
        app: 'Quick Share',
        title: 'Your keepsake is ready',
        img: url,
        body: `Escaped in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. Scan to save it to your phone (QR comes with the hosted version) — or download it below.`,
        actions: [
          { label: 'Download', keepOpen: true, onClick: () => { const a = document.createElement('a'); a.href = url; a.download = 'pixel-workshop-keepsake.jpg'; a.click(); } },
          { label: 'Done', primary: true },
        ],
      });
    });
  }

  // selfie mode: render from a front camera held at arm's length, looking back at you
  updateSelfie(dt) {
    const cam = this.E.camera;
    const selfie = this.phone.active && this.phone.mode === 'selfie';
    this.E.selfie = selfie; this.avatar.root.visible = selfie;
    if (!selfie) return;
    const f = cam.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize();
    const rgt = new THREE.Vector3(-f.z, 0, f.x);
    this.avatar.root.position.set(cam.position.x, 0, cam.position.z);
    const sc = this.E.selfieCam;
    // arm's length, but never through a wall or door: pull in if something is in the way
    const head = new THREE.Vector3(cam.position.x, 1.6, cam.position.z);
    const want = new THREE.Vector3(f.x * 1.25 + rgt.x * 0.18, 0.12, f.z * 1.25 + rgt.z * 0.18);
    this._selfieRay ??= new THREE.Raycaster();
    this._selfieRay.set(head, want.clone().normalize()); this._selfieRay.far = want.length();
    const hit = this._selfieRay.intersectObjects(this.E.occluders, false).find((h) => { for (let o = h.object; o; o = o.parent) if (!o.visible || o === this.avatar.root) return false; return true; });
    const k = hit ? Math.max(0.45, hit.distance - 0.15) / want.length() : 1;
    sc.position.copy(head).addScaledVector(want, k);
    sc.lookAt(cam.position.x - rgt.x * 0.1, 1.38, cam.position.z - rgt.z * 0.1);
    sc.updateMatrixWorld();
    this.avatar.update(dt, sc);
  }

  // ================= per-frame =================
  anim(dur, fn, done) { this.anims.push({ t: 0, dur, fn, done }); }

  update(dt) {
    const cam = this.E.camera;
    // conveyor
    for (const g of this.beltItems) {
      g.position.x += 0.55 * dt;
      if (g.position.x > this.belt.max) g.position.x = this.belt.min;
    }
    this.present.rotation.y += dt * ((Math.PI * 2) / 1.4);
    for (let i = 1; i < this.beltItems.length; i++) this.beltItems[i].rotation.y += dt * 0.5;
    // cut-outs face the player
    for (const m of this.billboards) m.rotation.y = Math.atan2(cam.position.x - m.position.x, cam.position.z - m.position.z);
    for (const c of this.chars) c.update(dt, cam);
    this.updateSelfie(dt);
    // at the sleigh console: hold the Night Sight photo up on the phone while steering
    if (this.E.hud) {
      this.consolePos ??= this.E.worldCenter(this.E.get('console_base'));
      const near = this.step === 6 && this.starsPhoto && this.E.zone() === 'room2' && Math.hypot(cam.position.x - this.consolePos.x, cam.position.z - this.consolePos.z) < 2.4;
      this.E.hud.setRef(near ? this.starsPhoto : null);
      if (near && !this.refTold) { this.refTold = true; this.ui.notify('Proactive Assistance', 'Your Night Sight photo is up on your phone — compare each constellation with the star map while you steer.'); }
    }
    // once you're inside the sky room, its door swings shut behind you (Sam heads off to the landing spot)
    if (this.step === 6 && !this.room2Closed && cam.position.z < -9.6 && this.E.zone() === 'room2') {
      this.room2Closed = true;
      this.ui.toast('The door swings shut behind you.');
      this.anim(1.2, (t) => { this.doorRoom2.rotation.y = 1.45 * (1 - t); }, () => {
        this.E.setCollider('door_room2', true);
        this.ui.sound('stop');
        this.sam.visible = false; this.samChar.idle();
        const sp = this.E.markerPos('marker_santa');
        this.samChar.placeAt(new THREE.Vector3(sp.x - 1.1, 0, sp.z), Math.PI);
      });
    }
    // tweens
    for (const a of this.anims) { a.t = Math.min(1, a.t + dt / a.dur); a.fn(a.t); if (a.t >= 1) a.done?.(); }
    this.anims = this.anims.filter((a) => a.t < 1);
    if (this.recording) this.updateRecording(dt);
    this.updateUV();
    // Night Sight preview shows the faint stars
    this.starsFaint.visible = this.starLines.visible = this.E.night;
    // hints
    if (this.step >= 1 && this.step <= 7 && !this.hinted && performance.now() - this.lastProgress > 75000 && HINTS[this.step]) {
      this.hinted = true;
      this.ui.message('Sam', HINTS[this.step]);
    }
  }
}
