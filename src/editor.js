// The page of the menu that makes a map: what to add, what is chosen and what is wrong with it, beside the lot from above, where one clicks, pulls, turns and zooms. edit.js changes the map, plan.js draws it.
import { THINGS, WIDE, add, copy, createEdit, culprit, EMPTY, find, inWords, move, remove, snap, title, turn } from './edit.js';
import { LOT, MAP, readMap, source, writeMap } from './map.js';
import { give } from './mapfile.js';
import { createPlan, figures, pick, touches } from './plan.js';
import { draft, keepDraft, play } from './stored.js';

const CLICK = 4, MISS = 7, NOTCH = 1.2, GRID = 0.5, FINE = 0.1, TURN = 15; // px a click may wander; px one may miss a thing by; zoom per notch of the wheel; metres from place to place, and with Shift; degrees
const ARROWS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [1, 0], ArrowRight: [-1, 0] }; // +x lies to the left

/** box: the menu's dialog, whose backdrop lies over the plan. */
export function createEditor(box) {
  const $ = (id) => document.getElementById(id), page = $('mapper'), canvas = $('plan'), picked = $('picked'), note = $('mapperNote'), name = $('mapName'), make = (tag, own) => Object.assign(document.createElement(tag), own);
  let plan, shown = '', chosen = null, over = null, held = null, shift = null, all = [], wrong = new Set(), refused = '', fresh = true, ready = false;
  const edit = createEdit(() => { all = figures(edit.map); wrong = new Set(edit.faults.map(culprit)); refused = ''; if (chosen && !find(edit.raw, chosen)) chosen = null; fill(); if (ready) keep(); });
  const keep = () => { const { x, z, k } = plan.view; if (!keepDraft(JSON.stringify({ view: [x, z, k], raw: edit.raw }))) refused = 'This browser does not keep your map: save it as a file before you leave.'; };

  function fill() {
    fresh = true;
    const it = chosen && find(edit.raw, chosen), fault = refused || edit.faults.find((f) => culprit(f) === chosen) || edit.faults[0];
    if (document.activeElement !== name) name.value = edit.raw.name;
    picked.textContent = it ? title(it) : 'Nothing chosen';
    $('tools').hidden = !it; $('pickedHint').hidden = !!it;
    $('mapCopy').hidden = $('mapRemove').hidden = chosen === 'start';
    shown = fault;
    note.textContent = fault ? `${inWords(edit.raw, fault)}${/[.!]$/.test(fault) ? '' : '.'}${edit.faults.length > 1 ? ` (1 of ${edit.faults.length})` : ''}` : '';
    $('mapUndo').disabled = !edit.back; $('mapRedo').disabled = !edit.forth; $('mapPlay').disabled = edit.faults.length > 0;
  }
  function choose(where) { chosen = where; refused = ''; fill(); picked.focus({ preventScroll: true }); }
  /** Changes what is chosen. */
  function change(work) { const { refused: why } = edit.change((raw) => work(find(raw, chosen), raw), chosen); if (why) { refused = why; fill(); } }
  const spin = (by) => { if (chosen) change((it) => turn(it, by)); };
  /** Where a new thing has room, as near to the middle of the plan as there is; what only lies on the ground does not count. */
  function room(list, it) {
    const { x, z, k } = plan.view, raw = structuredClone(EMPTY), on = (v) => Math.round(v / GRID) * GRID, sight = Math.min(canvas.clientWidth - plan.view.left, canvas.clientHeight) / 2 / k;
    add(raw, list, it);
    const [one] = figures(readMap(raw, [])), taken = all.filter((f) => f.stands);
    for (let r = 0; r + one.far < sight; r += 4) for (let i = 0, n = r ? Math.ceil(r) : 1; i < n; i++) {
      const at = [on(x + r * Math.sin(i * 2 * Math.PI / n)), on(z + r * Math.cos(i * 2 * Math.PI / n))], cx = at[0] + one.x, cz = at[1] + one.z;
      if (Math.max(Math.abs(cx), Math.abs(cz)) + one.far < LOT - 2 && !taken.some((f) => Math.hypot(f.x - cx, f.z - cz) < f.far + one.far + 1)) return at;
    }
    return [on(x), on(z)];
  }
  function put(list, it) { const at = room(list, it), { made, refused: why } = edit.change((raw) => add(raw, list, it, at)); if (made) choose(made); else { refused = why; fill(); } }
  function twice() { if (chosen && chosen !== 'start') choose(edit.change((raw) => copy(raw, chosen)).made); }
  function drop() { if (chosen && chosen !== 'start') { const gone = chosen; chosen = null; edit.change((raw) => remove(raw, gone)); } }
  /** Another map in place of this one. */
  function open(raw) {
    if ((edit.back || draft() !== null) && !confirm('This takes the place of the map you are making. Go on?')) return;
    try { chosen = null; edit.open(raw); plan.fit(); } catch (error) { refused = `This map cannot be used. ${error.message}`; fill(); }
  }

  for (const [kind, things] of Object.entries(THINGS)) {
    const fold = make('details', { name: 'mapper' }), list = make('div', { className: 'things' });
    for (const [text, it] of things) { const b = make('button', { type: 'button', textContent: text }); b.addEventListener('click', () => put('objects', it)); list.append(b); }
    fold.append(make('summary', { textContent: kind }), list);
    $('things').append(fold);
  }
  const on = (id, work) => $(id).addEventListener('click', work);
  on('mapLeft', () => spin(TURN)); on('mapRight', () => spin(-TURN)); on('mapCopy', twice); on('mapRemove', drop);
  on('mapUndo', edit.undo); on('mapRedo', edit.redo);
  on('mapPlay', () => { keep(); if (!play(writeMap(edit.raw))) { refused = 'This browser does not let the page store a map.'; fill(); } });
  on('mapSave', () => give(writeMap(edit.raw), edit.raw.name));
  on('mapOpen', () => $('mapperFile').click());
  on('mapEmpty', () => open(EMPTY)); on('mapperNote', () => { const fault = edit.faults.find((f) => f === shown); if (fault && culprit(fault)) { choose(culprit(fault)); const f = all.find((o) => o.whole === chosen); if (f) plan.show(f); } }); on('mapTake', () => open(JSON.parse(source())));
  $('mapperFile').addEventListener('change', async ({ target }) => { const [file] = target.files; target.value = ''; if (file) try { open(JSON.parse(await file.text())); } catch (error) { refused = `${file.name} is no map file: ${error.message}`; fill(); } });
  name.addEventListener('change', () => { const { refused: why } = edit.change((raw) => { raw.name = name.value.trim() || 'My map'; }); if (why) { refused = why; fill(); } });

  // ---- the plan ---- the pointer's events beside the page land on the dialog
  const outside = (e) => !page.hidden && e.target === box && e.clientX > box.offsetWidth;
  const under = (e) => pick(all, ...plan.at(e.clientX, e.clientY), MISS / plan.view.k)?.whole ?? null, mine = (e) => all.some((f) => f.whole === chosen && touches(f, ...plan.at(e.clientX, e.clientY), MISS / plan.view.k));
  box.addEventListener('mousedown', (e) => { if (outside(e)) e.preventDefault(); });
  box.addEventListener('contextmenu', (e) => { if (outside(e)) e.preventDefault(); });
  box.addEventListener('pointerdown', (e) => {
    if (!outside(e)) return;
    const it = e.button ? null : mine(e) ? chosen : under(e), pulls = it && (it === chosen || !WIDE.includes(find(edit.raw, it).type)); // what is chosen can be pulled out from under another
    held = { x: e.clientX, y: e.clientY, far: 0, it, pulls, button: e.button };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (page.hidden) return;
    if (!held) { const now = outside(e) ? under(e) : null; if (now !== over) { over = now; fresh = true; } return; }
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    held.far = Math.max(held.far, Math.hypot(dx, dy));
    if (held.far <= CLICK) return;
    fresh = true;
    if (!held.pulls) { plan.pan(dx, dy); held.x = e.clientX; held.y = e.clientY; return; }
    if (held.it !== chosen) choose(held.it);
    shift = snap(find(edit.raw, chosen), -dx / plan.view.k, -dy / plan.view.k, e.shiftKey ? FINE : GRID);
  });
  const release = (e, cancelled) => {
    const was = held, by = shift;
    held = shift = null;
    if (!was || cancelled) { fresh = true; return; }
    if (was.far <= CLICK) { if (!was.button) choose(under(e)); } else if (by && (by[0] || by[1])) change((it) => move(it, ...by));
  };
  box.addEventListener('pointerup', (e) => release(e)); box.addEventListener('pointercancel', (e) => release(e, true));
  box.addEventListener('wheel', (e) => { if (outside(e)) { e.preventDefault(); plan.zoom(e.deltaY > 0 ? 1 / NOTCH : NOTCH, e.clientX, e.clientY); fresh = true; } }, { passive: false });

  return {
    fill() {},
    /** The page is there. The first time it takes up the map one was making, or a copy of the one in play. */
    focus() {
      if (!ready) {
        plan = createPlan(canvas); plan.view.left = box.offsetWidth; plan.fit();
        try { const { raw, view: [x, z, k] } = JSON.parse(draft()); edit.open(raw, true); Object.assign(plan.view, { x, z, k }); } catch { edit.open({ ...JSON.parse(source()), name: `My ${MAP.name}`.slice(0, 40) }, true); }
        ready = true;
      }
      fresh = true; choose(null);
    },
    /** One picture, if anything is different. */
    update() {
      if (canvas.clientWidth !== plan.wide || canvas.clientHeight !== plan.high) { plan.wide = canvas.clientWidth; plan.high = canvas.clientHeight; plan.view.left = box.offsetWidth; fresh = true; }
      if (!fresh) return;
      fresh = false;
      plan.draw({ figures: all, ground: edit.raw.ground ?? 'asphalt', fence: edit.raw.fence ?? [], chosen, over, wrong, shift });
    },
    step: () => false,
    key(code, e) {
      if (/^(text|number)$/.test(e.target.type)) return false;
      if (e.ctrlKey || e.metaKey) { if (code === 'KeyZ') (e.shiftKey ? edit.redo : edit.undo)(); else if (code === 'KeyY') edit.redo(); else if (code === 'KeyD') twice(); else return false; } else if (ARROWS[code] && e.target === picked && chosen) {
        const [x, z] = ARROWS[code], far = e.shiftKey ? FINE : GRID, by = snap(find(edit.raw, chosen), x * far, z * far, far);
        if (by[0] || by[1]) change((it) => move(it, ...by));
      } else if (code === 'KeyQ') spin(e.shiftKey ? 1 : TURN); else if (code === 'KeyE') spin(e.shiftKey ? -1 : -TURN); else if (code === 'Delete' || code === 'Backspace') drop(); else return false;
      return true;
    },
  };
}
