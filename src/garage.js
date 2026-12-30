// A page of the menu that changes the bike or the rider: the shapes of the pieces, the parts by group, a palette, and the bike or the rider itself, to turn, to zoom and to click on.
import { SHAPES, css, paintOf, shapeOf, worn } from './livery.js';

const TURN = 0.008, STEP = 0.2, CLOSER = 0.9, CLICK = 5; // rad per pixel dragged; rad per key press; zoom per key press or notch of the wheel; px a click may wander
const KEYS = { KeyJ: [-STEP, 0, 1], KeyL: [STEP, 0, 1], KeyI: [0, STEP / 2, 1], KeyK: [0, -STEP / 2, 1], KeyU: [0, 0, CLOSER], KeyO: [0, 0, 1 / CLOSER] };
const MIXED = ''; // what the select of a whole set holds while its pieces are of several shapes
const SKIN = [0xf3d3ba, 0xe5b797, 0xcf9a76, 0xb67f58, 0x98633f, 0x77492d, 0x56331f, 0x3a2216]; // what the skin has in place of the palette
const SETTLE = 120; // ms the choice rests on a part before the picture turns to it: one may be on the way to another

/** id: the page's, which the ids of all that is on it begin with. groups: BIKE or RIDER of livery.js. box: the menu's dialog, whose backdrop lies over the picture. studio: of studio.js. now(): the settings so far; choose({ colors }) or choose({ shapes }): new ones. */
export function createGarage(id, groups, box, palette, studio, now, choose) {
  const $ = (name) => document.getElementById(id + name), page = $(''), rows = [], pieces = [], make = (tag, own) => Object.assign(document.createElement(tag), own);
  let first, chosen = null, wait = 0, held = null;

  function add(list, fold, label, parts, title) {
    const line = make('label', {}), input = make('input', { type: 'color' }), row = { parts, title, line, input, fold };
    line.append(label, input);
    list.append(line);
    input.addEventListener('input', () => paint(parseInt(input.value.slice(1), 16), row));
    input.addEventListener('focus', () => select(row));
    rows.push(row);
  }
  for (const [group, parts] of Object.entries(groups)) {
    const fold = make('details', { name: id }), list = make('div', {});
    const summary = make('summary', { textContent: group });
    first ??= summary;
    fold.append(summary, list);
    const own = Object.entries(SHAPES[group] ?? {}).map(([piece, [label, part, shapes]]) => [[piece], label, [part], shapes]);
    if (own.length > 1) own.unshift([own.flatMap(([piece]) => piece), 'Whole set', own.flatMap(([, , part]) => part), Object.fromEntries(Object.entries(own[0][3]).filter(([value]) => own.every(([, , , shapes]) => shapes[value])))]);
    for (const [set, label, parts, shapes] of own) {
      const line = make('label', { className: 'shape' }), input = make('select', {}), names = Object.keys(shapes);
      for (const [value, text] of Object.entries(shapes)) input.append(make('option', { value, text }));
      if (set.length > 1) input.append(make('option', { value: MIXED, text: 'Mixed', hidden: true }));
      line.append(label, input);
      list.append(line);
      input.addEventListener('change', () => shape(set, input.value));
      input.addEventListener('focus', () => studio.look(parts));
      pieces.push({ own: set, input, names });
    }
    if (Object.keys(parts).length > 1) add(list, fold, 'All of these', Object.keys(parts), `${group}: all`);
    for (const [part, [label]] of Object.entries(parts)) add(list, fold, label, [part], `${group}: ${label}`);
    $('Parts').append(fold);
  }
  const shown = (part) => part === 'skin' || worn(part); // the skin can be chosen under a suit too, or nobody would find it
  const colours = (row) => (row?.parts[0] === 'skin' ? SKIN : palette), chips = palette.map((_, i) => {
    const chip = make('button', { type: 'button', tabIndex: -1 });
    chip.addEventListener('mousedown', (e) => e.preventDefault()); // the part keeps the focus, for the arrow keys
    chip.addEventListener('click', () => paint(colours(chosen)[i]));
    $('Palette').append(chip);
    return chip;
  });

  /** The one shape all these pieces have. */
  const same = (set) => (set.every((piece) => shapeOf(piece) === shapeOf(set[0])) ? shapeOf(set[0]) : MIXED);
  function shape(set, name) { choose({ shapes: { ...now().shapes, ...Object.fromEntries(set.map((piece) => [piece, name])) } }); fill(); }
  function fill() {
    for (const { own, input } of pieces) input.value = same(own);
    for (const { parts, input, line } of rows) { input.value = css(paintOf(parts[0])); line.hidden = !parts.some(shown); }
    if (chosen?.line.hidden) { chosen.line.classList.remove('on'); chosen = null; }
    chips.forEach((chip, i) => { const color = colours(chosen)[i]; chip.hidden = color === undefined; if (!chip.hidden) { chip.title = css(color); chip.style.background = chip.title; } });
    $('PartName').textContent = !chosen ? 'Choose a part' : chosen.parts.some(worn) ? chosen.title : `${chosen.title}, covered now`;
    $('Paintbox').hidden = !chosen;
  }
  /** by: 'click' when it was clicked in the picture, where one sees it already. */
  function select(row, by) {
    if (row === chosen) return;
    chosen?.line.classList.remove('on');
    row.line.classList.add('on');
    chosen = row;
    fill();
    clearTimeout(wait);
    wait = setTimeout(() => { if (by !== 'click') studio.look(row.parts); studio.flash(row.parts); }, by ? 0 : SETTLE);
  }
  /** color: 0xrrggbb, or null for the part's own. */
  function paint(color, row = chosen) {
    const next = { ...now().colors };
    for (const part of row.parts) if (color === null) delete next[part]; else if (shown(part)) next[part] = color;
    clearTimeout(wait);
    choose({ colors: next });
    fill();
  }
  $('OwnPart').addEventListener('click', () => paint(null));
  $('OwnAll').addEventListener('click', () => { const mine = pieces.flatMap(({ own }) => own); choose({ shapes: Object.fromEntries(Object.entries(now().shapes).filter(([piece]) => !mine.includes(piece))) }); paint(null, { parts: Object.values(groups).flatMap(Object.keys) }); });

  // ---- the bike or the rider ---- the pointer's events beside the page land on the dialog
  const outside = (e) => !page.hidden && e.target === box && e.clientX > box.offsetWidth;
  box.addEventListener('mousedown', (e) => { if (outside(e)) e.preventDefault(); }); // or the part would lose the focus
  box.addEventListener('pointerdown', (e) => { if (outside(e)) { held = { x: e.clientX, y: e.clientY, far: 0 }; box.setPointerCapture(e.pointerId); } });
  box.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    held = { x: e.clientX, y: e.clientY, far: held.far + Math.abs(dx) + Math.abs(dy) };
    if (held.far > CLICK) studio.turn(-dx * TURN, dy * TURN);
  });
  box.addEventListener('pointerup', (e) => {
    const click = held && held.far <= CLICK;
    held = null;
    if (!click) return;
    const part = studio.pick(e.clientX / innerWidth, e.clientY / innerHeight), row = rows.find((r) => r.parts.length === 1 && r.parts[0] === part);
    if (!row) return;
    row.fold.open = true;
    select(row, 'click');
    row.input.focus();
  });
  box.addEventListener('pointercancel', () => { held = null; });
  box.addEventListener('wheel', (e) => { if (outside(e)) { e.preventDefault(); studio.zoom(e.deltaY > 0 ? 1 / CLOSER : CLOSER); } }, { passive: false });

  return {
    fill,
    /** Where the page starts. */
    focus() { first.focus(); },
    /** The next shape or colour of the palette for the piece or part this field belongs to; false when it is of neither. */
    step(el, by) {
      const one = pieces.find((p) => p.input === el);
      if (one) {
        const { names, own } = one, at = names.indexOf(same(own));
        shape(own, names[at < 0 ? (by > 0 ? 0 : names.length - 1) : (at + by + names.length) % names.length]);
        return true;
      }
      const row = rows.find((r) => r.input === el);
      if (!row) return false;
      const all = colours(row), at = all.indexOf(paintOf(row.parts[0]));
      paint(all[at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length], row);
      return true;
    },
    key(code) {
      if (!KEYS[code]) return false;
      const [around, up, zoom] = KEYS[code];
      studio.turn(around, up); studio.zoom(zoom);
      return true;
    },
    /** The right stick turns the picture, the triggers zoom. */
    update({ sway = 0, weight = 0, throttle = 0, frontBrake = 0 }, dt) {
      studio.turn(sway * dt * 2.6, weight * dt * 1.6);
      studio.zoom(Math.exp((frontBrake - throttle) * dt * 1.4));
    },
  };
}
