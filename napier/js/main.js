// Ask Napier — the last portrait. The exhibit's final station, projected on the two walls
// of a corner: the main wall shows Napier's 1616 portrait with three question rods under it,
// the side wall shows the conversation. A camera watches hands and a microphone listens.
// Nothing to touch:
//
//   point at a rod and hold      → Napier answers that rod's question
//   raise your hand, speak,      → the question is written down (Whisper, via the backend)
//   lower it                       and Napier answers it
//
// After every answer the three rods change to questions Napier suggests asking next.
// Napier writes back letter by letter; the conversation builds up like letters.
// On a computer the webcam and microphone stand in for the gallery's.
//
// For testing without a camera (not shown to visitors):
//   1–3 ask a rod · hold Space to speak · / to type · Esc start over · V Napier reads aloud
//   [ ] smaller / bigger reach box · ↑ ↓ move it up / down (shown in the camera view)
//
//   ./            the station (asks for camera + microphone with a Begin card)
//   ./?kiosk=1    gallery: starts by itself, no link back, no mouse pointer, keep-awake pings
//   ./?voice=1    Napier also reads his answers aloud
//   ./?reach=0.4  how much of the camera image a pointing hand sweeps to cross the whole wall
//                 (default 0.7, for someone about a metre from a laptop; smaller when the visitor
//                 stands further away). &reachY=0.35 moves that box up or down (default 0.45);
//                 the camera view draws it as a dashed orange box.
//   ./?lowres=1   640 × 360 camera for a slow computer (default 1280 × 720)

import { QUESTIONS, GREETING, RESTING } from "./questions.js";
import { askNapier, transcribe, wake } from "./api.js";
import { writeInscription } from "./inscription.js";
import { startDust } from "./dust.js";
import { classify, createGestureTracker, PALM_LOST_MS, REACH, setReach } from "./gestures.js";
import { openCameraAndMicrophone, watchHands } from "./hands.js";
import { createRecorder, speak, hush } from "./voice.js";

const MAX_CHARS = 200;            // same cap as the backend
const HISTORY_TURNS = 6;          // earlier questions and answers sent back for context
const LOG_KEEP = 12;              // messages kept on screen
const DWELL_MS = 1100;            // hold a pointing finger on a rod this long to ask it
const MIN_SPEECH_MS = 700;        // shorter than this is a raised hand, not a question
const IDLE_MS = 60_000;           // nobody seen for this long → "Still there?"
const IDLE_COUNTDOWN_S = 10;
const KEEP_AWAKE_MS = 10 * 60_000;
const WAKING_HINT_MS = 6000;

const $ = (id) => document.getElementById(id);
const el = {
  stage: $("stage"), frame: $("frame"), log: $("log"), status: $("status"), tray: $("tray"),
  ear: $("ear"), earText: $("ear-text"), wave: $("ear-wave"), pointer: $("pointer"),
  eye: $("eye"), video: $("eye-video"), bones: $("eye-bones"), eyeCaption: $("eye-caption"),
  pen: $("pen"), input: $("pen-input"), placeholder: $("pen-placeholder"), count: $("pen-count"),
  begin: $("begin"), beginGo: $("begin-go"), beginNote: $("begin-note"),
};
const params = new URLSearchParams(location.search);
const kiosk = params.get("kiosk") === "1";
if (kiosk) document.body.classList.add("is-kiosk");
const num = (name) => { const v = parseFloat(params.get(name)); return Number.isFinite(v) ? v : undefined; };
const reach = { size: num("reach") ?? 0.7, cy: num("reachY") ?? 0.45 };
setReach(reach);
/** On site: [ ] make the reach box smaller / bigger, ↑ ↓ move it; the URL keeps the result. */
function nudgeReach(dSize, dY) {
  reach.size = Math.round(Math.min(1, Math.max(0.2, reach.size + dSize)) * 100) / 100;
  reach.cy = Math.round(Math.min(0.8, Math.max(0.2, reach.cy + dY)) * 100) / 100;
  setReach(reach);
  params.set("reach", reach.size); params.set("reachY", reach.cy);
  history.replaceState(null, "", `?${params}`);
  earNote(`Reach ${reach.size} · height ${reach.cy}`);
}

const state = {
  busy: false,          // Napier is hearing or answering
  history: [],          // [{ role: "visitor" | "napier", text }]
  generation: 0,        // bumps on start over, so a late answer is dropped
  started: false,       // Begin has been pressed (camera + microphone asked for)
  camera: false,        // hands are being read
  voice: params.get("voice") === "1",
};
let recorder = null;    // set once the microphone is open

// ---------------------------------------------------------------------------
// 1. The question rods
// ---------------------------------------------------------------------------
// Three rods under the portrait, each carrying a question Napier suggests you ask next.
// They start with three of the six prepared questions; after every answer they change to
// the follow-ups Napier proposes (the backend's "next"), topped up from the prepared six.
const ROD_COUNT = 3;
const FIRST_RODS = ["q1", "q3", "q5"];      // why the rods · the binary chessboard · the warlock
const rods = [];                             // [{ node, item: { question, preset? } }]
for (let i = 0; i < ROD_COUNT; i++) {
  const li = document.createElement("li");
  li.className = "rod";
  li.dataset.key = String(i + 1);
  li.innerHTML = `<span class="rod__key" aria-hidden="true">${i + 1}</span><span class="rod__q"></span>`;
  el.tray.append(li);
  rods.push({ node: li, item: null });
}
const asked = new Set();                     // questions already asked this visit (lower case)

function fillRod(rod, item) {
  rod.item = item;
  rod.node.querySelector(".rod__q").textContent = item.question;
  rod.node.setAttribute("aria-label", `Rod ${rod.node.dataset.key}: ${item.question}`);
}

/** New suggestions: up to three from Napier, topped up with prepared questions not yet asked. */
function nextItems(suggested = []) {
  const items = [], seen = new Set(asked);
  for (const question of suggested) {
    const key = question.toLowerCase();
    if (!seen.has(key) && items.length < ROD_COUNT) { seen.add(key); items.push({ question }); }
  }
  for (const q of QUESTIONS) {
    if (items.length >= ROD_COUNT) break;
    if (!seen.has(q.question.toLowerCase())) { seen.add(q.question.toLowerCase()); items.push({ question: q.question, preset: q }); }
  }
  return items;
}

/** Swap the rods to new questions: the old ones slide away to the left, the new come in from the right. */
function setRods(items, animate = true) {
  el.tray.classList.remove("is-waiting");
  rods.forEach((rod, i) => {
    const item = items[i];
    if (!item) return;
    rod.node.classList.remove("is-chosen");
    rod.node.style.removeProperty("--dwell");
    if (!animate) { fillRod(rod, item); return; }
    setTimeout(() => {
      rod.node.classList.add("is-leaving");
      setTimeout(() => {
        fillRod(rod, item);
        rod.node.classList.remove("is-leaving");
        rod.node.classList.add("is-arriving");
        void rod.node.offsetWidth;                       // start the slide in from the right
        rod.node.classList.remove("is-arriving");
      }, 450);
    }, i * 140);
  });
}
const firstRods = () => FIRST_RODS.map((id) => QUESTIONS.find((q) => q.id === id)).map((q) => ({ question: q.question, preset: q }));

function pressRod(key) {
  const rod = rods[Number(key) - 1];
  if (!rod?.item || state.busy) return;
  rods.forEach((r) => r.node.classList.remove("is-chosen"));
  rod.node.classList.add("is-chosen");
  el.tray.classList.add("is-waiting");
  const { question, preset } = rod.item;
  send(preset ? { preset, rod: key } : { question, rod: key });
}

// ---------------------------------------------------------------------------
// 2. The conversation on screen
// ---------------------------------------------------------------------------
function addLine(role, text = "", who = role === "napier" ? "Napier" : "You") {
  const line = document.createElement("div");
  line.className = `line line--${role}`;
  line.innerHTML = `<span class="line__who"></span><p class="line__text"></p>`;
  line.querySelector(".line__who").textContent = who;
  line.querySelector(".line__text").textContent = text;
  el.log.append(line);
  while (el.log.children.length > LOG_KEEP) el.log.firstElementChild.remove();
  el.log.scrollTop = el.log.scrollHeight;
  return line;
}

async function napierWrites(line, text, note = "") {
  line.classList.remove("is-writing");
  const p = line.querySelector(".line__text");
  const follow = setInterval(() => { el.log.scrollTop = el.log.scrollHeight; }, 120);
  if (state.voice) speak(text);
  await writeInscription(p, null, text);
  clearInterval(follow);
  if (note) {
    const small = document.createElement("span");
    small.className = "line__note";
    small.textContent = note;
    line.append(small);
  }
  el.log.scrollTop = el.log.scrollHeight;
}

/** What the listening bar says. state: ready | listening | hearing | busy | nocam */
const EAR = {
  ready: "Raise your hand and ask your own question aloud",
  listening: "Listening… lower your hand to send",
  hearing: "Writing down what you said…",
  busy: "Napier is writing…",
};
function setEar(mode, text = EAR[mode]) {
  el.ear.dataset.state = mode;
  el.earText.textContent = text;
}
function readyEar() {
  setEar("ready", state.camera || !state.started ? EAR.ready
    : recorder ? "No camera: hold Space and speak, or press 1–3 for a rod"
    : "Press 1–3 for a rod, or / to type a question");
}
let earNoteTimer = 0;
function earNote(text) {          // a short message, then back to the invitation
  setEar("ready", text);
  clearTimeout(earNoteTimer);
  earNoteTimer = setTimeout(() => { if (!state.busy && !recorder?.recording) readyEar(); }, 4000);
}

// ---------------------------------------------------------------------------
// 3. Asking
// ---------------------------------------------------------------------------
/** Offline: answer from Napier's notes, choosing the rod nearest to the question. */
function fromNotes(text, preset) {
  if (preset) return preset.fallback;
  const lower = text.toLowerCase();
  const match = QUESTIONS.find((q) => q.keywords.some((k) => new RegExp(`\\b${k}`).test(lower)));
  return match ? match.fallback : RESTING;
}

/** Ask a prepared question ({ preset }), a rod's suggestion ({ question, rod }) or the
    visitor's own ({ question, spoken }). Afterwards the rods change to what to ask next. */
async function send({ preset = null, question = "", spoken = false, rod = null }) {
  question = preset ? preset.question : question.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!question || (state.busy && !spoken)) return;
  asked.add(question.toLowerCase());
  if (!rod) { rods.forEach((r) => r.node.classList.remove("is-chosen")); el.tray.classList.add("is-waiting"); }

  const mine = ++state.generation;
  state.busy = true;
  hush();
  setEar("busy");
  el.frame.classList.add("is-thinking");
  addLine("visitor", question, rod ? `Rod ${rod}` : spoken ? "You asked" : "You");
  const answer = addLine("napier");
  answer.classList.add("is-writing");
  const hint = setTimeout(() => { el.status.textContent = "Napier is waking. The first answer can take up to a minute."; }, WAKING_HINT_MS);

  let reply, note = "", suggested = [];
  try {
    const history = state.history.slice(-HISTORY_TURNS);
    ({ reply, next: suggested = [] } = await askNapier(preset
      ? { zone: "portrait", preset: preset.id, history }
      : { zone: "portrait", question, history }));
    setAwake(true);
  } catch (err) {
    if (err.offline) { reply = fromNotes(question, preset); note = "From Napier’s notes: the live portrait is resting."; setAwake(false); }
    else reply = err.message;
  } finally {
    clearTimeout(hint);
  }
  if (mine !== state.generation) return;

  el.frame.classList.remove("is-thinking");
  state.history.push({ role: "visitor", text: question }, { role: "napier", text: reply });
  setRods(nextItems(Array.isArray(suggested) ? suggested : []));
  await napierWrites(answer, reply, note);
  if (mine !== state.generation) return;
  state.busy = false;
  readyEar();
}

// ---------------------------------------------------------------------------
// 4. Speaking: raise a hand → listen; lower it → write it down → ask
// ---------------------------------------------------------------------------
function startListening() {
  if (!recorder || state.busy || recorder.recording) return;
  hush();
  pointAt(null);
  recorder.start();
  setEar("listening");
  el.stage.classList.add("is-listening");
}

/** tailMs: how long the recording ran on after the visitor finished (the hand-lost grace). */
async function stopListening(tailMs = 0) {
  if (!recorder?.recording) return;
  el.stage.classList.remove("is-listening");
  const take = await recorder.stop();
  if (!take || take.ms - tailMs < MIN_SPEECH_MS) { earNote("Raise your hand, then speak while it is up"); return; }

  const mine = ++state.generation;
  state.busy = true;
  setEar("hearing");
  let text = "";
  try {
    ({ text } = await transcribe(take.blob));
  } catch (err) {
    if (mine !== state.generation) return;
    state.busy = false;
    el.tray.classList.remove("is-waiting");
    earNote(err.offline ? "Napier cannot hear just now. Point at a rod instead." : err.message);
    return;
  }
  if (mine !== state.generation) return;
  if (!text) { state.busy = false; el.tray.classList.remove("is-waiting"); earNote("Napier did not catch that. Raise your hand and try again."); return; }
  send({ question: text, spoken: true });
}

// ---------------------------------------------------------------------------
// 5. Pointing: a finger aims at the wall; holding it on a rod asks that rod
// ---------------------------------------------------------------------------
let dwell = { node: null, since: 0, done: false };
function pointAt(target) {
  if (!target) {
    el.pointer.hidden = true;
    if (dwell.node) dwell.node.style.removeProperty("--dwell");
    dwell = { node: null, since: 0, done: false };
    return;
  }
  const box = el.stage.getBoundingClientRect();
  const x = box.left + target.x * box.width, y = box.top + target.y * box.height;
  el.pointer.hidden = false;
  el.pointer.style.transform = `translate(${x - box.left}px, ${y - box.top}px)`;

  const node = document.elementFromPoint(x, y)?.closest(".rod") || null;
  const now = performance.now();
  if (node !== dwell.node) {
    dwell.node?.style.removeProperty("--dwell");
    dwell = { node, since: now, done: false };
  }
  el.pointer.classList.toggle("is-on-rod", !!node && !state.busy);
  if (!node || dwell.done || state.busy) return;
  const progress = Math.min(1, (now - dwell.since) / DWELL_MS);
  node.style.setProperty("--dwell", progress.toFixed(3));
  if (progress >= 1) {
    dwell.done = true;                     // must leave the rod before asking it again
    node.style.removeProperty("--dwell");
    pressRod(node.dataset.key);
  }
}

const tracker = createGestureTracker({
  onPointer: pointAt,
  onRaise: startListening,
  onLower: () => stopListening(PALM_LOST_MS),
  onSeen: () => idle.seen(),
});

// ---------------------------------------------------------------------------
// 6. Camera and microphone
// ---------------------------------------------------------------------------
async function begin() {
  if (state.started) return;
  state.started = true;
  el.beginGo.disabled = true;
  el.beginNote.textContent = "Waiting for the camera and microphone…";
  let stream;
  try {
    stream = await openCameraAndMicrophone({ lowres: params.get("lowres") === "1" });
  } catch (err) {
    console.warn("No camera/microphone:", err);
    el.eye.classList.add("is-off");
    el.eyeCaption.textContent = "No camera or microphone. Press 1–3 for a rod, or / to type a question.";
    finishBegin();
    return;
  }
  recorder = createRecorder(stream, { wave: el.wave, onLimit: () => { tracker.reset(); stopListening(); } });
  recorder.unlock();
  finishBegin();
  try {
    await watchHands({
      stream, video: el.video, bones: el.bones, reach: REACH,
      onFrame: (hands, now) => {
        tracker.feed(hands, now);
        return hands.map(classify);
      },
    });
    state.camera = true;
    el.eye.classList.add("is-on");
  } catch (err) {
    console.warn("Hand tracking unavailable:", err);
    el.eye.classList.add("is-off");
    el.eyeCaption.textContent = "The hand reader could not load. Hold Space and speak, or press 1–3 for a rod.";
  }
  if (!state.busy) readyEar();
}
function finishBegin() {
  el.begin.hidden = true;
  if (!state.busy) readyEar();
}
el.beginGo.addEventListener("click", begin);

// ---------------------------------------------------------------------------
// 7. The keyboard (testing only)
// ---------------------------------------------------------------------------
function openPen(open) {
  el.pen.hidden = !open;
  el.ear.hidden = open;
  if (open) { el.input.value = ""; onInput(); el.input.focus(); } else el.input.blur();
}
function onInput() {
  el.placeholder.hidden = el.input.value.length > 0;
  const left = MAX_CHARS - el.input.value.length;
  el.count.textContent = left <= 40 ? `${left}` : "";
}
el.input.addEventListener("input", onInput);
el.input.addEventListener("keydown", (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const question = el.input.value;
    openPen(false);
    send({ question });
  } else if (e.key === "Escape") {
    e.preventDefault();
    openPen(false);
  }
  e.stopPropagation();
});
el.pen.addEventListener("submit", (e) => e.preventDefault());

document.addEventListener("keydown", (e) => {
  if (e.target === el.input || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!el.begin.hidden) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); begin(); }
    return;
  }
  if (/^[1-3]$/.test(e.key)) { e.preventDefault(); pressRod(e.key); }
  else if (e.key === " ") { e.preventDefault(); if (!e.repeat) startListening(); }
  else if (e.key === "/") { e.preventDefault(); openPen(true); }
  else if (e.key === "Escape") { e.preventDefault(); startOver(); }
  else if (e.key === "[" || e.key === "]") { e.preventDefault(); nudgeReach(e.key === "[" ? -0.05 : 0.05, 0); }
  else if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); nudgeReach(0, e.key === "ArrowUp" ? -0.03 : 0.03); }
  else if (e.key === "v" || e.key === "V") { state.voice = !state.voice; if (!state.voice) hush(); earNote(state.voice ? "Napier will read his answers aloud" : "Napier will answer in writing only"); }
});
document.addEventListener("keyup", (e) => {
  if (e.key === " " && e.target !== el.input && el.begin.hidden) { e.preventDefault(); stopListening(); }
});

// ---------------------------------------------------------------------------
// 8. Start, stay awake, start over
// ---------------------------------------------------------------------------
function setAwake(on) {
  el.status.classList.toggle("is-awake", on);
  el.status.textContent = on ? "Napier is awake" : "Waking the portrait…";
}
const ping = () => wake().then(() => setAwake(true), () => setAwake(false));
ping();
setInterval(ping, kiosk ? KEEP_AWAKE_MS : 5 * KEEP_AWAKE_MS);

function startOver() {
  state.generation++;
  state.busy = false;
  state.history = [];
  hush();
  recorder?.stop(true);
  tracker.reset();
  el.stage.classList.remove("is-listening");
  el.frame.classList.remove("is-thinking");
  asked.clear();
  setRods(firstRods(), false);
  el.log.replaceChildren();
  openPen(false);
  readyEar();
  napierWrites(addLine("napier"), GREETING);
}

// Idle: a shared station must not show one visitor's conversation to the next.
const idle = (function watchIdle() {
  const overlay = $("idle"), count = $("idle-count");
  let timer = null, countdown = null;
  const dirty = () => state.history.length > 0;
  const stop = () => { clearInterval(countdown); countdown = null; overlay.hidden = true; };
  function arm() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!dirty()) return;
      if (state.busy || recorder?.recording) { arm(); return; }
      let left = IDLE_COUNTDOWN_S;
      count.textContent = left;
      overlay.hidden = false;
      countdown = setInterval(() => {
        left -= 1; count.textContent = left;
        if (left <= 0) { stop(); startOver(); }
      }, 1000);
    }, IDLE_MS);
  }
  let lastSeen = 0;
  function seen() {                 // called every camera frame with a hand: re-arm at most twice a second
    const now = performance.now();
    if (countdown) stop();
    if (now - lastSeen > 500) { lastSeen = now; arm(); }
  }
  document.addEventListener("keydown", (e) => {
    if (countdown) { e.preventDefault(); e.stopImmediatePropagation(); stop(); }
    arm();
  }, { capture: true });
  arm();
  return { seen };
})();

startDust(el.frame);
startOver();
if (kiosk) begin(); else { el.begin.hidden = false; el.beginGo.focus(); }

// For automated tests: feed made-up hands without a camera.
window.__napier = { feed: (hands, now = performance.now()) => tracker.feed(hands, now) };
