# Santa's Workshop — Pixel escape room (greybox v0.1)

## Run it
ES modules need a local server (double-clicking index.html won't work).

- **VS Code:** install the "Live Server" extension, open this `web` folder, right-click `index.html` → *Open with Live Server*.
- **or terminal:** `npx serve` (Node) or `python -m http.server 8000` in this folder, then open http://localhost:8000

Controls: WASD move · mouse look · left-click / E interact · right-click raise/lower Pixel ·
1 Photo · 2 Magic Capture · 3 Night Sight · 4 Selfie · wheel zoom · G Photos · F UV flashlight.

## Updating the model from Rhino
1. Edit `../escape_room_detail.3dm` (the old greybox is kept as `escape_room_greybox_v1_backup.3dm`). Keep object **names** — the code finds things by name.
2. Select all (including the 90_MARKERS and 91_COLLIDERS layers — they must be ON when exporting).
3. Export → `.glb` → overwrite `web/models/escape_room.glb`. Refresh the browser.

Naming rules
- `int_*` — objects the code moves or clicks (present, lids, calendar tiles, buttons, doors)
- `marker_*` — small boxes marking where code places things (spawn, Sam, frames, letters, elves). Move them in Rhino to move things in game.
- `pivot_*` — hinge points for things that rotate (lids, doors, clock)
- `dtl_<what>__<material>` — static detail, e.g. `dtl_beams__walnut`. The word after `__` picks the material:
  walnut, lightWood, brass, gold, metal, darkMetal, enamelWhite, enamelRed, lockRed, black, white, cushion, sleighRed, burlap
- `<int object>__<material>_<what>` — a part that moves with an interactive object, e.g. `int_door_room2__brass_knob`
- `sleigh_*__<material>` — sleigh parts (they land together)
- `col_*` (layer 91_COLLIDERS) — simple boxes the player can't walk through. Keep them simple even when the real model gets detailed.

## Answers (for testing)
Tag code **3817** · meeting **Dec 24, 11 PM** · sleigh course **→ ↑ ← ↓**

## Files
- `src/main.js` — engine: loading, movement, collision, hover/click, photo checks
- `src/game.js` — the 7 puzzle steps + Pixel camera modes
- `src/ui.js` — HUD, viewfinder, notification cards, gallery, keypad
- `src/textures.js` — placeholder art (characters, letters, star map). Swap for real PNGs later.
