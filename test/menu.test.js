import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';
import { createMenu } from '../src/menu.js';
import { BIKE, css, paintOf } from '../src/livery.js';
import { RIDER, clean, wear } from '../src/settings.js';

const studio = { looked: [], look(parts) { this.looked.push(parts); }, flash() {}, turn() {}, zoom() {} }, none = () => {};
/** Just enough of a page for the menu: its elements by id, and what listens to the window. */
function page() {
  const game = {}, elements = {};
  const element = () => ({ on: {}, options: [], hidden: true, style: {}, classList: { add() {}, remove() {} }, addEventListener(type, f) { this.on[type] = f; }, append() {}, focus() { document.activeElement = this; this.on.focus?.(); }, click() { this.on.click?.(); }, close() { this.open = false; }, showModal() { this.open = true; } });
  Object.assign(globalThis, { document: { getElementById: (id) => (elements[id] ??= element()), createElement: element }, addEventListener: (type, f) => { game[type] = f; } });
  return { game, elements };
}

test('the Escape that closes the menu does not open it again', () => {
  const { game, elements } = page();
  const menu = createMenu(clean(), none, studio, none), input = createInput(() => menu.shown);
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
  const menu = createMenu(clean({ volume: 50 }), (chosen) => told.push(chosen.volume), studio, none), slider = elements.volume;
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
  const menu = createMenu(clean({ number: 999 }), (chosen) => { now = chosen; wear(chosen); }, studio, none), REST = { nav: { x: 0, y: 0 } }, el = (id) => document.getElementById(id), at = () => Object.keys(elements).find((id) => elements[id] === document.activeElement);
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
  assert.equal(document.activeElement.type, 'color', 'the first colour');
  const seen = new Set();
  for (let i = 0; i < 13; i++) { press({ nav: { x: 1, y: 0 } }); assert.ok(Object.values(now.colors).every(Number.isInteger)); seen.add(JSON.stringify(now.colors)); }
  assert.ok(seen.size >= 12, `${seen.size} colours, round and round`);
  el('number').focus(); press({ nav: { x: 1, y: 0 } }); assert.equal(+now.number, 0, '999 goes on to 0');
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

test("the bike's page paints one part, a whole group and what was clicked on the bike, and puts it all back", () => {
  const { elements } = page(), made = {}, { createElement } = document; let now = clean({ colors: { suit: 5, tank: 7 } }), shown = false;
  document.createElement = (tag) => { const el = createElement(); (made[tag] ??= []).push(el); el.closest = () => null; el.offsetParent = {}; return el; };
  document.getElementById('menu').offsetWidth = 390; elements.menu.setPointerCapture = none; Object.assign(globalThis, { innerWidth: 1000, innerHeight: 500 });
  wear(now);
  const menu = createMenu(now, (chosen) => { now = chosen; wear(chosen); }, { ...studio, pick: () => 'cases' }, (on) => { shown = on; });
  const input = (part) => made.input[Object.keys(RIDER).length + Object.values(BIKE).flatMap((parts) => [null, ...Object.keys(parts)]).indexOf(part)]; // each group starts with the row for all of it
  menu.open(); elements.toGarage.on.click();
  assert.ok(shown && !elements.garage.hidden && document.activeElement === made.summary[0]);
  input('fork').focus(); menu.update({ nav: { x: 1, y: 0 } }, 1 / 60); menu.update({ nav: { x: 0, y: 0 } }, 1 / 60);
  assert.deepEqual([now.colors, elements.partName.textContent, input('fork').value], [{ suit: 5, tank: 7, fork: paintOf('fork') }, 'Fork tubes', css(paintOf('fork'))]);
  input(null).value = '#ff0000'; input(null).on.input(); // the first group
  for (const part of Object.keys(BIKE.Plastics)) assert.equal(now.colors[part], 0xff0000);
  const at = { target: elements.menu, clientX: 700, clientY: 200, preventDefault: none };
  elements.menu.on.pointerdown(at); elements.menu.on.pointerup(at);
  assert.deepEqual([elements.partName.textContent, document.activeElement === input('cases')], ['Cases', true]);
  const [set, fender, , , , , wheels, front, rear] = made.select, step = (el, x) => { el.focus(); el.type = 'select-one'; menu.update({ nav: { x, y: 0 } }, 1 / 60); menu.update({ nav: { x: 0, y: 0 } }, 1 / 60); };
  step(rear, -1);
  assert.deepEqual([now.shapes, rear.value, wheels.value], [{ rearWheel: 'disc' }, 'disc', ''], 'one back from the first is the last; the two are no set now');
  front.value = 'disc'; front.on.change(); assert.deepEqual([now.shapes, wheels.value], [{ rearWheel: 'disc', frontWheel: 'disc' }, 'disc']);
  step(set, 1);
  assert.deepEqual([set.value, fender.value, now.shapes], ['edge', 'edge', { rearWheel: 'disc', frontWheel: 'disc', fender: 'edge', plate: 'edge', shroud: 'edge', side: 'edge', tail: 'edge' }], 'a whole set at once');
  step(fender, 1); assert.equal(set.value, ''); step(set, 1); assert.equal(fender.value, 'motard', 'from a mixed set to the first');
  made.button[4].on.click(); assert.equal(now.colors.cases, 0xd4141c);
  elements.ownPart.on.click(); assert.ok(!('cases' in now.colors) && now.colors.tank === 7);
  elements.defaults.on.click(); assert.deepEqual([now.colors.suit, now.colors.tank, now.shapes.frontWheel], [undefined, 7, 'disc'], "the settings' own button leaves the bike alone");
  elements.ownBike.on.click(); assert.deepEqual([now.colors, now.shapes], [{}, {}]);
  elements.painted.on.click(); assert.ok(!shown && !elements.paused.hidden);
  wear(clean());
});
