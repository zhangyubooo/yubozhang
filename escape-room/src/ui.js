// All DOM / HTML overlay work: HUD, Pixel viewfinder, notifications, modals.
const $ = (id) => document.getElementById(id);

const APPS = {
  'Proactive Assistance': '#1a73e8',
  'Messages': '#34a853',
  'Calendar': '#4285f4',
  'Gmail': '#ea4335',
  'Photos': '#fbbc04',
  'Quick Share': '#1a73e8',
  'Pixel Camera': '#5f6368',
};

export class UI {
  constructor() {
    this.started = false;
    this.modalOpen = false;
    this.lines = [];
    this.lineTimer = null;
    this.onStart = this.onResume = this.onModalOpen = this.onModalClose = () => {};
    $('start').addEventListener('click', () => {
      if ($('startBtn').disabled) return;
      $('start').classList.add('hidden');
      $('objective').classList.remove('hidden');
      $('photosBadge').classList.remove('hidden');
      this.started = true;
      this.onStart();
    });
    $('paused').addEventListener('click', () => this.onResume());
  }

  ready() { const b = $('startBtn'); b.disabled = false; b.textContent = 'Click to play'; b.classList.add('primary'); }
  fatal(msg) { $('startBtn').textContent = msg; }
  showPaused(on) { $('paused').classList.toggle('hidden', !on); }

  hover(label) { $('hoverLabel').textContent = label || ''; }
  objective(text) { $('objText').textContent = text; }
  photoCount(n) { $('photoCount').textContent = n; }

  // subtitles, queued
  say(name, text, ms = 3800) {
    this.lines.push({ name, text, ms });
    if (!this.lineTimer) this._nextLine();
  }
  _nextLine() {
    const l = this.lines.shift();
    if (!l) { $('dialogue').classList.add('hidden'); this.lineTimer = null; return; }
    $('dlgName').textContent = l.name; $('dlgText').textContent = l.text;
    $('dialogue').classList.remove('hidden');
    this.lineTimer = setTimeout(() => this._nextLine(), l.ms);
  }

  // phone-style notification (non-blocking)
  notify(app, html, ms = 5200) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<div class="app"><i style="background:${APPS[app] || '#5f6368'}"></i>${app.toUpperCase()}</div><div>${html}</div>`;
    $('toasts').prepend(t);
    setTimeout(() => t.remove(), ms);
  }
  toast(text, ms = 3500) { this.notify('Pixel Camera', text, ms); }
  message(from, text, ms = 7000) { this.notify('Messages', `<b>${from}</b><br>${text}`, ms); }

  // ---- viewfinder ----
  viewfinder(on, mode, zoom = 1) {
    $('viewfinder').classList.toggle('hidden', !on);
    $('viewfinder').dataset.mode = mode;
    $('crosshair').classList.toggle('hidden', on);
    document.querySelectorAll('.vf-modes span').forEach((s) => s.classList.toggle('on', s.dataset.m === mode));
    $('vfZoom').textContent = zoom.toFixed(1) + '×';
  }
  // pin the camera UI (and the shutter flash) onto the phone's screen; null while it's still moving
  vfRect(r) {
    const v = $('viewfinder');
    v.classList.toggle('vf-wait', !r);
    if (!r) return;
    const o = this._vf;
    if (o && Math.abs(o.x - r.x) < 0.5 && Math.abs(o.y - r.y) < 0.5 && Math.abs(o.w - r.w) < 0.5 && Math.abs(o.h - r.h) < 0.5) return;
    this._vf = r;
    for (const el of [v, $('flash')]) Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', right: 'auto', bottom: 'auto' });
    v.style.setProperty('--u', (r.h / 100) + 'px');
    $('flash').style.borderRadius = (r.h * 0.12) + 'px';
  }
  recording(on, t = 0) {
    $('viewfinder').classList.toggle('recording', on);
    $('vfRec').classList.toggle('hidden', !on);
    $('vfRecT').textContent = t.toFixed(1);
  }
  flash() {
    const f = $('flash');
    f.style.transition = 'none'; f.style.opacity = '0.95';
    void f.offsetWidth; // force a paint at full white before fading
    f.style.transition = 'opacity .45s ease-out'; f.style.opacity = '0';
    this.sound('shutter');
  }
  sound(kind) {
    try {
      this.ac ??= new (window.AudioContext || window.webkitAudioContext)();
      const ac = this.ac, t = ac.currentTime;
      if (kind === 'shutter') { // two short clicks of filtered noise
        [0, 0.07].forEach((dt) => {
          const len = 0.05, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
          const src = ac.createBufferSource(); src.buffer = buf;
          const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = dt ? 2400 : 1600;
          const g = ac.createGain(); g.gain.value = 0.6;
          src.connect(bp).connect(g).connect(ac.destination); src.start(t + dt);
        });
      } else { // soft beep: 'start' / 'stop'
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = kind === 'start' ? 880 : 660; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.2);
      }
    } catch (e) { /* audio not available */ }
  }
  thumb(url) {
    const b = $('photosBadge');
    let img = b.querySelector('img');
    if (!img) { img = document.createElement('img'); b.prepend(img); }
    img.src = url;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }

  // ---- modal ----
  openModal(html, { wide = false } = {}) {
    const box = $('modalBox');
    box.className = wide ? 'wide' : '';
    box.innerHTML = html;
    $('modal').classList.remove('hidden');
    $('hoverLabel').textContent = '';
    if (!this.modalOpen) { this.modalOpen = true; this.onModalOpen(); }
    return box;
  }
  closeModal() {
    if (this._interval) { clearInterval(this._interval); this._interval = null; }
    if (this._kh) { window.removeEventListener('keydown', this._kh, true); this._kh = null; }
    $('modal').classList.add('hidden');
    $('modalBox').innerHTML = '';
    this.modalOpen = false;
    // if a button immediately opens another card, stay unlocked
    setTimeout(() => { if (!this.modalOpen) this.onModalClose(); }, 0);
  }

  // card: { app, title, body, img, html, actions: [{label, primary, onClick, keepOpen}] }
  card({ app = 'Proactive Assistance', title = '', body = '', img = '', html = '', actions = [{ label: 'OK', primary: true }], wide = false }) {
    const box = this.openModal(`
      <div class="card-app">${app.toUpperCase()}</div>
      ${title ? `<h2 class="card-title">${title}</h2>` : ''}
      ${img ? `<img class="card-img" src="${img}">` : ''}
      ${html}
      ${body ? `<div class="card-body">${body}</div>` : ''}
      <div class="card-actions"></div>`, { wide });
    const row = box.querySelector('.card-actions');
    actions.forEach((a) => {
      const b = document.createElement('button');
      b.textContent = a.label;
      if (a.primary) b.className = 'primary';
      b.onclick = () => { if (!a.keepOpen) this.closeModal(); a.onClick?.(); };
      row.appendChild(b);
    });
    return box;
  }

  // stop-motion animation card (cycles frames)
  animationCard({ frames, title, html, actions }) {
    const box = this.card({ app: 'Proactive Assistance', title, img: frames[0], html, actions });
    const img = box.querySelector('.card-img');
    let i = 0;
    this._interval = setInterval(() => { i = (i + 1) % frames.length; img.src = frames[i]; }, 450);
  }

  // ---- gallery ----
  gallery(photos) {
    if (!photos.length) { this.toast('No photos yet — right-click to raise your Pixel.'); return; }
    const box = this.openModal(`
      <div class="card-app">PHOTOS</div>
      <div class="viewer hidden"><img></div>
      <div class="gallery">${photos.map((p, i) => `<figure data-i="${i}"><img src="${p.url}"><figcaption>${p.label}</figcaption></figure>`).join('')}</div>
      <div class="card-actions"><button class="primary" id="galClose">Close</button></div>`, { wide: true });
    const viewer = box.querySelector('.viewer'), vimg = viewer.querySelector('img');
    box.querySelectorAll('figure').forEach((f) => f.onclick = () => {
      vimg.src = photos[+f.dataset.i].url; viewer.classList.remove('hidden', 'zoomed'); viewer.scrollIntoView();
    });
    viewer.onclick = (e) => {
      const r = viewer.getBoundingClientRect();
      vimg.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
      viewer.classList.toggle('zoomed');
    };
    box.querySelector('#galClose').onclick = () => this.closeModal();
  }

  // ---- Magic Capture results ----
  picker(picks, onDone, { enhanced = null } = {}) {
    const box = this.openModal(`
      <div class="card-app">MAGIC CAPTURE</div>
      <h2 class="card-title">Gemini picked your 5 best shots</h2>
      ${enhanced ? `<div class="enhance"><span>✦ Zoom Enhance · the tag</span><img src="${enhanced}"></div>` : ''}
      <div class="picks">${picks.map((p, i) => `<img class="${i === 0 ? 'best' : ''}" src="${p.url}">`).join('')}</div>
      <div class="card-body">${enhanced ? 'The enhanced close-up and all 5 shots are saved to Photos (G).' : 'Saved to Photos. Open Photos (G) and click a shot to zoom in.'}</div>
      <div class="card-actions"><button class="primary" id="pkOk">Save all</button></div>`, { wide: true });
    // the "best" class is on the img; wrap for the label
    const best = box.querySelector('img.best');
    const wrap = document.createElement('div'); wrap.className = 'best';
    best.classList.remove('best'); best.replaceWith(wrap); wrap.appendChild(best);
    box.querySelector('#pkOk').onclick = () => { this.closeModal(); onDone(); };
  }

  // ---- keypad ----
  keypad(onSubmit) {
    let code = '';
    const box = this.openModal(`
      <div class="card-app">LOCKBOX</div>
      <div class="keypad-display" id="kpd"></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, '✓'].map((d) => `<button data-d="${d}">${d}</button>`).join('')}</div>
      <div class="card-actions"><button id="kpClose">Cancel</button></div>`);
    const disp = box.querySelector('#kpd');
    box.querySelectorAll('.keypad button').forEach((b) => b.onclick = () => {
      const d = b.dataset.d;
      if (d === 'C') code = '';
      else if (d === '✓') { this.closeModal(); onSubmit(code); return; }
      else if (code.length < 4) code += d;
      disp.textContent = code;
    });
    box.querySelector('#kpClose').onclick = () => this.closeModal();
  }

  // Word lock (Wordle-style): Sam's guesses use the first rows (hidden here; they're on the tag photo),
  // the player has the rest. tries = this game's guesses so far (kept between openings).
  wordLock({ given, tries, score, onSolve, onOut }) {
    const ROWS = 6, KB = ['QWERTYUIOP', 'ASDFGHJKL', '⏎ZXCVBNM⌫'];
    const box = this.openModal(`
      <div class="card-app">LOCKBOX · WORD LOCK</div>
      <div class="wl-sub">Guess the 5-letter word. Sam used ${given} of ${ROWS} tries — his guesses are on the tag of the rare present.</div>
      <div class="wl-grid" id="wlGrid"></div>
      <div class="wl-legend"><span class="wl-g">A</span> right spot <span class="wl-y">A</span> wrong spot <span class="wl-b">A</span> not in the word</div>
      <div class="wl-kb" id="wlKb">${KB.map((r) => `<div>${[...r].map((k) => `<button data-k="${k}"${k === '⏎' || k === '⌫' ? ' class="wide"' : ''}>${k === '⏎' ? 'Enter' : k}</button>`).join('')}</div>`).join('')}</div>
      <div class="card-actions"><button id="wlClose">Close</button></div>`);
    const grid = box.querySelector('#wlGrid');
    let cur = '', busy = false;
    const best = {};
    const rank = { b: 0, y: 1, g: 2 };
    const paint = (reveal = -1) => {
      let html = '';
      for (let r = 0; r < ROWS; r++) {
        if (r < given) { html += `<div class="wl-row used">${'<span class="wl-tile used">·</span>'.repeat(5)}</div>`; continue; }
        const t = tries[r - given];
        const word = t ? t.word : r - given === tries.length ? cur : '';
        html += '<div class="wl-row">';
        for (let i = 0; i < 5; i++) {
          const m = t ? t.marks[i] : '';
          const flip = t && r - given === reveal ? ` style="animation-delay:${i * 0.16}s" data-flip="1"` : '';
          html += `<span class="wl-tile${m ? ' wl-' + m : ''}${word[i] && !m ? ' typed' : ''}"${flip}>${word[i] || ''}</span>`;
        }
        html += '</div>';
      }
      grid.innerHTML = html;
      tries.forEach((t) => [...t.word].forEach((c, i) => { if ((rank[t.marks[i]] ?? -1) > (rank[best[c]] ?? -1)) best[c] = t.marks[i]; }));
      box.querySelectorAll('#wlKb button').forEach((b) => { const k = b.dataset.k; b.className = (k === '⏎' || k === '⌫' ? 'wide ' : '') + (best[k] ? 'wl-' + best[k] : ''); });
    };
    const press = (k) => {
      if (busy) return;
      if (k === '⌫') cur = cur.slice(0, -1);
      else if (k === '⏎') {
        if (cur.length < 5) { grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake'); return; }
        const marks = score(cur); tries.push({ word: cur, marks }); cur = ''; busy = true;
        paint(tries.length - 1 + given);
        const solved = marks.every((m) => m === 'g');
        setTimeout(() => {
          busy = false;
          if (solved) { this.closeModal(); onSolve(); }
          else if (given + tries.length >= ROWS) { this.closeModal(); onOut(); }
        }, solved ? 1300 : 900);
        return;
      } else if (/^[A-Z]$/.test(k) && cur.length < 5) cur += k;
      paint();
    };
    box.querySelectorAll('#wlKb button').forEach((b) => { b.onclick = () => press(b.dataset.k); });
    this._kh = (e) => {
      const k = e.key === 'Enter' ? '⏎' : e.key === 'Backspace' ? '⌫' : e.key.length === 1 ? e.key.toUpperCase() : null;
      if (k === null && e.key !== 'Escape') return;
      if (e.key === 'Escape') { this.closeModal(); e.preventDefault(); return; }
      e.stopPropagation(); e.preventDefault(); press(k);
    };
    window.addEventListener('keydown', this._kh, true);
    box.querySelector('#wlClose').onclick = () => this.closeModal();
    paint();
  }

  letter(url) {
    const box = this.openModal(`<div class="card-app">LETTER TO SANTA</div><img class="letter-big" src="${url}"><div class="card-actions"><button class="primary" id="ltClose">Put it back</button></div>`);
    box.querySelector('#ltClose').onclick = () => this.closeModal();
  }
}
