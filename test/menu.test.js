import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/input.js';
import { createMenu } from '../src/menu.js';
import { clean } from '../src/settings.js';

/** Just enough of a page for the menu: its elements by id, and what listens to the window. */
function page() {
  const game = {}, elements = {};
  const element = () => ({ on: {}, options: [], hidden: true, addEventListener(type, f) { this.on[type] = f; }, append() {}, focus() {}, close() { this.open = false; }, showModal() { this.open = true; } });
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
