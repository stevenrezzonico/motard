// The pause menu and its settings page: a dialog for mouse, keyboard and gamepad. Colours step through a palette, or come from the browser's own picker.
import { LIVERY, css } from './livery.js';
import { MAP, MINE, TROUBLE } from './map.js';
import { give, take } from './mapfile.js';
import { PARTS, clean, cleanName, cleanNumber } from './settings.js';
import { again, play } from './stored.js';

const PALETTE = [0x0c0d0f, 0x44474c, 0x9a9da2, 0xf2f1ec, 0xd4141c, 0xff5a14, 0xffd012, 0x8bd21c, 0x12803a, 0x12b5c9, 0x1556d6, 0x6a2bd0, 0xf0409a];
const FIRST_REPEAT = 0.4, REPEAT = 0.13; // s, while a direction is held on the gamepad

/** settings: from load(). change(settings): called after every choice, once LIVERY is due. */
export function createMenu(settings, change) {
  const $ = (id) => document.getElementById(id), box = $('menu'), pages = [$('paused'), $('settings')], name = $('name'), number = $('number'), swing = $('swing'), volume = $('volume'), graphics = $('graphics'), names = Object.fromEntries(Array.from(graphics.options, (o) => [o.value, o.text])), swatches = [];
  let held = '', wait = 0;

  for (const [group, parts] of Object.entries(PARTS)) for (const [label, [key]] of Object.entries(parts)) {
    const row = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'color' });
    row.append(label[0].toUpperCase() + label.slice(1), input);
    $(`${group}Colors`).append(row);
    input.addEventListener('input', () => choose(key, parseInt(input.value.slice(1), 16)));
    swatches.push({ key, input });
  }

  const stops = () => [...box.querySelectorAll('button, input, select')].filter((el) => el.offsetParent);
  function show(page) {
    pages.forEach((p) => { p.hidden = p !== page; });
    if (!box.open) box.showModal();
    (page === pages[0] ? $('resume') : swatches[0].input).focus();
  }
  function back() { if (pages[1].hidden) box.close(); else { show(pages[0]); $('toSettings').focus(); } }
  function fill() {
    name.value = settings.name; number.value = settings.number; swing.checked = settings.swing; volume.value = settings.volume; graphics.value = settings.graphics;
    for (const { key, input } of swatches) input.value = css(LIVERY[key]);
  }
  function apply(next) { settings = next; change(settings); }
  function louder() { apply({ ...settings, volume: +volume.value }); }
  function choose(key, color) { apply({ ...settings, colors: { ...settings.colors, [key]: color } }); }
  /** One step to the side: the next colour of the palette, number or graphics, or a bit louder. */
  function step(el, by) {
    const swatch = swatches.find((s) => s.input === el);
    if (swatch) {
      const at = PALETTE.indexOf(LIVERY[swatch.key]);
      choose(swatch.key, PALETTE[at < 0 ? (by > 0 ? 0 : PALETTE.length - 1) : (at + by + PALETTE.length) % PALETTE.length]);
      fill();
    } else if (el === number) { apply({ ...settings, number: String((+settings.number + by + 1000) % 1000) }); fill(); } else if (el === volume) { volume.stepUp(by); louder(); } else if (el === graphics) {
      graphics.selectedIndex = (graphics.selectedIndex + by + graphics.options.length) % graphics.options.length;
      apply({ ...settings, graphics: graphics.value });
    }
  }
  function move(by) {
    const all = stops(), at = all.indexOf(document.activeElement);
    all[(at + by + all.length) % all.length].focus();
  }

  for (const [field, key, tidy] of [[name, 'name', cleanName], [number, 'number', cleanNumber]]) field.addEventListener('input', () => {
    const text = tidy(field.value);
    if (field.value.toUpperCase() !== text) field.value = text; // leaves the caret alone unless something was not allowed
    apply({ ...settings, [key]: text });
  });
  swing.addEventListener('change', () => apply({ ...settings, swing: swing.checked }));
  volume.addEventListener('input', louder);
  graphics.addEventListener('change', () => apply({ ...settings, graphics: graphics.value }));
  const file = $('mapFile'), tell = (why) => { $('mapNote').textContent = why || (MINE || TROUBLE === null ? `Now: ${MAP.name}. A new map starts the game again.` : `Your map could not be used: ${TROUBLE}`); };
  file.addEventListener('change', () => { if (file.files[0]) take(file.files[0]).then(tell); file.value = ''; }); // emptied, or the same file could not be chosen again once it is mended
  $('loadMap').addEventListener('click', () => file.click());
  $('saveMap').addEventListener('click', give);
  $('firstMap').addEventListener('click', () => { if (!play(null)) tell('This browser does not let the page forget a map.'); });
  $('sameMap').addEventListener('click', again);
  $('firstMap').hidden = !MINE && TROUBLE === null; $('sameMap').hidden = TROUBLE === null;
  $('resume').addEventListener('click', () => box.close());
  $('toSettings').addEventListener('click', () => show(pages[1]));
  $('back').addEventListener('click', back);
  $('defaults').addEventListener('click', () => { apply(clean()); fill(); });
  box.addEventListener('keydown', (e) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], line = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (e.key === 'Escape') { if (!e.repeat) back(); } else if (line) move(line); else if (side && (e.target.type === 'color' || e.target === graphics)) step(e.target, side); else return;
    e.preventDefault(); e.stopPropagation(); // or the Escape that closes the menu would also reach the game, which opens it
  });

  return {
    get shown() { return box.open; },
    /** The part of the window's width the page covers while it shows the settings, else 0. */
    get covers() { return pages[1].hidden ? 0 : box.offsetWidth / innerWidth; },
    open() { fill(); tell(); show(pages[0]); },
    /** Says under the map buttons why a map cannot be used. */
    map: tell,
    /** Names the profile the picture is drawn with where it is not the one chosen: "Auto (High)". Nothing: it is about to change, which stops the page for a moment. */
    drawing(profile) {
      const chosen = settings.graphics, other = profile && profile !== chosen;
      $('graphicsNote').textContent = !profile ? 'Changing the picture...' : other && chosen !== 'auto' ? `${names[chosen]} does not work on this computer.` : 'Auto goes by how fast your computer draws.';
      for (const o of graphics.options) o.text = names[o.value] + (other && o.value === chosen ? ` (${names[profile]})` : '');
    },
    /** The gamepad's share, once per frame. */
    update({ nav, ok, reset, pause }, dt) {
      if (pause) return box.close();
      if (reset) return back();
      const el = document.activeElement, way = `${nav.x},${nav.y}`;
      if (ok) { if (el.type === 'color' || el === graphics) step(el, 1); else if (el.type !== 'text') el.click(); }
      if (way !== held) { held = way; wait = FIRST_REPEAT; } else if ((wait -= dt) > 0) return; else wait = REPEAT;
      if (nav.y) move(-nav.y); else if (nav.x) step(el, nav.x);
    },
  };
}
