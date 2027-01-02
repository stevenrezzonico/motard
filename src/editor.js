// The page of the menu that makes a map: what to add, what is chosen and what is wrong with it, beside the lot from above, where one clicks, pulls, turns and zooms. edit.js changes the map, plan.js draws it.
import { THINGS, WIDE, add, addSpot, copy, createEdit, culprit, dirt, dropSpot, EMPTY, find, group, home, into, inWords, listOf, move, moveSpot, remove, rename, setDirt, setShape, shapeOf, snap, spots, stand, title, turn, whole } from './edit.js';
import { createForm, make } from './form.js';
import { FIELDS, MAP, fieldsOf, readMap, source, writeMap } from './map.js';
import { give } from './mapfile.js';
import { frame } from './pieces.js';
import { createPlan, figures, pick, touches } from './plan.js';
import { createSide } from './side.js';
import { draft, keepDraft, play } from './stored.js';

const CLICK = 4, MISS = 7, NOTCH = 1.2, GRID = 0.5, FINE = 0.1, TURN = 15, ALONE = { count: 1, step: [0, 0], turn: 0 }; // px a click may wander; px one may miss a thing by; zoom per notch of the wheel; metres from place to place, and with Shift; degrees
const ARROWS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [1, 0], ArrowRight: [-1, 0] }; // +x lies to the left

/** box: the menu's dialog, whose backdrop lies over the plan. */
export function createEditor(box) {
  const $ = (id) => document.getElementById(id), page = $('mapper'), canvas = $('plan'), picked = $('picked'), note = $('mapperNote'), name = $('mapName');
  let plan, shown = '', chosen = null, spot = null, inside = '', over = null, held = null, shift = null, live = null, all = [], wrong = new Set(), refused = '', fresh = true, ready = false;
  const details = createForm($('details'), (key, value) => change((it) => enter(it, key, value))), general = createForm($('mapDetails'), (key, value) => alter((raw) => enter(raw, key, value))), enter = (it, key, value) => { if (value === undefined) delete it[key]; else it[key] = value; };
  const row = createForm($('copies'), (key, value) => change((it) => { const next = { ...ALONE, step: [Math.ceil(2 * all.find((f) => f.whole === chosen).far) + 1, 0], ...it.repeat, [key]: value }; if (next.count === 1) delete it.repeat; else it.repeat = next; }));
  const side = createSide($('side'), (shape) => change((it, raw) => setShape(raw, it, shape)));
  const edit = createEdit(() => {
    if (inside && find(edit.raw, inside)?.type !== 'group') inside = '';
    if (chosen && !find(edit.raw, chosen)) chosen = null;
    if (!spots(chosen && find(edit.raw, chosen))[spot]) spot = null;
    refused = ''; look(); fill(); if (ready) keep();
  });
  /** What can be seen, and what of it moves as one. */
  function look() { all = figures(edit.map, inside); wrong = new Set(edit.faults.map((fault) => culprit(fault, inside))); }
  const keep = () => { const { x, z, k } = plan.view; if (!keepDraft(JSON.stringify({ view: [x, z, k], raw: edit.raw }))) refused = 'This browser does not keep your map: save it as a file before you leave.'; };

  function fill() {
    fresh = true;
    const { raw } = edit, it = chosen && find(raw, chosen), fault = refused || edit.faults.find((f) => culprit(f, inside) === chosen) || edit.faults[0];
    if (document.activeElement !== name) name.value = raw.name;
    if (it) details.show(fieldsOf(it, listOf(it)), it, raw, chosen + it.type);
    const single = !it?.type, places = spots(it);
    $('copiesPart').hidden = single; $('shapePart').hidden = !it?.shape; $('spotPart').hidden = spot === null; $('spotDrop').hidden = !it?.points; $('spotHint').hidden = !places.length; $('spotDirt').parentElement.hidden = it?.type !== 'track';
    $('mapGroup').hidden = single; $('mapLeave').hidden = !inside;
    if (!single) { row.show(it.repeat ? FIELDS.repeat : { count: FIELDS.repeat.count }, it.repeat ?? ALONE, raw, chosen, 'repeat'); $('mapGroup').textContent = it.type === 'group' ? 'Open the group' : 'Make it a group'; }
    if (it?.shape) { const names = Object.keys(raw.shapes ?? {}).filter((key) => key !== 'note'), list = $('shapeName'); side.show(shapeOf(raw, it)); list.parentElement.hidden = !names.length; list.replaceChildren(...[['', 'Its own'], ...names.map((key) => [key, key])].map(([value, textContent]) => make('option', { value, textContent }))); list.value = typeof it.shape === 'string' ? it.shape : ''; }
    if (spot !== null) { $('spotName').textContent = `Place ${spot + 1} of ${places.length}`; $('spotDirt').checked = it.type === 'track' && dirt(it)[spot]; }
    general.show(FIELDS.map, raw, raw, '', 'map');
    for (const show of lists) show();
    picked.textContent = it ? title(it) : 'Nothing chosen';
    $('tools').hidden = !it; $('pickedHint').hidden = !!it;
    $('mapCopy').hidden = $('mapRemove').hidden = chosen === 'start';
    shown = fault;
    note.textContent = fault ? `${inWords(edit.raw, fault)}${/[.!]$/.test(fault) ? '' : '.'}${edit.faults.length > 1 ? ` (1 of ${edit.faults.length})` : ''}` : '';
    $('mapUndo').disabled = !edit.back; $('mapRedo').disabled = !edit.forth; $('mapPlay').disabled = edit.faults.length > 0;
  }
  function choose(where) { chosen = where; spot = null; refused = ''; fill(); picked.focus({ preventScroll: true }); }
  /** Opens a group, so that what is in there can be chosen, or the one around it, or none. */
  function enterGroup(where) { inside = where; look(); choose(null); }
  function alter(work, keeps) { const { made, refused: why } = edit.change(work, keeps); if (why) { refused = why; fill(); } return made; }
  /** Changes what is chosen. */
  const change = (work) => alter((raw) => { work(find(raw, chosen), raw); }, chosen);
  const spin = (by) => { if (chosen) change((it) => turn(it, by)); };
  /** Where a new thing has room, as near to the middle of the plan as there is; what only lies on the ground does not count. */
  function room(it) {
    const { x, z, k } = plan.view, raw = { ...structuredClone(EMPTY), size: 2 * edit.map.lot }, on = (v) => Math.round(v / GRID) * GRID, sight = Math.min(canvas.clientWidth - plan.view.left, canvas.clientHeight) / 2 / k;
    add(raw, it);
    const [one] = figures(readMap(raw, [])), taken = all.filter((f) => f.stands || (listOf(it) === 'paint' && f.whole.startsWith('paint')));
    for (let r = 0; r + one.far < sight; r += 4) for (let i = 0, n = r ? Math.ceil(r) : 1; i < n; i++) {
      const at = [on(x + r * Math.sin(i * 2 * Math.PI / n)), on(z + r * Math.cos(i * 2 * Math.PI / n))], cx = at[0] + one.x, cz = at[1] + one.z;
      if (Math.max(Math.abs(cx), Math.abs(cz)) + one.far < edit.map.lot - 2 && !taken.some((f) => Math.hypot(f.x - cx, f.z - cz) < f.far + one.far + 1)) return at;
    }
    return [on(x), on(z)];
  }
  function put(it) {
    const at = room(it), into = inside.startsWith(listOf(it)) ? inside : '';
    if (inside && !into) { inside = ''; look(); } // ground does not go into a group of things, nor does paint
    const made = alter((raw) => add(raw, it, into ? local(stand(raw, into), at, GRID) : at, into));
    if (made) choose(made);
  }
  const local = (from, [x, z], grid) => into(from, x, z).map((v) => +(Math.round(v / grid) * grid).toFixed(3));
  function twice() { if (chosen && chosen !== 'start') choose(edit.change((raw) => copy(raw, chosen)).made); }
  /** Takes the chosen place of a line away, or else the whole thing. */
  function drop() {
    if (spot !== null && find(edit.raw, chosen).points) { const k = spot; spot = null; change((it) => dropSpot(it, k)); } else if (chosen && chosen !== 'start') { const gone = chosen; chosen = null; edit.change((raw) => remove(raw, gone)); }
  }
  /** How the chosen thing would look after work(it): only that is laid out. */
  function preview(work) {
    const top = whole(chosen), [list, i] = [top.split('[')[0], top.match(/\d+/)[0]], raw = { ...EMPTY, size: 2 * edit.map.lot, materials: edit.raw.materials ?? {}, shapes: edit.raw.shapes ?? {}, [list]: [structuredClone(find(edit.raw, top))] }, back = (where) => where.replace(/\d+/, i);
    work(find(raw, chosen.replace(/\d+/, 0)));
    return figures(readMap(raw, []), inside.replace(/\d+/, 0)).filter((f) => f.where !== 'start').map((f) => Object.assign(f, { where: back(f.where), whole: back(f.whole) })).filter((f) => f.whole === chosen);
  }
  /** The places of the chosen thing that can be pulled, on the lot: its own, and those between them where a new one can be put. */
  function grips() {
    const it = chosen && find(edit.raw, chosen), own = spots(it);
    if (!own.length) return { spots: [], mids: [] };
    const at = frame(stand(edit.raw, chosen)), n = own.length, round = it.type === 'track', near = (i) => (round ? own[(i + n) % n] : own[Math.max(0, Math.min(n - 1, i))]), on = ([left, ahead]) => at(ahead, left);
    return { spots: own.map(on), mids: it.points ? own.slice(round ? 0 : 1).map((_, i) => on([0, 1].map((k) => (9 * (near(i)[k] + near(i + 1)[k]) - near(i - 1)[k] - near(i + 2)[k]) / 16))) : [] }; // halfway along the curve
  }
  /** Another map in place of this one. */
  function open(raw) {
    if ((edit.back || draft() !== null) && !confirm('This takes the place of the map you are making. Go on?')) return;
    try { chosen = null; inside = ''; edit.open(raw); plan.fit(); } catch (error) { refused = `This map cannot be used. ${error.message}`; fill(); }
  }

  const button = (textContent, work) => { const b = make('button', { type: 'button', textContent }); b.addEventListener('click', work); return b; };
  for (const [kind, things] of Object.entries(THINGS)) $('things').append(make('details', { name: 'mapper' }, make('summary', { textContent: kind }), make('div', { className: 'things' }, ...things.map(([text, it]) => button(text, () => put(it))))));
  /** What has no place on the lot, in a list with a form for each. all(raw): [key, values] of each; put(raw, key, field, value) changes one, drop(raw, key) takes it away, more(raw) adds one. */
  const listed = (id, table, all, put, drop, another, more) => {
    const home = $(id), forms = [], last = button(another, () => alter(more));
    home.append(last);
    return () => {
      const now = all(edit.raw);
      while (forms.length > now.length) forms.pop().box.remove();
      now.forEach(([key, values], i) => {
        if (!forms[i]) { const at = (raw) => all(raw)[i][0], fields = make('div', {}), box = make('div', { className: 'one' }, fields, button('Delete', () => alter((raw) => { drop(raw, at(raw)); }))); forms[i] = { box, form: createForm(fields, (field, value) => alter((raw) => put(raw, at(raw), field, value))) }; last.before(box); }
        forms[i].form.show(table, values, edit.raw);
      });
    };
  };
  const named = (raw) => Object.entries(raw.materials ?? {}).filter(([key]) => key !== 'note');
  const lists = [
    listed('materials', { name: [{ is: { text: 40 } }], ...FIELDS.material }, (raw) => named(raw).map(([key, m]) => [key, { name: key, ...m }]), (raw, key, field, value) => { if (field === 'name') rename(raw, key, value); else enter(raw.materials[key], field, value); }, rename, 'New material', (raw) => { raw.materials = { ...raw.materials, [`material ${named(raw).length + 1}`]: { surface: 'wood', color: '#a05030' } }; }),
    listed('fence', FIELDS.fence, (raw) => (raw.fence ?? []).map((part, i) => [i, part]), (raw, i, field, value) => enter(raw.fence[i], field, value), (raw, i) => raw.fence.splice(i, 1), 'New part', (raw) => { (raw.fence ??= []).push({ side: 'north', from: -20, to: 20 }); }),
  ];
  const on = (id, work) => $(id).addEventListener('click', work);
  on('mapGroup', () => { const where = chosen; if (find(edit.raw, where).type !== 'group') { if (alter((raw) => { group(raw, where); return where; }, where)) choose(where); } else enterGroup(where); }); on('mapLeave', () => { const was = inside; enterGroup(home(was)); choose(was); });
  on('spotDrop', drop); $('spotDirt').addEventListener('change', () => change((it) => setDirt(it, dirt(it).map((was, i) => (i === spot ? $('spotDirt').checked : was)))));
  $('shapeName').addEventListener('change', () => change((it, raw) => { it.shape = $('shapeName').value || structuredClone(shapeOf(raw, it)); }));
  on('mapLeft', () => spin(TURN)); on('mapRight', () => spin(-TURN)); on('mapCopy', twice); on('mapRemove', drop);
  on('mapUndo', edit.undo); on('mapRedo', edit.redo);
  on('mapPlay', () => { keep(); if (!play(writeMap(edit.raw))) { refused = 'This browser does not let the page store a map.'; fill(); } });
  on('mapSave', () => give(writeMap(edit.raw), edit.raw.name));
  on('mapOpen', () => $('mapperFile').click());
  on('mapEmpty', () => open(EMPTY)); on('mapperNote', () => { const fault = edit.faults.find((f) => f === shown); if (fault && culprit(fault)) { if (!culprit(fault, inside).startsWith(inside)) enterGroup(''); choose(culprit(fault, inside)); const f = all.find((o) => o.whole === chosen); if (f) plan.show(f); } }); on('mapTake', () => open(JSON.parse(source())));
  $('mapperFile').addEventListener('change', async ({ target }) => { const [file] = target.files; target.value = ''; if (file) try { open(JSON.parse(await file.text())); } catch (error) { refused = `${file.name} is no map file: ${error.message}`; fill(); } });
  name.addEventListener('change', () => alter((raw) => { raw.name = name.value.trim() || 'My map'; }));

  // ---- the plan ---- the pointer's events beside the page land on the dialog
  const outside = (e) => !page.hidden && e.target === box && e.clientX > box.offsetWidth;
  const under = (e) => pick(all, ...plan.at(e.clientX, e.clientY), MISS / plan.view.k)?.whole ?? null, mine = (e) => all.some((f) => f.whole === chosen && touches(f, ...plan.at(e.clientX, e.clientY), MISS / plan.view.k));
  box.addEventListener('mousedown', (e) => { if (outside(e)) e.preventDefault(); });
  box.addEventListener('contextmenu', (e) => { if (outside(e)) e.preventDefault(); });
  box.addEventListener('pointerdown', (e) => {
    if (!outside(e)) return;
    const it = e.button ? null : mine(e) ? chosen : under(e), pulls = it && (it === chosen || !WIDE.includes(find(edit.raw, it).type)); // what is chosen can be pulled out from under another
    held = { x: e.clientX, y: e.clientY, far: 0, it, pulls, button: e.button, grip: e.button ? undefined : plan.grip(grips(), e.clientX, e.clientY) };
    box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', (e) => {
    if (page.hidden) return;
    if (!held) { const now = outside(e) ? under(e) : null; if (now !== over) { over = now; fresh = true; } return; }
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    held.far = Math.max(held.far, Math.hypot(dx, dy));
    if (held.far <= CLICK) return;
    fresh = true;
    if (held.grip) { const to = local(stand(edit.raw, chosen), plan.at(e.clientX, e.clientY), e.shiftKey ? FINE : GRID), { k, mid } = held.grip; held.work = (it) => (mid ? addSpot(it, k, to) : moveSpot(it, k, to)); live = preview(held.work); held.on = plan.at(e.clientX, e.clientY); return; }
    if (!held.pulls) { plan.pan(dx, dy); held.x = e.clientX; held.y = e.clientY; return; }
    if (held.it !== chosen) choose(held.it);
    const way = { x: 0, z: 0, yaw: stand(edit.raw, home(chosen)).yaw }; // of the group it is in
    held.by = snap(find(edit.raw, chosen), ...into(way, -dx / plan.view.k, -dy / plan.view.k), e.shiftKey ? FINE : GRID, edit.map.lot);
    shift = frame(way)(held.by[1], held.by[0]);
  });
  const release = (e, cancelled) => {
    const was = held, by = was?.by;
    held = shift = live = null;
    if (!was || cancelled) { fresh = true; return; }
    if (was.grip) {
      const { k, mid } = was.grip;
      if (was.work) { change(was.work); spot = mid ? k + 1 : k; } else if (!mid) spot = k;
      if (!spots(find(edit.raw, chosen))[spot]) spot = null;
      fill(); picked.focus({ preventScroll: true });
    } else if (was.far <= CLICK) { if (!was.button) { const it = under(e); if (it && !it.startsWith(inside)) { inside = ''; look(); } choose(it); } } else if (by && (by[0] || by[1])) change((it) => move(it, ...by));
  };
  box.addEventListener('pointerup', (e) => release(e)); box.addEventListener('pointercancel', (e) => release(e, true));
  box.addEventListener('dblclick', (e) => { if (outside(e) && chosen && find(edit.raw, chosen).type === 'group') { enterGroup(chosen); choose(under(e)); } });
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
      plan.draw({ figures: live ? all.filter((f) => f.whole !== chosen).concat(live) : all, inside, spot, ...(live ? { spots: [held.on], mids: [] } : grips()), lot: edit.map.lot, ground: edit.raw.ground ?? 'asphalt', fence: edit.raw.fence ?? [], chosen, over, wrong, shift });
    },
    /** One step to the side in a list, for a gamepad and the arrow keys. */
    step(el, by) { if (el.type !== 'select-one') return false; el.selectedIndex = (el.selectedIndex + by + el.options.length) % el.options.length; el.dispatchEvent(new Event('change')); return true; },
    key(code, e) {
      if (/^(text|number)$/.test(e.target.type)) return false;
      if (e.ctrlKey || e.metaKey) { if (code === 'KeyZ') (e.shiftKey ? edit.redo : edit.undo)(); else if (code === 'KeyY') edit.redo(); else if (code === 'KeyD') twice(); else return false; } else if (/^(select-one|range|color)$/.test(e.target.type)) return false; else if (ARROWS[code] && e.target === picked && chosen) {
        const [x, z] = ARROWS[code], far = e.shiftKey ? FINE : GRID, by = snap(find(edit.raw, chosen), x * far, z * far, far, edit.map.lot);
        if (by[0] || by[1]) change((it) => move(it, ...by));
      } else if (code === 'KeyQ') spin(e.shiftKey ? 1 : TURN); else if (code === 'KeyE') spin(e.shiftKey ? -1 : -TURN); else if (code === 'Delete' || code === 'Backspace') drop(); else return false;
      return true;
    },
  };
}
