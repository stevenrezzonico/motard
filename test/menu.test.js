import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';
import { createMenu } from '../src/menu.js';
import { clean, wear } from '../src/settings.js';

/** Just enough of a page for the menu: its elements by id, and what listens to the window. */
function page() {
  const game = {}, elements = {};
  const element = () => ({ on: {}, options: [], hidden: true, addEventListener(type, f) { this.on[type] = f; }, append() {}, focus() { document.activeElement = this; }, click() { this.on.click?.(); }, close() { this.open = false; }, showModal() { this.open = true; } });
  Object.assign(globalThis, { document: { getElementById: (id) => (elements[id] ??= element()), createElement: element }, addEventListener: (type, f) => { game[type] = f; } });
  return { game, elements };
}

test('the Escape that closes the menu does not open it again', () => {
  const { game, elements } = page();
  const menu = createMenu(clean(), () => {}), input = createInput(() => menu.shown);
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
  const menu = createMenu(clean({ volume: 50 }), (chosen) => told.push(chosen.volume)), slider = elements.volume;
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
  const menu = createMenu(clean({ number: 999 }), (chosen) => { now = chosen; wear(chosen); }), REST = { nav: { x: 0, y: 0 } }, el = (id) => document.getElementById(id), at = () => Object.keys(elements).find((id) => elements[id] === document.activeElement);
  const press = (controls) => { menu.update({ ...REST, ...controls }, 1 / 60); menu.update(REST, 1 / 60); };
  const list = ['resume', 'toSettings', 'number', 'graphics', 'back'].map((id) => Object.assign(el(id), { offsetParent: {} }));
  el('menu').querySelectorAll = () => list;
  Object.assign(el('graphics'), { options: ['auto', 'fast', 'high'].map((value) => ({ value })), selectedIndex: 0 });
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
