import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';
import { createMenu } from '../src/menu.js';
import { BIKE, RIDER, css, paintOf } from '../src/livery.js';
import { clean, wear } from '../src/settings.js';

const studio = { looked: [], look(parts) { this.looked.push(parts); }, flash() {}, turn() {}, zoom() {} }, none = () => {}, tricks = { filmed: () => true };
/** Just enough of a page for the menu: its elements by id, and what listens to the window. */
function page() {
  const game = {}, elements = {};
  const element = () => ({ on: {}, options: [], hidden: true, style: {}, classList: { add() {}, remove() {} }, addEventListener(type, f) { const first = this.on[type]; this.on[type] = first ? (e) => { first(e); f(e); } : f; }, append(...kids) { (this.kids ??= []).push(...kids); }, replaceChildren(...kids) { this.kids = kids; }, focus() { document.activeElement = this; this.on.focus?.(); }, click() { this.on.click?.(); }, close() { this.open = false; }, showModal() { this.open = true; } });
  Object.assign(globalThis, { document: { getElementById: (id) => (elements[id] ??= element()), createElement: element }, addEventListener: (type, f) => { game[type] = f; } });
  return { game, elements };
}

test('the Escape that closes the menu does not open it again', () => {
  const { game, elements } = page();
  const menu = createMenu(clean(), none, studio, none, tricks), input = createInput(() => menu.shown);
  const press = () => { // the menu hears a key before the game does, as its element lies in the page
    let stopped = false;
    const e = { key: 'Escape', code: 'Escape', target: {}, preventDefault() {}, stopPropagation() { stopped = true; } };
    if (menu.shown) elements.menu.on.keydown(e);
    if (!stopped) game.keydown(e);
    if (input(1 / 60).pause) menu.open();
    game.keyup(e); input(1 / 60);
    return menu.shown;
  };
  assert.deepEqual([press(), press(), press()], [true, false, true]);
});

test('the volume slider moves with mouse, keys and gamepad, and tells the game each time', () => {
  const { elements } = page(), told = [];
  const menu = createMenu(clean({ volume: 50 }), (chosen) => told.push(chosen.volume), studio, none, tricks), slider = elements.volume;
  Object.assign(slider, { type: 'range', stepUp(n) { this.value = Math.min(100, +this.value + 5 * n); } });
  menu.open();
  assert.equal(slider.value, 50);
  slider.value = '30'; slider.on.input();
  document.activeElement = slider;
  menu.update({ nav: { x: 1, y: 0 } }, 1 / 60);
  menu.update({ nav: { x: 0, y: 0 } }, 1 / 60);
  menu.update({ nav: { x: -1, y: 0 } }, 1 / 60);
  assert.deepEqual(told, [30, 35, 30]);
});

test('the whole menu by gamepad: move, choose, change to the side, back, close', () => {
  const { elements } = page(); let now;
  const menu = createMenu(clean({ number: 999 }), (chosen) => { now = chosen; wear(chosen); }, studio, none, tricks), REST = { nav: { x: 0, y: 0 } }, el = (id) => document.getElementById(id), at = () => Object.keys(elements).find((id) => elements[id] === document.activeElement);
  const press = (controls) => { menu.update({ ...REST, ...controls }, 1 / 60); menu.update(REST, 1 / 60); };
  const list = ['resume', 'toSettings', 'number', 'graphics', 'back'].map((id) => Object.assign(el(id), { offsetParent: {} }));
  el('menu').querySelectorAll = () => list;
  Object.assign(el('graphics'), { type: 'select-one', options: ['auto', 'fast', 'high'].map((value) => ({ value })), selectedIndex: 0 });
  Object.defineProperty(el('graphics'), 'value', { get() { return this.options[this.selectedIndex].value; }, set(v) { this.selectedIndex = this.options.findIndex((o) => o.value === v); } });
  menu.open();
  press({ nav: { x: 0, y: -1 } }); assert.equal(at(), 'toSettings');
  press({ nav: { x: 0, y: 1 } }); press({ nav: { x: 0, y: 1 } }); assert.equal(at(), 'back', 'from the first on to the last');
  el('toSettings').focus(); press({ ok: true });
  assert.ok(!el('settings').hidden && el('paused').hidden);
  assert.equal(at(), 'number');
  press({ nav: { x: 1, y: 0 } }); assert.equal(+now.number, 0, '999 goes on to 0');
  press({ nav: { x: -1, y: 0 } }); assert.equal(+now.number, 999);
  menu.update({ nav: { x: -1, y: 0 } }, 1 / 60);
  for (let i = 0; i < 60; i++) menu.update({ nav: { x: -1, y: 0 } }, 1 / 60);
  assert.ok(now.number > 988 && now.number < 996, `held for a second: ${now.number}`);
  el('graphics').focus(); press({ ok: true }); assert.equal(now.graphics, 'fast');
  press({ reset: true }); assert.ok(menu.shown && !el('paused').hidden);
  press({ reset: true }); assert.ok(!menu.shown, 'B on the first page closes it');
  menu.open(); press({ pause: true }); assert.ok(!menu.shown);
  wear(clean());
});

test("the rider's page paints the rider, and its own button leaves the bike alone", () => {
  const { elements } = page(), made = [], { createElement } = document; let now = clean({ colors: { tank: 7 }, shapes: { tail: 'edge' } }), shown;
  document.createElement = (tag) => { const el = Object.assign(createElement(), { tag }); made.push(el); return el; };
  const menu = createMenu(now, (chosen) => { now = chosen; wear(chosen); }, studio, (what) => { shown = what; }, tricks), rest = { nav: { x: 0, y: 0 } };
  menu.open(); elements.toWardrobe.on.click();
  assert.deepEqual([shown, elements.wardrobe.hidden, elements.garage.hidden], ['rider', false, true]);
  const inputs = made.filter(({ tag, type }) => tag === 'input' && type === 'color'), shell = inputs[inputs.length - Object.values(RIDER).reduce((sum, parts) => sum + (Object.keys(parts).length > 1) + Object.keys(parts).length, 0) + 1], seen = new Set();
  shell.focus();
  assert.deepEqual([elements.wardrobePartName.textContent, elements.garagePartName.textContent], ['Helmet: Shell', 'Choose a part']);
  for (let i = 0; i < 13; i++) { menu.update({ nav: { x: 1, y: 0 } }, 1 / 60); menu.update(rest, 1 / 60); assert.ok(Number.isInteger(now.colors.shell)); seen.add(now.colors.shell); }
  assert.ok(seen.size >= 12, `${seen.size} colours, round and round`);
  elements.wardrobeOwnAll.on.click();
  assert.deepEqual([now.colors, now.shapes], [{ tank: 7 }, { tail: 'edge' }]);
  // other clothes have other parts, and only those take a colour
  const [outfit, , top] = made.filter(({ tag }) => tag === 'select').slice(-6), line = (label) => made.find(({ tag, kids }) => tag === 'label' && kids[0] === label), all = inputs[inputs.indexOf(shell) + Object.keys(RIDER.Helmet).length], skin = inputs.at(-1);
  skin.focus(); menu.update({ nav: { x: 1, y: 0 } }, 1 / 60); menu.update(rest, 1 / 60); // under the suit too, in a tone of its own
  assert.deepEqual([elements.wardrobePartName.textContent, now.colors.skin], ['Skin: Tone, covered now', 0xb67f58]);
  line('Zip').kids[1].focus(); assert.ok(!line('Zip').hidden && line('Hood').hidden && !line('Tone').hidden);
  top.value = 'tshirt'; top.on.change();
  assert.ok(line('Zip').hidden && !line('Tone').hidden && now.shapes.top === 'tshirt' && elements.wardrobePartName.textContent === 'Choose a part');
  all.value = '#00ff00'; all.on.input();
  assert.deepEqual([now.colors.jacket, now.colors.ribs, now.colors.zip, now.colors.hood], [0x00ff00, 0x00ff00, undefined, undefined]);
  // and a whole outfit at once, which the pieces may then leave
  assert.equal(outfit.value, '', 'a T-shirt over racing trousers is no outfit of the list');
  outfit.focus(); menu.update({ nav: { x: 1, y: 0 } }, 1 / 60); menu.update(rest, 1 / 60); assert.deepEqual([outfit.value, top.value], ['race', 'suit']);
  outfit.value = 'summer'; outfit.on.change();
  assert.deepEqual([now.shapes, top.value], [{ tail: 'edge', helmet: 'open', top: 'tshirt', legs: 'shorts', hands: 'bare', feet: 'low' }, 'tshirt']);
  assert.ok(line('Leather') === undefined && line('Peak').hidden && !line('Scarf').hidden && !line('Laces').hidden && line('Buckles').hidden);
  elements.wardrobeOwnAll.on.click(); assert.deepEqual([outfit.value, now.shapes], ['race', { tail: 'edge' }]);
  elements.wardrobeDone.on.click(); assert.ok(!shown && !elements.paused.hidden);
  wear(clean());
});

test("the bike's page paints one part, a whole group and what was clicked on the bike, and puts it all back", () => {
  const { elements } = page(), made = {}, { createElement } = document; let now = clean({ colors: { boots: 5, tank: 7 } }), shown;
  document.createElement = (tag) => { const el = createElement(); (made[tag] ??= []).push(el); el.closest = () => null; el.offsetParent = {}; return el; };
  document.getElementById('menu').offsetWidth = 390; elements.menu.setPointerCapture = none; Object.assign(globalThis, { innerWidth: 1000, innerHeight: 500 });
  wear(now);
  const menu = createMenu(now, (chosen) => { now = chosen; wear(chosen); }, { ...studio, pick: () => 'cases' }, (what) => { shown = what; }, tricks);
  const input = (part) => made.input[Object.values(BIKE).flatMap((parts) => [null, ...Object.keys(parts)]).indexOf(part)]; // each group starts with the row for all of it
  menu.open(); elements.toGarage.on.click();
  assert.ok(shown === 'bike' && !elements.garage.hidden && document.activeElement === made.summary[0]);
  input('fork').focus(); menu.update({ nav: { x: 1, y: 0 } }, 1 / 60); menu.update({ nav: { x: 0, y: 0 } }, 1 / 60);
  assert.deepEqual([now.colors, elements.garagePartName.textContent, input('fork').value], [{ boots: 5, tank: 7, fork: paintOf('fork') }, 'Suspension: Fork tubes', css(paintOf('fork'))]);
  input(null).value = '#ff0000'; input(null).on.input(); // the first group
  for (const part of Object.keys(BIKE.Plastics)) assert.equal(now.colors[part], 0xff0000);
  const at = { target: elements.menu, clientX: 700, clientY: 200, preventDefault: none };
  elements.menu.on.pointerdown(at); elements.menu.on.pointerup(at);
  assert.deepEqual([elements.garagePartName.textContent, document.activeElement === input('cases')], ['Engine: Cases', true]);
  const [set, fender, , , , , wheels, front, rear] = made.select, step = (el, x) => { el.focus(); el.type = 'select-one'; menu.update({ nav: { x, y: 0 } }, 1 / 60); menu.update({ nav: { x: 0, y: 0 } }, 1 / 60); };
  step(rear, -1);
  assert.deepEqual([now.shapes, rear.value, wheels.value], [{ rearWheel: 'disc' }, 'disc', ''], 'one back from the first is the last; the two are no set now');
  front.value = 'disc'; front.on.change(); assert.deepEqual([now.shapes, wheels.value], [{ rearWheel: 'disc', frontWheel: 'disc' }, 'disc']);
  step(set, 1);
  assert.deepEqual([set.value, fender.value, now.shapes], ['edge', 'edge', { rearWheel: 'disc', frontWheel: 'disc', fender: 'edge', plate: 'edge', shroud: 'edge', side: 'edge', tail: 'edge' }], 'a whole set at once');
  step(fender, 1); assert.equal(set.value, ''); step(set, 1); assert.equal(fender.value, 'motard', 'from a mixed set to the first');
  made.button[4].on.click(); assert.equal(now.colors.cases, 0xd4141c);
  elements.garageOwnPart.on.click(); assert.ok(!('cases' in now.colors) && now.colors.tank === 7);
  elements.defaults.on.click(); assert.deepEqual([now.colors.boots, now.colors.tank, now.shapes.frontWheel], [5, 7, 'disc'], "the settings' own button leaves the bike and the rider alone");
  elements.garageOwnAll.on.click(); assert.deepEqual([now.colors, now.shapes], [{ boots: 5 }, {}]);
  elements.garageDone.on.click(); assert.ok(!shown && !elements.paused.hidden);
  wear(clean());
});

test('a key and a button are changed in the menu, by keyboard and by gamepad', () => {
  const { elements } = page(); let now = clean();
  const menu = createMenu(now, (chosen) => { now = chosen; }, studio, none, tricks), cells = elements.binds.kids.filter((k) => k.dataset), cell = (kind, name) => cells.find((c) => c.dataset.kind === kind && c.dataset.name === name), press = (code, more) => elements.menu.on.keydown({ key: code, code, target: {}, preventDefault() {}, stopPropagation() {}, ...more });
  const frame = (more) => menu.update({ nav: { x: 0, y: 0 }, button: -1, ...more }, 1 / 60), note = () => elements.bindsNote.textContent, gas = cell('keys', 'throttle'), pull = cell('pad', 'throttle');
  menu.open(); elements.toControls.click(); assert.equal(elements.controls.hidden, false); assert.deepEqual([gas.textContent, pull.textContent], ['W', 'RT']);
  gas.click(); assert.equal(gas.textContent, 'Press...'); press('Enter', { repeat: true }); press('F5'); assert.match(note(), /browser/); press('KeyS');
  assert.deepEqual([now.keys.throttle, now.keys.frontBrake, gas.textContent, note()], ['KeyS', 'KeyW', 'S', 'S was front brake before, which is W now.']);
  gas.click(); press('Escape'); assert.deepEqual([now.keys.throttle, gas.textContent, elements.controls.hidden], ['KeyS', 'S', false], 'Escape only leaves it');
  document.activeElement = pull; frame({ ok: true }); assert.equal(pull.textContent, 'Press...'); frame({ button: 0, nav: { x: 0, y: 0 } }); assert.deepEqual([now.pad.throttle, now.pad.clutch, pull.textContent], [0, 7, 'A']);
  frame({ ok: true }); assert.equal(pull.textContent, 'A', 'letting go of A does not ask again'); frame({ ok: true }); assert.equal(pull.textContent, 'Press...');
  for (let i = 0; i < 400; i++) frame(); assert.equal(pull.textContent, 'A', 'it does not wait for ever');
  frame({ nav: { x: 1, y: 0 } }); assert.equal(document.activeElement, gas); frame({ reset: true }); assert.ok(elements.controls.hidden && !elements.paused.hidden);
  elements.defaults.click(); assert.equal(now.pad.throttle, 0, 'the settings leave the controls alone');
  elements.usualControls.click(); assert.deepEqual([now.keys, now.pad], [clean().keys, clean().pad]);
});

test('the maps are a list to choose from: those of the game, and what the editor is making once one can ride it', () => {
  const { elements } = page(), store = new Map(), raw = { format: 'motard-map', version: 2, name: 'Mine', start: { at: [0, 0] }, objects: [] }; let started = 0;
  Object.assign(globalThis, { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }, location: { reload() { started++; } } });
  const menu = createMenu(clean(), none, studio, none, tricks), list = () => { menu.open(); elements.toMaps.click(); return elements.mapList.kids; }, name = (b) => b.kids[0];
  assert.deepEqual(list().map(name), ['Playground', 'Supermoto circuit', 'Airport']);
  store.set('motard-draft', JSON.stringify({ raw: { ...raw, objects: [{ type: 'bowl', at: [0, 0] }] } })); assert.equal(list().length, 3, 'the start lies in a bowl');
  store.set('motard-draft', JSON.stringify({ raw })); assert.deepEqual(list().map(name), ['Playground', 'Supermoto circuit', 'Airport', 'Mine']);
  list()[0].click(); assert.ok(!menu.shown && !started, 'one rides it already');
  list()[3].click(); assert.ok(started === 1 && JSON.parse(store.get('motard-map')).name === 'Mine');
  list()[1].click(); assert.ok(started === 2 && store.get('motard-map') === 'circuit');
});
