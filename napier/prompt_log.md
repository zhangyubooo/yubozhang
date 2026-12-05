# Prompt log — Napier's Rod Box (15-113 Project 2) → Ask Napier exhibit screens (51-265)

Phases 1–5 and the two sections after them are the 15-113 Project 2 log as submitted. Phase 6 (at the end) is the 51-265 exhibit version, made in November 2026 with the studio instructor's permission to use AI.
## Tools

| Tool | Used for | Why this tool |
|---|---|---|
| Claude (Cowork, desktop app; model `claude-opus-5-5`) | Translating the brief, brainstorming, design discussion, writing the first version of the backend and frontend, fact-checking against web sources, browser screenshot tests | Wrote and tested the code from my design decisions |
| Groq API, `openai/gpt-oss-20b` | Runs inside the app: writes Napier's inscription + motto | Reused from HW4 (Ask Yubo), where Gemini was blocked |
| VS Code | Editing the code by hand (commit `9841bf0`: lid position, flight arc and duration, dust count) and reading the files Claude wrote | To make and check my own changes by hand |

## Time log

About 1.5 hours a day on average, roughly 9 hours in total.

| Date | What | Hours |
|---|---|---|
| Wed 9/30 | Earlier exploration: a gesture-controlled Napier's rods calculator (MediaPipe). Planned, then dropped in favour of the portrait idea | ~1.5 |
| Thu 10/1 | Read the brief, brainstormed directions, settled the design (prompts 1–9) | ~1.5 |
| Sat 10/3 | First full build: backend + frontend + local tests (prompt 10); real portrait, first real Groq test, 16 rods + bone set (prompts 11–14) | ~1.5 |
| Sun 10/4 | Deployed: backend to Render, frontend to GitHub Pages; Neon discussed; numerals on the 3D rods (prompts 17–19); midpoint check-in | ~1.5 |
| Tue 10/6 | Skip experience, requirements check, rod flight + case label + dust, portfolio card, lid fix (prompts 20–24); my own edits in VS Code | ~1.5 |
| Wed 10/7 | README and prompt log, demo video, submission (prompt 25); connected the Neon database | ~1.5 |

---

## Phase 1 — Choosing the idea (Thu 10/1)

**Prompt 1** — pasted the whole Project 2 brief:
> Suggest some possible ideas: 15113 project 2 [full assignment text pasted here]

Result: translation + five ideas. I liked "a conversation with John Napier" because it could serve my studio exhibit.

**Prompt 2**
> The interactive character idea, "a conversation with John Napier", is quite interesting. Are there other ideas that could serve my exhibit?

**Prompt 3** — after checking with my studio instructor that AI is allowed:
> What other ideas do you have?

**Prompt 4** — the key design constraint:
> I still think talking with Napier would be interesting, but how should it be shown? I don't want it to be a chat AI.

Result: five ways to show the character without a chat interface (letters, a living portrait, marginalia, question cards, answering by calculation).

**Prompt 5**
> I think the combination you described is good. I like asking through question cards: you draw a question card, and Napier answers once he receives it. But for the idea of working it out on the rods, how would a question be turned into a calculation? Actually, I quite like the feeling of Napier's oil portrait coming alive. What do you think?

**Prompt 6** — cutting what doesn't fit an exhibit:
> I don't want eye tracking, and no voice output either, because voice output doesn't really suit an exhibition. What else could we do?

**Prompt 7**
> For how the answer appears, use an inscription written into the painting. Would making the memory "visible" be too hard? And does this meet the 113 technical requirements?

**Prompt 8** — keeping art production small:
> I don't think objects need to appear. Find a way to design the question cards so that once a question is asked, the card gets displayed, or some other form. I don't want too much art work.

Result: question cards shaped like Napier's rods; once asked, a rod is carved with a motto and stored in a rod box under the portrait.

**Prompt 9**
> Let's go with the first one.

**My decisions in this phase:** no voice output, because spoken answers don't suit an exhibit space; and no text box, because visitors don't know what to ask — so they choose from question cards instead.

## Phase 2 — First build (Sat 10/3)

**Prompt 10**
> Let's start building.

What Claude produced (first version, before my own changes):
- Backend `napier-backend/`: Flask app with `/health`, `/visitor/<id>`, `/ask`; `persona.md` (who Napier is, output format), `facts.md` (fact sheet with sources), `cards.json` (the twelve rods), `storage.py` (SQLAlchemy: SQLite locally, Postgres on Render).
- Frontend `napier/`: portrait with CSS-only motion, rod tray, rod box, inscription animation, error states.
- Tested with a mock AI mode and headless-browser screenshots at desktop and phone sizes.

## Phase 3 — Real portrait, first real test, 16 rods (Sat 10/3, evening)

**Prompt 11** — sent the 1616 portrait image:
> Here is the portrait. Tell me what commands to type in the two terminals to test locally.

Result: the portrait was placed in `images/`. Because the real painting already has lettering at the top and his face sits high, the inscription moved from the top of the canvas to a painted tablet at the foot of the frame.

**Prompt 12** — after running both terminals locally, with a screenshot of the first real Groq answer:
> So it's working now, right?

Result: yes — the full chain worked (page → Flask → Groq → SQLite → box). Two issues spotted in the screenshot: the answer claimed the rods give "the product of any two numbers" (overstated), and the old greeting's ghost overlapped the new inscription.

**Prompt 13** — design changes:
> Fix the two small issues. Then add 4 more questions to make 16, because a real set has 16 rods. Lay the 16 question rods horizontally so the text on them is easier to read. Once all are asked, the rods in the box can be packed into a real set of rods.

**Prompt 14** — bug report while that was being built:
> Right now there's a bug: after all 12 are asked, the twelfth one doesn't disappear.

Result: rod XII/XVI ("What do you remember of me?") had been designed to stay in the tray so it could be re-asked, which looked like a bug and meant the box never felt finished. Now it is locked until the other fifteen are asked, and leaves the tray like the others. Also: four new rods (Reading Rods, The Point, Merchiston, The Pigeons), tray rods lie flat in two columns, and a full box can be bound into a printable set of Napier's bones (`js/bones.js`). The fact sheet now says exactly how the rods are read (one digit of the multiplier at a time).

**Prompt 15** — with my CAD model of the real set attached (`napiers rods.3mf`: a tray, sixteen rods and a case with a sliding lid):
> First, the rods listed in the box after being asked should have no text on them, and make sure one row of the box fits all the rods. Second, the binding effect looks very bad; the numbers are all jumbled. Drop the version with numbers on it. Instead, just make an animation that packs the rods and puts them into the case. The file is my model of the real set: a tray, sixteen rods and a lid. It can help you understand how the rods are packed.

Result: the box now has sixteen places in one row and the rods carry no text (rods keep the real 1:10 proportions, 5.3 × 53.3 mm). The printable "bone set" was removed. In its place, `js/packing.js` loads the tray, case and lid from my model (converted to `models/rod-box.json`) and animates the packing in three.js: rods tip over onto the tray one by one, the tray stands up and slides into the case, and the lid slides shut along its groove. Positions come from measuring the model (e.g. case cavity 96 × 9.2 × 57.8 mm, the tray 95.1 × 57.5 × 7.5 mm, lid groove at the top).

**Prompt 16**
> The rods in the box should still carry their question's numeral after being asked. The pack animation is good. Make the "Begin as a new visitor" button more visible; it can be its own button under the box.

Result: rods in the box carry their Roman numeral again (stacked letter over letter so it fits a rod 1/10 as wide as it is tall); "Begin as a new visitor" moved from the footer to a real button under the box, next to "Pack the set". It still needs a second click, and turns red while waiting for it.

## Phase 4 — Deploying (Sun 10/4, early morning)

**Prompt 17**
> Let's start deploying. I'll check the details tomorrow and fix them then.

Result: backend committed and published from GitHub Desktop, deployed on Render. `napier-backend.onrender.com` turned out to belong to someone else (it answered `{"detail":"Not Found"}`, a FastAPI-style error, not our Flask one), so Render gave the service `napier-backend-prtd.onrender.com`; `js/api.js` was pointed there.

**Prompt 18**
> What is Neon? Do we need to connect it?

Result: Render's free tier wipes the server's disk whenever it sleeps (after 15 idle minutes), restarts or redeploys, so the SQLite file — and every visitor's box — disappears. Neon is a free, permanent Postgres host; `storage.py` already switches to it when `DATABASE_URL` is set. Decided to connect it after the check-in.

**Prompt 19**
> Put the box numerals on the front of the rods in the pack animation too.

Result: each 3D rod's front face now carries its Roman numeral, drawn on a canvas (1:10 like the rod) and used as a texture on the +z face of the box geometry; the camera moved slightly closer so the numerals read.

## Phase 5 — After the midpoint check-in

**Prompt 20**
> To the right of the Backend code and Frontend code links, add a "Skip experience" that jumps straight to the point where the visitor has asked everything, with all the rods in the box, and goes directly to packing.

Result: a "Skip experience →" link next to the code links. It fills every empty place in the box with an unanswered rod (shown faded; opening one says it was skipped), keeps any rods already answered, and starts the packing animation. It never calls the server, so a reload shows the visitor's real box again — a shortcut for reviewers that doesn't spend sixteen AI calls or fake Napier's answers.

**Prompt 21** — after asking whether the project meets the Project 2 requirements and what visual improvements could be added (Claude listed five; I chose three):
> Do 1, 2 and 3.

Result:
1. `js/flight.js`: after Napier answers, the rod flies from the tray (lying flat) into its own place in the box (standing up), using the FLIP technique: measure the start and end positions, animate a stand-in between them, then reveal the real rod.
2. Packing finale: a paper label ("Napier's Bones · sixteen rods, packed by a visitor · today's date") fades onto the front of the closed case, and a "Save a picture" button downloads a PNG of the packed case.
3. `js/dust.js`: dust motes drift through the light in the portrait, brightest along a diagonal shaft of light; paused when off-screen or for reduced motion.

**Prompt 22** — the portfolio card:
> The Napier card on the homepage is for the whole project. For now, add a separate card for this web app, marked as part of that larger project, and I'll merge them once the larger project is done.

Result: a separate "Napier's Rod Box" card at the top of the portfolio, tagged "Part of Hybrid Exhibition: Napier", with a cover screenshot of the real interface. The exhibition card stays as it is; the two will be merged when the exhibition is finished.

**Prompt 23**
> I didn't see the packing label animation you added earlier.

Result: the label was live and works (checked with screenshots after "Skip experience"); it appears only after the lid has fully closed, about ten seconds in, and an old cached copy of `packing.js` can hide it — a hard refresh fixes that.

**Prompt 24** — a correction to the packing animation:
> One more thing: in the animation, the case's lid hangs in mid-air waiting. It should start on the ground, and only after the rods are in should it rise and slide in.

Result: the lid now starts lying flat on the table beside the case. Once the tray is in, it is lifted (straight up first, then across, like a hand picking it up), lined up with the groove, and slid shut. The packing now takes 10.6 s instead of 9.5 s.

**Prompt 25**
> Let's connect Neon.

Result: I created a free Postgres database on Neon and added its connection string to Render as the `DATABASE_URL` environment variable (never in the code or the repo). The backend's `storage.py` already switched to Postgres when that variable is set, so no code changed; Render's log now shows `Database: Postgres (DATABASE_URL)`, and visitors' boxes survive the free server going to sleep.

## Where AI got it wrong

**The example I chose: 1.** The others are also listed for the record.

1. **An invented fact in the card mottos.** While drafting the twelve cards, Claude wrote a motto for rod V saying Henry Briggs "rode four days" to meet Napier. When the fact sheet was checked against MacTutor, nothing supported the four days; what the sources do record is the quarter-hour of silent admiration. The line was cut and the motto rewritten. This is exactly why Napier may only speak from `facts.md`.
2. **A layout bug the AI wrote and only found by looking.** The first CSS made the page wider than a phone screen: the tray of twelve rods stretched the grid column (a CSS grid item's minimum width defaults to its content). It only showed up in the phone screenshot; fixed with `minmax(0, 1fr)` columns.
3. **Overstating what the rods do (found in the first real Groq answer).** Napier's inscription for rod I said a simple addition of diagonals "gives the product of any two numbers". The rods actually multiply a many-digit number by one digit per reading; a many-digit multiplier needs one reading per digit and an addition of the partial results. The model wasn't inventing a fact so much as stretching a vague line in the fact sheet, so the fix was to make `facts.md` precise (with the 425 × 6 example) rather than to argue with the model.
4. **A refactor that deleted two functions it still needed.** While swapping the bone set for the packing animation, Claude replaced a block of `main.js` by slicing between two comments, and the slice also contained `setPlaque()` and `showPortrait()`. The page loaded with no visible error, but clicking a rod did nothing. The headless-browser test caught it (`setPlaque is not defined` in the console) and the functions were restored. Lesson: an edit that "looks" small can remove more than intended; run the click-through test after every change.

## My own changes

| Date | File | What I changed (before → after) | Why |
|---|---|---|---|
| Tue 10/6 | `js/packing.js` | `LID_ON_TABLE`: `(210, 20, 1.65)` → `(250, 5, 1.65)` — where the lid lies on the table before it is picked up (x, y in mm; 1.65 = half the lid's 3.3 mm thickness, so it rests on the table) | Further from the tray's path to the case, so the table reads less crowded |
| Tue 10/6 | `js/flight.js` | Arc height of the rod's flight into the box: `70` → `120` px — the rod now rises higher before dropping into its place | A higher arc makes the flight easier to follow with the eye |
| Tue 10/6 | `js/flight.js` | Flight duration: `950` → `1000` ms | A little slower, so the higher arc doesn't feel rushed |
| Tue 10/6 | `js/dust.js` | `COUNT`: `60` → `80` dust motes in the portrait's light | More motes make the shaft of light in the portrait show up better |

**A problem I found in the packing animation.** While watching the animation I noticed the lid was floating in mid-air beside the case the whole time, waiting to slide in. A real lid would lie on the table. I decided how it should work instead: the lid starts flat on the table, and only after the rods and tray are in the case is it lifted, lined up with the groove and slid shut. Claude wrote the code for it (prompt 24); I then tuned where the lid lies (the `LID_ON_TABLE` row above).

---

## Phase 6 — Exhibit screens for 51-265 (Wed 11/11/2026)

Tool: Claude (Anthropic, desktop app linked to my Mac; model `claude-opus-5-5`). The conversation was in Chinese; prompts are translated.

**Prompt 26**
> How is the AI Napier in the exhibition designed right now? … If we prototype the AI Napier in each zone's screen as a web app, what do you suggest?

Result: Claude summarised the current plan (portrait with a sensor pad at the entrance; a small Napier avatar in the bottom-right of each station screen that opens a chat) and suggested one web app for all three zones switched by URL, suggested questions first, short replies, answers only from the fact sheet, and an idle reset for the shared screen.

**Prompt 27**
> I built a web app about Napier AI for my 15-113 final project. Modify it, and save it to the same place. Read the handoff first, check the current code, then ask me what I want to change.

Result: Claude read both repositories and asked four questions. My answers: **overwrite `napier/` in place**; **suggested questions plus free typing**; **a kiosk screen** (how-to content, avatar in the corner, chat panel, reset when idle); **all three zones** at once.

Claude then:
- checked the facts for the promptuary and location arithmetic on the web (Wikipedia, Google Arts & Culture / Museo Arqueológico Nacional, MAA Convergence, the Ricci Institute catalogue for Giacomo Rho's *Chou Suan*, Leibniz 1703) and added them to `facts.md` with sources;
- added `/chat`, `zones.json`, `persona_chat.md` and an anonymous `questions` table to the backend, keeping the Rod Box endpoints unchanged;
- rewrote this folder as the three exhibit screens, with the worked examples drawn as SVG from numbers (473 × 6, 7 × 98765, 9 × 12) and offline answers for the suggested questions;
- tested with a mock AI in a headless browser: all three zones at 1280 × 800, 1920 × 1080 and on a phone; the idle reset; the offline fallback; and the lattice answers against 20,000 random multiplications.

**Prompt 28**
> [attached `napier_screen_ui_package.zip`] Following the handoff file, change it to look the way it does in my exhibition.

Result: the package (exported from my Rhino model) sets the dark screen UI as the standard: square 15″ rods screens with six pages, and tall 17″ × 36″ screens for rod 15 and rod 16 with the chat always shown. Claude rebuilt the frontend to match it: every page is drawn as SVG from the design's own coordinates (taken from the package's scripts and PNGs), the chat panel follows the design's sizes, and the screen scales to fit any display. Kept from the earlier version: the live AI replies, suggested questions (drawn as outlined bubbles), typed questions, offline answers and the idle reset. The backend's `zones.json` now describes what is on each new screen (425 × 6, the plate rack, standing 5 seconds, START). Checked by rendering every page at design size next to the package's PNGs.

**Prompt 29**
> Did the rods screens use my earlier three.js model? You could have one page that is just that model; double-click unpacks it, and then each part can be dragged on its own.

Result: they did not (the Rod Box files had been removed), so Claude restored my model of the set (`models/rod-box.json`) from git and added page 7 to the rods screens. The case stands closed and turns; a double-tap plays the Rod Box packing timeline backwards (lid out, tray lifted out and laid flat) and spreads the sixteen rods on the table; then the case, lid, tray and every rod can be dragged on their own, and another double-tap packs everything back up. The rods now carry real rod faces instead of the Rod Box's numerals. three.js was rebundled (r186) with the extra classes needed for picking and dragging. Tested in a headless browser with mouse and touch: unpack, drag a rod, the lid and the case, pack again.

**Prompt 30**
> [photo of my printed rod set] Make the rods screens' start the same as the other two: "Open the screen" goes straight to page 1. Napier AI pops up by itself on some pages; it should stay closed until the avatar is tapped. And the numbers on the model's rods are wrong: the big digit is ×1, so right under it comes ×2. The tray needs a column of big index digits on its left, like the set I made.

Result: the landing now has one "Open the screen →" for every set (the rods screen opens on page 1); the chat stays closed on every page until the avatar is tapped (pages 2 and 5 still hold their example conversation inside). The 3D rods are redrawn like my printed set — a double rule at the top end, the big digit as ×1, then ×2 … ×9 — with the sixteen digits in the photo's order (8 2 9 0 3 1 1 7 3 4 3 1 0 4 7 0). The tray's left lip now carries the index column I, 2 … 9, and its front lip the three printed rules.

**Prompt 31** (Thu 11/12)
> [attached the tall-screen handoff from my Windows/Rhino session: `HANDOFF.md` + `tall_screens_v2_handoff.zip`] Change the two sets of tall screens according to these.

Result: rod 15 now has 7 pages and rod 16 has 8. Instead of retyping the pages, Claude exported them from the design's own PIL generator: a small adapter (`art/svgexport.py`) runs `rod15.py` / `rod16.py` but records every drawing call as SVG, so the web pages match the PNGs exactly (checked side by side). The always-on chat is gone: a hint bubble with each page's question sits above the avatar, and either one opens the chat as a popup over the dimmed page, with a "You're on" pill, three "TRY ASKING" chips and "tap × or anywhere outside to close"; the bubble asks its question straight away. The pager dims at the first and last page, shows "n / N · tap the arrows", and swiping turns the page. Every question now carries its page number; the backend's `zones.json` lists what is on each page, and `facts.md` gained the wall and floor rules (one plate per row from the top; 3 s on a square, START 3 s, 1–15 per strip, 15 × 15 = 225) and the answers to the "Your turn" challenges, so Napier can check them.

**Prompt 32** (Thu 11/12)
> On the rods screens' last page, make the model's rods and the tray's index the same colour as the box, and when the tray comes out, put it in the middle of the screen.

Result: the rods, the tray and its printed index are now the case's wood colour, printed in dark ink. Unpacked, the camera centres on the tray; the rods lie in one row centred under it, and the lid now comes to rest in front of the case so everything stays in view.

**Prompt 33** (Thu 11/12)
> [photo of the station's writing board: three squares with diagonals, the slants running on into four answer boxes, "COPY THE LIT ROW → ADD ALONG THE DIAGONALS"] Make the squares and arrows on page 5 of the rods screens look like this.

Result: page 5 now draws the row 24 · 12 · 30 like the writing board: each slant runs on down-left out of the row into its own answer box (2, 5, 5, 0), replacing the grey arrows.

## Phase 7 — AI Napier moves to the end of the exhibit (Tue 11/17)

**Prompt 34**
> A professor thinks these digital screens don't belong in the exhibit; he feels they compete with the objects for attention. Should Napier AI go at the end or at the start? If it's at the end, should it be a screen? I want to show the prototype only on a computer. — Start building.

Result: we agreed the station screens go (the relayout of 11/18 removes them), and AI Napier becomes one station at the end, where visitors have questions and the objects are behind them. In the gallery: carved question rods and an answer projected into the portrait. On the computer: this page. Claude rewrote `napier/` as that station, building on the Rod Box (the gilded portrait, the letter-by-letter inscription, the dust in the light): six question rods in a tray, drag or tap one into the slot under the frame, Napier answers on the tablet, a prototype-only typed question, and an idle reset. The backend gained a `portrait` zone with the six rods. Tested with a mock AI: drag, tap, swapping rods, taking a rod back, typed question, offline answers, idle reset.

## Phase 8 — A screen and a keyboard: talking to Napier (Tue 11/17, evening)

**Prompt 35**
> Let's leave the portfolio for later and finish Napier AI first. I think the end of the exhibit will be a screen after all. I still want to keep typing to him, like a conversation; maybe a separate keyboard?

**Prompt 36**
> Make it so people can interact without a touch screen. The rods beside him can be the suggested questions from the earlier Napier AI window; people press a number on the keyboard to choose a rod, or just type.

Result: the station became portrait | conversation | rods, driven only by a keyboard. Keys 1–6 ask a rod's question when nothing has been typed (after that digits are just digits), Enter sends a typed question, Esc clears or starts over, every key goes to the writing line, input methods for Chinese work. Napier's replies surface letter by letter and the exchange builds up like letters; asked rods stay marked until the next visitor. Offline, a typed question gets the nearest rod's answer by keyword. Idle: any key dismisses "Still there?" without typing. The backend's `portrait` zone now describes the screen and keyboard. Tested with the mock AI: rods by number, typed questions with digits, pressing a rod while Napier is writing, offline answers, Esc, idle reset, refocus after a stray click.

**Prompt 37**
> Change the layout: the portrait in the middle, the conversation on the right, the rods on the left.

Result: rods | portrait | conversation; the chosen rod now slides out towards the portrait.

## Phase 9 — Pointing and speaking: no keyboard (Thu 11/19)

**Prompt 38**
> I talked with our professor again. In the exhibit, what form should the AI interaction finally take, and what form should the prototype take? I already have a spatial projection prototype and a physical interaction prototype; this one I plan to make only on the computer. Could I use TouchDesigner for gestures? But could it still be a web app that everyone can use on their computer?

Result (discussion): the three prototypes each test one thing: physical interaction (the Arduino rods), spatial projection (location arithmetic), and here the conversation. TouchDesigner can't become a web page (others would need it or TouchPlayer installed), but hand tracking runs in the browser with MediaPipe, so the prototype stays one web app.

**Prompt 39**
> The professor feels a keyboard doesn't really make sense. What about only gestures? Or voice? In the exhibit it could simply be a projection with a camera that recognises gestures, and a microphone for free questions. Could a gesture trigger the recording?

Result (discussion): yes: point at a rod to ask it; raise your hand to ask your own question aloud, lower it to send (push-to-talk with the hand, so the hallway is never recorded). Show what was heard before the answer. Answers stay written; voice optional.

**Prompt 40**
> Start building.

Result: the station is driven by hands and voice. `js/gestures.js` (point / palm from 21 MediaPipe landmarks, pointer smoothing, hold and release timing), `js/hands.js` (camera + microphone, Hand Landmarker in the browser, a camera view with the hand drawn), `js/voice.js` (recording while the hand is up, a voice wave, optional reading aloud). A ring follows the pointing finger and a bar fills on the rod; a raised hand turns the bar orange and the portrait warms; what was heard appears as "You asked". A Begin card asks for the camera and microphone on a computer; `?kiosk=1` skips it. Hidden testing keys: 1–6, hold Space, /, Esc, V. The backend gained `POST /transcribe` (Whisper on Groq, recordings not stored, phantom phrases ignored), and Napier's prompt now knows questions are spoken and sometimes misheard. Tested with made-up hand landmarks and Chromium's fake camera and microphone, with the mock AI: pointing and holding on a rod, a quick palm flick (ignored), raising, speaking and lowering, an empty transcript, the transcriber offline, Space to talk, typing, Esc, kiosk start. Real hand tracking and real Whisper are not tested here (the model and Groq can't be reached from the test machine).

**Prompt 41**
> Change the web interface again. In the exhibit it's projected on the two walls of a corner: the main wall is the portrait with the rods under it. The rods shouldn't be fixed: make them 3 rods carrying suggestions for the next question, which change with what people ask, and make the rods as long and thin as possible. The right side wall is the conversation record, questions and answers. So the web app goes left and right, the right side wall a little narrower. Make the background pure black.

Result: two walls on a pure black stage: main wall 1200 units (name, portrait, a listening card beside it, three long bone rods in a tray beneath, 15 : 1) and side wall 720 units (the conversation, the camera view at its foot), with a hairline for the corner. The backend now returns `next`, three short follow-up questions, with every answer (persona: at most 9 words, as the visitor would ask, answerable from the fact sheet); after each answer the old rods slide away and the new ones slide in, topped up from the six prepared questions when needed (and when offline). Tested with the mock AI: pointing at rod 2, the rods changing, speaking, typing, Esc.

## Phase 10 — Projecting it for the demo video (Fri 12/4)

**Prompt 42**
> I'm about to record a demo video; tell me how to record it.

Result (advice): wake the backend first, `?kiosk=1` full screen, a screen recording with the webcam as picture-in-picture plus a phone on a tripod filming the visitor and the screen, a shot list (the corner render, greeting, pointing at a rod and the rods changing, raising a hand to ask, a follow-up rod, idle reset), speeding up the writing in the edit.

**Prompt 43**
> If I project it in the Spatial Lab, what about the camera? Put the computer in front? … Could I just put the computer on the floor in front and turn the screen down?

Result: yes; the laptop on the floor (lid tilted back) or an iPhone camera under the projection. Since pointing moves the ring by the hand's position in the camera image, the reach box is now adjustable for a visitor standing further away: `?reach=` and `?reachY=`, or live with `[ ]` and the arrow keys (the camera view draws the box, the address bar keeps the values). The camera now asks for 1280 × 720 (`?lowres=1` for 640 × 360).

