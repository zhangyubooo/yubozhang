// Placeholder art drawn with <canvas>. Swap these for real PNGs from the illustration team later.
import * as THREE from 'three';

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, canvas: c, g, redraw(fn) { g.clearRect(0, 0, w, h); fn(g, w, h); tex.needsUpdate = true; } };
}

const FONT = '"Google Sans", Roboto, "Segoe UI", sans-serif';

function wrap(g, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) g.fillText(line, x, y);
  return y;
}

// ---- characters (paper cut-outs) ----
export function drawElf(g, w, h, { body = '#63A177', hat = '#E46A62', label = '', santa = false, pose = 'wave', gift = false } = {}) {
  const cx = w / 2;
  g.lineWidth = 6; g.strokeStyle = '#1f1f1f';
  // body
  g.fillStyle = body;
  g.beginPath(); g.ellipse(cx, h * 0.66, w * 0.3, h * 0.25, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  if (santa) { g.fillStyle = '#110E1E'; g.fillRect(cx - w * 0.3, h * 0.66, w * 0.6, h * 0.05); g.fillStyle = '#FFA2A3'; g.fillRect(cx - w * 0.05, h * 0.655, w * 0.1, h * 0.06); }
  // arms
  g.beginPath();
  if (pose === 'wave') { g.moveTo(cx + w * 0.25, h * 0.55); g.lineTo(cx + w * 0.42, h * 0.38); }
  else { g.moveTo(cx + w * 0.25, h * 0.55); g.lineTo(cx + w * 0.42, h * 0.62); }
  g.moveTo(cx - w * 0.25, h * 0.55); g.lineTo(cx - w * 0.42, h * 0.62);
  g.stroke();
  // head
  g.fillStyle = '#f6d2b5';
  g.beginPath(); g.arc(cx, h * 0.34, w * 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
  if (santa) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx, h * 0.42, w * 0.22, h * 0.1, 0, 0, Math.PI); g.fill(); g.stroke(); }
  else { g.fillStyle = '#f6d2b5'; [-1, 1].forEach((s) => { g.beginPath(); g.moveTo(cx + s * w * 0.18, h * 0.32); g.lineTo(cx + s * w * 0.3, h * 0.27); g.lineTo(cx + s * w * 0.19, h * 0.37); g.fill(); g.stroke(); }); }
  // face
  g.fillStyle = '#1f1f1f';
  g.beginPath(); g.arc(cx - w * 0.07, h * 0.33, 6, 0, Math.PI * 2); g.arc(cx + w * 0.07, h * 0.33, 6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx, h * 0.36, w * 0.07, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  // hat
  g.fillStyle = hat;
  g.beginPath(); g.moveTo(cx - w * 0.22, h * 0.26); g.lineTo(cx + w * 0.22, h * 0.26); g.lineTo(cx + w * 0.05, h * 0.04); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + w * 0.05, h * 0.04, w * 0.05, 0, Math.PI * 2); g.fill(); g.stroke();
  if (gift) { // the orange present Sam is holding
    const bx = cx - w * 0.46, by = h * 0.56, bs = w * 0.2;
    g.fillStyle = '#202132'; g.fillRect(bx, by, bs, bs); g.strokeRect(bx, by, bs, bs);
    g.fillStyle = '#FFA2A3'; g.fillRect(bx + bs * 0.42, by, bs * 0.16, bs); g.fillRect(bx, by + bs * 0.42, bs, bs * 0.16);
    g.beginPath(); g.ellipse(bx + bs * 0.35, by - 6, 12, 7, -0.5, 0, 7); g.ellipse(bx + bs * 0.65, by - 6, 12, 7, 0.5, 0, 7); g.fill(); g.stroke();
  }
  if (label) {
    g.fillStyle = '#fff'; g.strokeStyle = '#1f1f1f'; g.lineWidth = 4;
    g.font = `bold ${Math.round(w * 0.11)}px ${FONT}`; g.textAlign = 'center';
    g.strokeText(label, cx, h * 0.97); g.fillText(label, cx, h * 0.97);
  }
}
export const elf = (opts) => canvasTex(512, 768, (g, w, h) => drawElf(g, w, h, opts)).tex;

// stop-motion frame of Sam with film-strip border; i = 0..2
export function drawSamFrame(g, w, h, i) {
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#F4F9F7'; g.fillRect(w * 0.12, h * 0.06, w * 0.76, h * 0.88);
  g.fillStyle = '#F4F9F7';
  for (let y = h * 0.05; y < h; y += h * 0.1) { g.fillRect(w * 0.025, y, w * 0.06, h * 0.05); g.fillRect(w * 0.915, y, w * 0.06, h * 0.05); }
  g.save();
  g.beginPath(); g.rect(w * 0.12, h * 0.06, w * 0.76, h * 0.88); g.clip();
  // mailbox on the right
  g.fillStyle = '#E46A62'; g.strokeStyle = '#1f1f1f'; g.lineWidth = 4;
  g.fillRect(w * 0.6, h * 0.5, w * 0.24, h * 0.36); g.strokeRect(w * 0.6, h * 0.5, w * 0.24, h * 0.36);
  g.fillStyle = '#fff'; g.font = `bold ${w * 0.06}px ${FONT}`; g.textAlign = 'center'; g.fillText('M', w * 0.72, h * 0.72);
  // Sam moves closer each frame
  const sx = [0.1, 0.22, 0.32][i];
  g.translate(w * sx, h * 0.22);
  drawElf(g, w * 0.5, h * 0.7, { pose: i === 0 ? 'wave' : 'hold' });
  g.restore();
  // flashlight + beam
  const fx = w * ([0.48, 0.58, 0.66][i]), fy = h * ([0.5, 0.6, 0.55][i]);
  g.fillStyle = '#FFA2A3'; g.fillRect(fx - 10, fy - 6, 34, 12);
  if (i === 2) { g.fillStyle = 'rgba(150,90,255,.55)'; g.beginPath(); g.moveTo(fx + 24, fy); g.lineTo(w * 0.86, h * 0.48); g.lineTo(w * 0.86, h * 0.64); g.fill(); }
  g.fillStyle = '#111'; g.font = `bold ${w * 0.07}px ${FONT}`; g.textAlign = 'left';
  g.fillText(`${i + 1}/3`, w * 0.15, h * 0.13);
}
export const samFrame = (i) => canvasTex(384, 576, (g, w, h) => drawSamFrame(g, w, h, i));

// ---- props ----
// word-lock colours (from the colour kit): right spot, wrong spot, not in the word
export const WORD_COL = { g: '#63A177', y: '#FB877E', b: '#3A3C55' };
// The rare present's tag: Sam's unfinished word game — two guesses with their colour feedback.
export const wordTag = (rows) => canvasTex(512, 300, (g, w, h) => {
  g.fillStyle = '#F4F9F7'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#E46A62'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#110E1E'; g.font = `bold 30px ${FONT}`; g.textAlign = 'center';
  g.fillText("SAM'S WORD LOCK  ·  2 / 6", w / 2, 50);
  const T = 66, gap = 9, x0 = (w - (T * 5 + gap * 4)) / 2;
  rows.forEach(({ word, marks }, r) => {
    for (let i = 0; i < 5; i++) {
      const x = x0 + i * (T + gap), y = 68 + r * (T + gap);
      g.fillStyle = WORD_COL[marks[i]]; g.beginPath(); g.roundRect(x, y, T, T, 8); g.fill();
      g.fillStyle = '#FFFFFF'; g.font = `bold 46px ${FONT}`; g.textBaseline = 'middle';
      g.fillText(word[i], x + T / 2, y + T / 2 + 2);
    }
  });
  g.textBaseline = 'alphabetic'; g.fillStyle = '#4b4a5c'; g.font = `600 24px ${FONT}`;
  g.fillText('finish it on the lockbox', w / 2, 282);
}).tex;

export function letter(text, uvText = null) {
  const draw = (g, w, h, uv) => {
    g.fillStyle = uv ? '#1d1240' : '#F4F9F7'; g.fillRect(0, 0, w, h);
    g.fillStyle = uv ? 'rgba(255,255,255,.18)' : '#110E1E';
    g.font = `bold 50px "Comic Sans MS", ${FONT}`; g.textAlign = 'left';
    wrap(g, text, 36, 84, w - 72, 62);
    if (uv && uvText) {
      g.fillStyle = '#c6ff6b'; g.shadowColor = '#b388ff'; g.shadowBlur = 24;
      g.font = `bold 52px "Segoe Script", cursive, ${FONT}`;
      wrap(g, uvText, 40, h * 0.55, w - 80, 68);
      g.shadowBlur = 0;
    }
  };
  const normal = canvasTex(600, 760, (g, w, h) => draw(g, w, h, false));
  const uv = uvText ? canvasTex(600, 760, (g, w, h) => draw(g, w, h, true)) : null;
  return { normal: normal.tex, uv: uv ? uv.tex : null, normalUrl: normal.canvas.toDataURL(), uvUrl: uv ? uv.canvas.toDataURL() : null };
}

export const label = (text, { bg = '#ffffff', fg = '#1f1f1f', w = 512, h = 128, size = 72 } = {}) => {
  const t = canvasTex(w, h, () => {});
  t.set = (s) => t.redraw((g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = `bold ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(s, w / 2, h / 2 + 4);
  });
  t.set(text);
  return t;
};

export const clockFace = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1f1f1f'; g.lineWidth = 10; g.stroke();
  g.fillStyle = '#1f1f1f'; g.font = `bold 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillText(i, w / 2 + Math.sin(a) * 190, h / 2 - Math.cos(a) * 190); }
}).tex;

export function starMap(consts) {
  return canvasTex(1500, 900, (g, w, h) => {
    g.fillStyle = '#110E1E'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#F4F9F7'; g.textAlign = 'center';
    g.font = `bold 46px ${FONT}`; g.fillText('STAR MAP', w / 2, 62);
    g.font = `26px ${FONT}`; g.fillStyle = '#9A9CB0';
    g.fillText('Face this wall, then look straight up. How far has each constellation turned (clockwise)?', w / 2, 104);
    consts.forEach((c, i) => {
      const cx = 225 + i * 350, cy = 390, s = 135;
      g.strokeStyle = 'rgba(170,180,255,.5)'; g.lineWidth = 3;
      c.lines.forEach(([a, b]) => { g.beginPath(); g.moveTo(cx + c.pts[a][0] * s, cy - c.pts[a][1] * s); g.lineTo(cx + c.pts[b][0] * s, cy - c.pts[b][1] * s); g.stroke(); });
      g.fillStyle = '#fff';
      c.pts.forEach(([x, y]) => { g.beginPath(); g.arc(cx + x * s, cy - y * s, 8, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#FFA2A3'; g.font = `bold 64px ${FONT}`; g.fillText(i + 1, cx, cy + 205);
      g.fillStyle = '#F4F9F7'; g.font = `34px ${FONT}`; g.fillText(c.name, cx, cy + 250);
    });
    g.fillStyle = '#F4F9F7'; g.font = `bold 34px ${FONT}`;
    g.fillText('0° = ↑     90° = →     180° = ↓     270° = ←', w / 2, h - 90);
    g.font = `26px ${FONT}`; g.fillStyle = '#9A9CB0';
    g.fillText('Enter the four arrows on the sleigh console, in order 1 → 4.', w / 2, h - 44);
  }).tex;
}

export function keepsake(photoUrl, done) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, c.height); grd.addColorStop(0, '#E8F1EC'); grd.addColorStop(1, '#FFE3E1');
    g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1f1f1f'; g.textAlign = 'center';
    g.font = `bold 64px ${FONT}`; g.fillText('We saved Christmas!', c.width / 2, 120);
    const pw = 960, ph = Math.round((pw * img.height) / img.width);
    g.save(); g.beginPath(); g.roundRect(60, 180, pw, ph, 36); g.clip(); g.drawImage(img, 60, 180, pw, ph); g.restore();
    g.font = `40px ${FONT}`; g.fillStyle = '#3c4043';
    g.fillText("Santa's Workshop · Dec 24", c.width / 2, 180 + ph + 90);
    g.font = `32px ${FONT}`; g.fillStyle = '#5f6368';
    g.fillText('Shot on Pixel 11 · shared with Quick Share', c.width / 2, 180 + ph + 145);
    done(c.toDataURL('image/jpeg', 0.9));
  };
  img.src = photoUrl;
}

// Selfie overlay: a simple "you" avatar in the lower middle of the front-camera shot
export function addSelfieFace(url, done) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const r = c.height * 0.22, cx = c.width / 2, cy = c.height + r * 0.15;
    g.fillStyle = '#202132'; g.beginPath(); g.ellipse(cx, cy + r * 0.9, r * 1.3, r * 0.9, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#f6d2b5'; g.beginPath(); g.arc(cx, cy - r * 0.35, r * 0.7, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1f1f1f'; g.beginPath(); g.arc(cx - r * 0.25, cy - r * 0.45, r * 0.08, 0, 7); g.arc(cx + r * 0.25, cy - r * 0.45, r * 0.08, 0, 7); g.fill();
    g.lineWidth = r * 0.07; g.strokeStyle = '#1f1f1f'; g.beginPath(); g.arc(cx, cy - r * 0.3, r * 0.3, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    done(c.toDataURL('image/jpeg', 0.88));
  };
  img.src = url;
}
