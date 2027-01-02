// The pause menu with its pages for maps, keys and settings, and room for the bike's and the rider's pages of garage.js and the map's of editor.js: a dialog for mouse, keyboard and gamepad. Colours step through a palette, or come from the browser's own picker.
import { createEditor } from './editor.js';
import { createGarage } from './garage.js';
import { make } from './form.js';
import { ACTIONS, bind, buttonName, free, keyName } from './keys.js';
import { BIKE, RIDER } from './livery.js';
import { CHOSEN, HOUSE, MAP, TROUBLE, readMap, source, writeMap } from './map.js';
import { give as save, link, take } from './mapfile.js';
import { clean, cleanName, cleanNumber } from './settings.js';
import { again, draft, evening, light, play } from './stored.js';

const PALETTE = [0x0c0d0f, 0x44474c, 0x9a9da2, 0xf2f1ec, 0xd4141c, 0xff5a14, 0xffd012, 0x8bd21c, 0x12803a, 0x12b5c9, 0x1556d6, 0x6a2bd0, 0xf0409a];
const FIRST_REPEAT = 0.4, REPEAT = 0.13; // s, while a direction is held on the gamepad

const PAGES = { paused: [], settings: ['toSettings', 'back'], garage: ['toGarage', 'garageDone', 'bike'], wardrobe: ['toWardrobe', 'wardrobeDone', 'rider'], mapper: ['toMapper', 'mapperDone'], controls: ['toControls', 'controlsDone'], maps: ['toMaps', 'mapsDone'], tricks: ['toTricks', 'tricksDone'] }; // each with the button that leads there, the one back, and what it shows
const PATIENCE = 6; // s to press the key or button one wants

/** settings: from load(). change(settings): called after every choice, once LIVERY is due. studio: of studio.js, the bike or the rider to look at while one changes them. show('bike' or 'rider'): called when they are needed; show(''): when they no longer are. tricks: { lessons(), or nothing where there are none, records(), learn(number), filmed(): whether there is a ride to see again, film(): shows it }. */
export function createMenu(settings, change, studio, show, tricks) {
  const $ = (id) => document.getElementById(id), box = $('menu'), film = $('toFilm'), name = $('name'), number = $('number'), swing = $('swing'), ghost = $('ghost'), rumble = $('rumble'), swap = $('swap'), volume = $('volume'), graphics = $('graphics'), values = $('showValues'), names = Object.fromEntries([...graphics.options].map((o) => [o.value, o.text]));
  let held = '', wait = 0, asking = null, deaf = false; // asking: what gets the next key or button, { kind, name, el, left }; deaf: the button it got was A, and letting go of that chooses nothing

  const editors = Object.fromEntries(Object.entries({ garage: BIKE, wardrobe: RIDER }).map(([id, groups]) => [id, createGarage(id, groups, box, PALETTE, studio, () => settings, (chosen) => apply({ ...settings, ...chosen }))]));
  editors.mapper = createEditor(box);
  const shown = () => Object.keys(PAGES).find((id) => !$(id).hidden), editor = () => editors[shown()];
  const turns = (el) => el.type === 'color' || el.type === 'select-one', kind = (el) => el?.dataset?.kind; // what left and right change, and the two columns of keys and buttons, between which they go

  const stops = () => [...box.querySelectorAll('button, input, select, summary')].filter((el) => el.offsetParent && !el.disabled && el.tabIndex !== -1 && !el.closest?.('details:not([open]) > div'));
  function open(page) {
    for (const id in PAGES) $(id).hidden = id !== page;
    $('plan').hidden = page !== 'mapper';
    if (!box.open) box.showModal();
    show(PAGES[page][2] ?? '');
    film.disabled = !tricks.filmed();
    if (page === 'maps') list(); else if (page === 'tricks') learned(); else if (page === 'controls') note('');
    ({ paused: $('resume'), settings: number, controls: first, maps: $('mapList').firstChild ?? $('loadMap'), tricks: $('lessonList').firstChild ?? $('tricksDone'), ...editors })[page].focus();
  }
  function back() { const [door] = PAGES[shown()]; if (door) { open('paused'); $(door).focus(); } else box.close(); }
  function fill() {
    name.value = settings.name; number.value = settings.number; swing.checked = settings.swing; ghost.checked = settings.ghost; rumble.checked = settings.rumble; swap.checked = settings.swap; volume.value = settings.volume; graphics.value = settings.graphics; values.checked = settings.values;
    for (const { fill } of Object.values(editors)) fill();
    label();
  }
  function apply(next) { settings = next; change(settings); }
  function louder() { apply({ ...settings, volume: +volume.value }); }
  /** One step to the side: the next shape, colour of the palette, number or graphics, or a bit louder. */
  function step(el, by) {
    if (editor()?.step(el, by)) return;
    if (el === number) { apply({ ...settings, number: String((+settings.number + by + 1000) % 1000) }); fill(); } else if (el === volume) { volume.stepUp(by); louder(); } else if (el === graphics) {
      graphics.selectedIndex = (graphics.selectedIndex + by + graphics.options.length) % graphics.options.length;
      apply({ ...settings, graphics: graphics.value });
    } else if (kind(el)) ask.find((a) => a.name === el.dataset.name && a.el !== el)?.el.focus();
  }
  function move(by) {
    const here = document.activeElement, all = stops().filter((el) => !kind(here) || !kind(el) || kind(el) === kind(here)), at = all.indexOf(here); // straight down a column
    all[(at + by + all.length) % all.length].focus();
  }

  // ---- keys and buttons ----
  const ask = []; // the button for each of them: { kind: 'keys' or 'pad', name, el }
  for (const [name, [text, key, button]] of Object.entries(ACTIONS)) {
    const cell = (kind, has) => { if (has === undefined) return make('span', { textContent: name === 'pause' ? 'Esc' : '' }); const el = make('button', { type: 'button' }); Object.assign(el.dataset ??= {}, { kind, name }); el.addEventListener('click', () => listen({ kind, name, el, left: PATIENCE })); el.addEventListener('blur', () => listen(null)); ask.push({ kind, name, el }); return el; };
    $('binds').append(make('span', { textContent: text }), cell('pad', button), cell('keys', key));
  }
  const first = ask[0].el;
  function label() { for (const a of ask) { const text = a.kind === 'pad' ? buttonName(settings.pad[a.name]) : keyName(settings.keys[a.name]), now = asking?.el === a.el; a.el.textContent = now ? 'Press...' : text; a.el.ariaLabel = `${ACTIONS[a.name][0]}, ${a.kind === 'pad' ? 'gamepad' : 'keyboard'}: ${now ? 'press the one you want' : text}`; } }
  const note = (text) => { $('bindsNote').textContent = text; };
  function listen(next) { if (!next && !asking) return; asking = next; note(next ? `Press the ${next.kind === 'pad' ? 'button on the gamepad' : 'key'} you want. Esc leaves it as it is.` : ''); label(); }
  function give(to) {
    const { kind, name } = asking, other = Object.keys(settings[kind]).find((n) => n !== name && settings[kind][n] === to), called = kind === 'pad' ? buttonName : keyName;
    apply({ ...settings, [kind]: bind(settings[kind], name, to) });
    listen(null);
    if (other) note(`${called(to)} was ${ACTIONS[other][0].toLowerCase()} before, which is ${called(settings[kind][other])} now.`);
  }

  // ---- maps ----
  $('evening').checked = evening;
  $('evening').addEventListener('change', () => { if (!light($('evening').checked)) tell('This browser does not let the page store it.'); });
  const tell = (why) => { $('mapNote').textContent = why || (TROUBLE === null ? 'Another map or light starts the game again.' : `Your map could not be used: ${TROUBLE}`); };
  /** What the editor is making, if one can ride it and does not do so already. */
  function drafted() { try { const { raw } = JSON.parse(draft()), text = writeMap(raw), faults = []; readMap(text, faults); return faults.length || text === source() ? [] : [[text, raw.name, 'from the editor']]; } catch { return []; } }
  function list() {
    $('mapList').replaceChildren(...[...(CHOSEN ? [] : [[null, MAP.name]]), ...Object.entries(HOUSE).map(([key, { name }]) => [key, name]), ...drafted()].map(([map, text, more = '']) => {
      const here = map === CHOSEN, b = make('button', { type: 'button', className: here ? 'here' : '' }, text, make('small', { textContent: here ? 'you ride it' : more }));
      b.addEventListener('click', () => { if (here) box.close(); else if (!play(map)) tell('This browser does not let the page store a map.'); });
      return b;
    }));
  }

  // ---- lessons and records ----
  function learned() {
    $('lessonNote').textContent = tricks.lessons ? 'Short exercises, one stunt each. Choose one; choose it again to end it.' : 'The lessons are on the playground: choose it under Maps.';
    $('lessonList').replaceChildren(...(tricks.lessons ? tricks.lessons() : []).map(([name, done, on], i) => {
      const b = make('button', { type: 'button', className: on ? 'here' : '' }, name, make('small', { textContent: done ? 'done' : '' }));
      b.addEventListener('click', () => { tricks.learn(on ? -1 : i); if (on) open('tricks'); else box.close(); });
      return b;
    }));
    $('recordList').replaceChildren(...tricks.records().flatMap(([what, much]) => [make('dt', { textContent: what }), make('dd', { textContent: much || '–' })]));
  }

  for (const [field, key, tidy] of [[name, 'name', cleanName], [number, 'number', cleanNumber]]) field.addEventListener('input', () => {
    const text = tidy(field.value);
    if (field.value.toUpperCase() !== text) field.value = text; // leaves the caret alone unless something was not allowed
    apply({ ...settings, [key]: text });
  });
  swing.addEventListener('change', () => apply({ ...settings, swing: swing.checked }));
  ghost.addEventListener('change', () => apply({ ...settings, ghost: ghost.checked }));
  rumble.addEventListener('change', () => apply({ ...settings, rumble: rumble.checked }));
  swap.addEventListener('change', () => apply({ ...settings, swap: swap.checked }));
  volume.addEventListener('input', louder);
  graphics.addEventListener('change', () => apply({ ...settings, graphics: graphics.value }));
  values.addEventListener('change', () => apply({ ...settings, values: values.checked }));
  const file = $('mapFile');
  file.addEventListener('change', () => { if (file.files[0]) take(file.files[0]).then(tell); file.value = ''; }); // emptied, or the same file could not be chosen again once it is mended
  $('loadMap').addEventListener('click', () => file.click());
  $('saveMap').addEventListener('click', () => save());
  $('linkMap').addEventListener('click', async () => {
    try {
      const text = await link();
      try { await navigator.clipboard.writeText(text); tell('The link is copied. Whoever opens it rides this map.'); } catch { prompt('Copy this link:', text); } // not every browser lets a page do that
    } catch (error) { tell(`No link for this map: ${error.message}`); }
  });
  $('sameMap').addEventListener('click', again);
  $('sameMap').hidden = TROUBLE === null;
  $('mapNow').textContent = MAP.name;
  $('resume').addEventListener('click', () => box.close());
  film.addEventListener('click', () => { box.close(); tricks.film(); });
  for (const [page, [door, done]] of Object.entries(PAGES)) if (door) { $(door).addEventListener('click', () => open(page)); $(done).addEventListener('click', back); }
  $('usualControls').addEventListener('click', () => { const { keys, pad, swap, rumble } = clean(); apply({ ...settings, keys, pad, swap, rumble }); fill(); });
  $('defaults').addEventListener('click', () => { const { shapes, colors, keys, pad, swap, rumble } = settings; apply({ ...clean(), shapes, colors, keys, pad, swap, rumble }); fill(); }); // the bike, the rider and the controls have buttons of their own
  box.addEventListener('cancel', (e) => { e.preventDefault(); back(); }); // the browser's own Escape, when nothing on the page has the focus
  addEventListener('touchmove', (e) => { if (e.target === box && e.cancelable) e.preventDefault(); }, { passive: false }); // a finger beside the page turns the bike or moves the map, and does not scroll the page; the window listens, or the browser would not ask there
  box.addEventListener('close', () => { listen(null); $('plan').hidden = true; show(''); });
  box.addEventListener('keydown', (e) => {
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], line = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (asking) {
      if (e.key === 'Escape') listen(null); else if (asking.kind === 'keys' && !e.repeat) { if (free(e.code)) give(e.code); else note('The browser needs this key. Press another one.'); }
    } else if (e.key === 'Escape') { if (!e.repeat) back(); } else if (editor()?.key(e.code, e)); else if (line) move(line); else if (side && (turns(e.target) || kind(e.target))) step(e.target, side); else return;
    e.preventDefault(); e.stopPropagation(); // or the Escape that closes the menu would also reach the game, which opens it
  });

  return {
    get shown() { return box.open; },
    /** The part of the window's width the page covers while it shows any page but the first, else 0. */
    get covers() { return $('paused').hidden ? box.offsetWidth / innerWidth : 0; },
    /** Whether the editor's plan covers the picture. */
    get flat() { return shown() === 'mapper'; },
    open() { fill(); tell(); open('paused'); },
    /** Says among the maps why one cannot be used. */
    map(why) { open('maps'); tell(why); },
    /** Names the profile the picture is drawn with where it is not the one chosen: "Auto (High)". Nothing: it is about to change, which stops the page for a moment. */
    drawing(profile) {
      const chosen = settings.graphics, other = profile && profile !== chosen;
      $('graphicsNote').textContent = !profile ? 'Changing the picture...' : other && chosen !== 'auto' ? `${names[chosen]} does not work on this computer.` : 'Auto goes by how fast your computer draws.';
      for (const o of graphics.options) o.text = names[o.value] + (other && o.value === chosen ? ` (${names[profile]})` : '');
    },
    /** The gamepad's share, once per frame. */
    update(controls, dt) {
      const { nav, ok, reset, pause, button = -1 } = controls;
      if (asking) {
        asking.left -= dt;
        if (asking.kind === 'pad' && button >= 0 && buttonName(button)) { deaf = button === 0; held = `${nav.x},${nav.y}`; give(button); } else if (asking.left < 0 || (reset && asking.kind === 'keys')) listen(null);
        return;
      }
      if (pause) return box.close();
      if (reset) return back();
      editor()?.update(controls, dt);
      const el = document.activeElement, way = `${nav.x},${nav.y}`;
      if (ok && deaf) deaf = false; else if (ok) { if (turns(el)) step(el, 1); else if (el.type !== 'text') el.click(); }
      if (way !== held) { held = way; wait = FIRST_REPEAT; } else if ((wait -= dt) > 0) return; else wait = REPEAT;
      if (nav.y) move(-nav.y); else if (nav.x) step(el, nav.x);
    },
  };
}
