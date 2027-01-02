// The pause menu with its settings page, and room for the bike's and the rider's pages of garage.js and the map's of editor.js: a dialog for mouse, keyboard and gamepad. Colours step through a palette, or come from the browser's own picker.
import { createEditor } from './editor.js';
import { createGarage } from './garage.js';
import { BIKE, RIDER } from './livery.js';
import { CHOSEN, HOUSE, MAP, TROUBLE } from './map.js';
import { give, take } from './mapfile.js';
import { clean, cleanName, cleanNumber } from './settings.js';
import { again, play } from './stored.js';

const PALETTE = [0x0c0d0f, 0x44474c, 0x9a9da2, 0xf2f1ec, 0xd4141c, 0xff5a14, 0xffd012, 0x8bd21c, 0x12803a, 0x12b5c9, 0x1556d6, 0x6a2bd0, 0xf0409a];
const FIRST_REPEAT = 0.4, REPEAT = 0.13; // s, while a direction is held on the gamepad

/** settings: from load(). change(settings): called after every choice, once LIVERY is due. studio: of studio.js, the bike or the rider to look at while one changes them. show('bike' or 'rider'): called when they are needed; show(''): when they no longer are. */
export function createMenu(settings, change, studio, show) {
  const $ = (id) => document.getElementById(id), box = $('menu'), pages = [$('paused'), $('settings'), $('garage'), $('wardrobe'), $('mapper')], doors = [, $('toSettings'), $('toGarage'), $('toWardrobe'), $('toMapper')], shows = ['', '', 'bike', 'rider', ''], name = $('name'), number = $('number'), swing = $('swing'), rumble = $('rumble'), volume = $('volume'), graphics = $('graphics'), values = $('showValues'), map = $('map'), names = Object.fromEntries(Array.from(graphics.options, (o) => [o.value, o.text]));
  let held = '', wait = 0;

  const editors = Object.entries({ garage: BIKE, wardrobe: RIDER }).map(([id, groups]) => createGarage(id, groups, box, PALETTE, studio, () => settings, (chosen) => apply({ ...settings, ...chosen })));
  editors.push(createEditor(box));
  const shown = () => pages.findIndex((p) => !p.hidden), editor = () => editors[shown() - 2];
  const turns = (el) => el.type === 'color' || el.type === 'select-one'; // what left and right change

  const stops = () => [...box.querySelectorAll('button, input, select, summary')].filter((el) => el.offsetParent && !el.disabled && el.tabIndex !== -1 && !el.closest?.('details:not([open]) > div'));
  function open(page) {
    pages.forEach((p) => { p.hidden = p !== page; });
    $('plan').hidden = page !== pages[4];
    if (!box.open) box.showModal();
    show(shows[shown()]);
    [$('resume'), number, ...editors][shown()].focus();
  }
  function back() { const door = doors[shown()]; if (door) { open(pages[0]); door.focus(); } else box.close(); }
  function fill() {
    name.value = settings.name; number.value = settings.number; swing.checked = settings.swing; rumble.checked = settings.rumble; volume.value = settings.volume; graphics.value = settings.graphics; values.checked = settings.values;
    for (const { fill } of editors) fill();
  }
  function apply(next) { settings = next; change(settings); }
  function louder() { apply({ ...settings, volume: +volume.value }); }
  /** One step to the side: the next shape, colour of the palette, number or graphics, or a bit louder. */
  function step(el, by) {
    if (editor()?.step(el, by)) return;
    if (el === number) { apply({ ...settings, number: String((+settings.number + by + 1000) % 1000) }); fill(); } else if (el === volume) { volume.stepUp(by); louder(); } else if (el === graphics) {
      turn(graphics, by);
      apply({ ...settings, graphics: graphics.value });
    } else if (el === map) { turn(map, by); choose();
    }
  }
  const turn = (list, by) => { list.selectedIndex = (list.selectedIndex + by + list.options.length) % list.options.length; };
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
  rumble.addEventListener('change', () => apply({ ...settings, rumble: rumble.checked }));
  volume.addEventListener('input', louder);
  graphics.addEventListener('change', () => apply({ ...settings, graphics: graphics.value }));
  values.addEventListener('change', () => apply({ ...settings, values: values.checked }));
  const file = $('mapFile'), tell = (why) => { $('mapNote').textContent = why || (TROUBLE === null ? 'Another map starts the game again.' : `Your map could not be used: ${TROUBLE}`); };
  file.addEventListener('change', () => { if (file.files[0]) take(file.files[0]).then(tell); file.value = ''; }); // emptied, or the same file could not be chosen again once it is mended
  $('loadMap').addEventListener('click', () => file.click());
  $('saveMap').addEventListener('click', () => give());
  const option = (value, textContent) => Object.assign(document.createElement('option'), { value, textContent });
  for (const [name, { name: text }] of Object.entries(HOUSE)) map.append(option(name, text));
  if (!CHOSEN) map.append(option('', MAP.name));
  map.value = CHOSEN ?? '';
  const choose = () => { if (map.value !== (CHOSEN ?? '') && !play(map.value)) { map.value = CHOSEN ?? ''; tell('This browser does not let the page store a map.'); } };
  map.addEventListener('change', choose);
  $('sameMap').addEventListener('click', again);
  $('sameMap').hidden = TROUBLE === null;
  $('resume').addEventListener('click', () => box.close());
  for (const i of [1, 2, 3, 4]) doors[i].addEventListener('click', () => open(pages[i]));
  for (const id of ['back', 'garageDone', 'wardrobeDone', 'mapperDone']) $(id).addEventListener('click', back);
  $('defaults').addEventListener('click', () => { apply({ ...clean(), shapes: settings.shapes, colors: settings.colors }); fill(); }); // the bike and the rider have buttons of their own
  box.addEventListener('cancel', (e) => { e.preventDefault(); back(); }); // the browser's own Escape, when nothing on the page has the focus
  box.addEventListener('close', () => { $('plan').hidden = true; show(''); });
  box.addEventListener('keydown', (e) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], line = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (e.key === 'Escape') { if (!e.repeat) back(); } else if (editor()?.key(e.code, e)); else if (line) move(line); else if (side && turns(e.target)) step(e.target, side); else return;
    e.preventDefault(); e.stopPropagation(); // or the Escape that closes the menu would also reach the game, which opens it
  });

  return {
    get shown() { return box.open; },
    /** The part of the window's width the page covers while it shows any page but the first, else 0. */
    get covers() { return pages[0].hidden ? box.offsetWidth / innerWidth : 0; },
    /** Whether the editor's plan covers the picture. */
    get flat() { return shown() === 4; },
    open() { fill(); tell(); open(pages[0]); },
    /** Says under the map buttons why a map cannot be used. */
    map: tell,
    /** Names the profile the picture is drawn with where it is not the one chosen: "Auto (High)". Nothing: it is about to change, which stops the page for a moment. */
    drawing(profile) {
      const chosen = settings.graphics, other = profile && profile !== chosen;
      $('graphicsNote').textContent = !profile ? 'Changing the picture...' : other && chosen !== 'auto' ? `${names[chosen]} does not work on this computer.` : 'Auto goes by how fast your computer draws.';
      for (const o of graphics.options) o.text = names[o.value] + (other && o.value === chosen ? ` (${names[profile]})` : '');
    },
    /** The gamepad's share, once per frame. */
    update(controls, dt) {
      const { nav, ok, reset, pause } = controls;
      if (pause) return box.close();
      if (reset) return back();
      editor()?.update(controls, dt);
      const el = document.activeElement, way = `${nav.x},${nav.y}`;
      if (ok) { if (turns(el)) step(el, 1); else if (el.type !== 'text') el.click(); }
      if (way !== held) { held = way; wait = FIRST_REPEAT; } else if ((wait -= dt) > 0) return; else wait = REPEAT;
      if (nav.y) move(-nav.y); else if (nav.x) step(el, nav.x);
    },
  };
}
