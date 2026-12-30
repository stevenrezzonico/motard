// The page of the menu that paints the bike: its parts by group, a palette, and the bike itself, to turn, to zoom and to click on.
import { BIKE, css, paintOf } from './livery.js';

const TURN = 0.008, STEP = 0.2, CLOSER = 0.9, CLICK = 5; // rad per pixel dragged; rad per key press; zoom per key press or notch of the wheel; px a click may wander
const KEYS = { KeyJ: [-STEP, 0, 1], KeyL: [STEP, 0, 1], KeyI: [0, STEP / 2, 1], KeyK: [0, -STEP / 2, 1], KeyU: [0, 0, CLOSER], KeyO: [0, 0, 1 / CLOSER] };
const SETTLE = 120; // ms the choice rests on a part before the bike turns to it: one may be on the way to another

/** box: the menu's dialog, whose backdrop lies over the picture. studio: of studio.js. colors(): those chosen so far; choose(colors): the new ones. */
export function createGarage(box, page, palette, studio, colors, choose) {
  const $ = (id) => document.getElementById(id), rows = [], make = (tag, own) => Object.assign(document.createElement(tag), own);
  let first, chosen = null, wait = 0, held = null;

  function add(list, fold, label, parts, title = label) {
    const line = make('label', {}), input = make('input', { type: 'color' }), row = { parts, title, line, input, fold };
    line.append(label, input);
    list.append(line);
    input.addEventListener('input', () => paint(parseInt(input.value.slice(1), 16), row));
    input.addEventListener('focus', () => select(row));
    rows.push(row);
  }
  for (const [group, parts] of Object.entries(BIKE)) {
    const fold = make('details', { name: 'parts' }), list = make('div', {});
    const summary = make('summary', { textContent: group });
    first ??= summary;
    fold.append(summary, list);
    add(list, fold, 'All of these', Object.keys(parts), `${group}: all`);
    for (const [part, [label]] of Object.entries(parts)) add(list, fold, label, [part]);
    $('parts').append(fold);
  }
  for (const color of palette) {
    const chip = make('button', { type: 'button', title: css(color), tabIndex: -1 });
    chip.style.background = css(color);
    chip.addEventListener('mousedown', (e) => e.preventDefault()); // the part keeps the focus, for the arrow keys
    chip.addEventListener('click', () => paint(color));
    $('palette').append(chip);
  }

  function fill() {
    for (const { parts, input } of rows) input.value = css(paintOf(parts[0]));
    $('partName').textContent = chosen ? chosen.title : 'Choose a part';
    $('paintbox').hidden = !chosen;
  }
  /** by: 'bike' when it was clicked there, where one sees it already. */
  function select(row, by) {
    if (row === chosen) return;
    chosen?.line.classList.remove('on');
    row.line.classList.add('on');
    chosen = row;
    fill();
    clearTimeout(wait);
    wait = setTimeout(() => { if (by !== 'bike') studio.look(row.parts); studio.flash(row.parts); }, by ? 0 : SETTLE);
  }
  /** color: 0xrrggbb, or null for the part's own. */
  function paint(color, row = chosen) {
    const next = { ...colors() };
    for (const part of row.parts) if (color === null) delete next[part]; else next[part] = color;
    clearTimeout(wait);
    choose(next);
    fill();
  }
  $('ownPart').addEventListener('click', () => paint(null));
  $('ownBike').addEventListener('click', () => paint(null, { parts: Object.values(BIKE).flatMap(Object.keys) }));

  // ---- the bike ---- the pointer's events beside the page land on the dialog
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
    select(row, 'bike');
    row.input.focus();
  });
  box.addEventListener('pointercancel', () => { held = null; });
  box.addEventListener('wheel', (e) => { if (outside(e)) { e.preventDefault(); studio.zoom(e.deltaY > 0 ? 1 / CLOSER : CLOSER); } }, { passive: false });

  return {
    fill,
    /** Where the page starts. */
    focus() { first.focus(); },
    /** The next colour of the palette for the part this field belongs to; false when it is no part's. */
    step(el, by) {
      const row = rows.find((r) => r.input === el);
      if (!row) return false;
      const at = palette.indexOf(paintOf(row.parts[0]));
      paint(palette[at < 0 ? (by > 0 ? 0 : palette.length - 1) : (at + by + palette.length) % palette.length], row);
      return true;
    },
    key(code) {
      if (!KEYS[code]) return false;
      const [around, up, zoom] = KEYS[code];
      studio.turn(around, up); studio.zoom(zoom);
      return true;
    },
    /** The right stick turns the bike, the triggers zoom. */
    update({ sway = 0, weight = 0, throttle = 0, frontBrake = 0 }, dt) {
      studio.turn(sway * dt * 2.6, weight * dt * 1.6);
      studio.zoom(Math.exp((frontBrake - throttle) * dt * 1.4));
    },
  };
}
