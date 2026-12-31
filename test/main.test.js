// The built page on a browser that only pretends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), ids = new Set([...html.slice(0, html.indexOf('<script>')).matchAll(/id="(\w+)"/g)].map((m) => m[1]));
ids.add('error');
const answers = { getParameter: 8, getProgramParameter: true, getActiveUniform: { name: 'uDetail' }, isContextLost: false, getError: 0, checkFramebufferStatus: 'FRAMEBUFFER_COMPLETE', getInternalformatParameter: [4] };
const pretend = (own) => new Proxy(own, { get: (o, n) => (n in o ? o[n] : /^[A-Z]/.test(n) ? n : () => (n === 'getExtension' ? pretend({}) : answers[n] ?? {})) });
function page(stored = {}, change = () => {}) {
  const heard = {}, frames = [], els = {}, errors = [];
  const el = () => { const on = {}, e = { style: {}, classList: { toggle() {}, add() {}, remove() {} }, options: [], hidden: false, on, clientWidth: 1200, clientHeight: 700, offsetWidth: 390, setAttribute(k, v) { assert.ok(!/NaN|undefined/.test(v), `${k}="${v}"`); e[k] = v; }, addEventListener: (t, f) => { (on[t] ??= []).push(f); }, append() {}, before() {}, remove() {}, focus() {}, querySelectorAll: () => [{ offsetParent: {}, focus() {}, addEventListener() {} }], showModal() { e.open = true; }, close() { e.open = false; }, getContext: (kind) => (kind === 'webgl2' ? pretend({ drawingBufferWidth: 1200, drawingBufferHeight: 700 }) : pretend({})), cloneNode: el, open: false }; e.children = [0, 1, 2].map(() => ({ style: {} })); let kid; Object.defineProperty(e, 'firstElementChild', { get: () => (kid ??= el()) }); return e; };
  const window = { console: { ...console, error: (e) => errors.push(e) }, setTimeout, clearTimeout, devicePixelRatio: 1, innerWidth: 1200, innerHeight: 700, screen: { width: 1200, height: 700 }, performance, navigator: { getGamepads: () => [] },
    document: { hidden: false, getElementById: (id) => (ids.has(id) ? els[id] ??= el() : null), createElement: el, addEventListener() {} }, addEventListener: (t, f) => { (heard[t] ??= []).push(f); }, requestAnimationFrame: (f) => frames.push(f), localStorage: { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; }, removeItem(key) { delete stored[key]; } }, location: { reload() { window.reloads++; } }, reloads: 0 };
  window.window = window; change(window);
  runInContext(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), createContext(window));
  let time = performance.now();
  return { window, els, errors, ready: async () => { for (let i = 0; i < 300 && !window.__game && !errors.length; i++) await new Promise((r) => setTimeout(r, 20)); assert.deepEqual(errors, []); }, key: (code, type = 'keydown') => heard[type].forEach((f) => f({ code, preventDefault() {} })), run: (n) => { while (n--) for (const f of frames.splice(0)) f(time += 1000 / 60); } };
}

test('the page starts, rides, crashes, goes back to the start and opens its menu', async () => {
  const { window, els, errors, ready, key, run } = page();
  await ready();
  const { bike } = window.__game;
  key('KeyW');
  window.innerWidth = 0; run(60);
  assert.ok(Math.abs(bike.pos.z + 66) < 0.1, 'a page without a size waits');
  window.innerWidth = 1200; run(180);
  assert.ok(bike.pos.z > -60 && +els.speed.firstElementChild.textContent > 20, `${bike.pos.z} ${els.speed.firstElementChild.textContent}`);
  key('KeyW', 'keyup'); key('KeyR'); key('KeyR', 'keyup'); run(2); key('KeyR'); run(2);
  assert.ok(Math.hypot(bike.pos.x, bike.pos.z + 66) < 0.5 && bike.vel.length() < 0.5);
  key('Escape'); run(3);
  assert.ok(els.menu.open);
  key('Escape', 'keyup'); els.toGarage.on.click[0](); run(20);
  assert.ok(!els.garage.hidden && els.paused.hidden && window.__game.scene.camera.position.x !== undefined);
  els.garageDone.on.click[0](); run(3);
  assert.ok(els.garage.hidden && !els.paused.hidden);
  els.toWardrobe.on.click[0](); run(20); assert.ok(!els.wardrobe.hidden && els.paused.hidden);
  els.wardrobeDone.on.click[0](); run(3); assert.ok(els.wardrobe.hidden && !els.paused.hidden);
  assert.deepEqual(errors, []);
});

test('a D-pad still held from the menu does not move the camera; pressed again it does', async () => {
  const { window, els, errors, ready, key, run } = page(), pad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, up = (on) => { pad.buttons[12] = { pressed: on, value: +on }; run(5); };
  window.navigator.getGamepads = () => [pad];
  await ready();
  run(5); key('Escape'); key('Escape', 'keyup'); run(3);
  assert.ok(els.menu.open);
  up(true); els.menu.close(); run(10);
  assert.ok(!/^Custom/.test(els.camera.children[0].textContent), els.camera.children[0].textContent);
  up(false); up(true);
  assert.match(els.camera.children[0].textContent, /^Custom/);
  assert.deepEqual(errors, []);
});

test("the player's map is built and named; one that cannot be used is not, and the page says why", async () => {
  const text = readFileSync(new URL('../maps/small-park.json', import.meta.url), 'utf8'), KEY = 'motard-map', TRIED = 'motard-map-tried';
  let stored = { [KEY]: text }, { window, els, ready, run } = page(stored);
  assert.ok(stored[TRIED], 'in doubt until the first picture');
  await ready(); run(3);
  assert.deepEqual([window.__game.bike.pos.z, els.camera.children[0].textContent, els.camera.children[1].textContent, TRIED in stored], [-75, 'Small park', 'by Motard', false]);
  stored = { [KEY]: text.replace('"width": 6', '"width": 600') }; ({ window, els, ready, run } = page(stored));
  await ready(); run(3);
  assert.ok(window.__game.bike.pos.z === -66 && /could not be used/.test(els.camera.children[0].textContent) && /objects\[0\]\.width/.test(els.camera.children[1].textContent), els.camera.children[1].textContent);
  stored = { [KEY]: text }; ({ window } = page(stored, (w) => { w.document.createElement = () => { throw new Error('too much'); }; }));
  for (let i = 0; i < 300 && !window.reloads; i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([window.reloads, stored[TRIED], stored[KEY] === text], [1, 'too much', true], 'a start that fails goes back to the original map');
});

test('laps are timed on the circuit, not in the pause menu, and the playground shows no clock', async () => {
  const lot = page(); await lot.ready(); lot.run(5); assert.ok(!lot.els.lap.className?.includes('on'));
  const { window, els, errors, ready, key, run } = page({ 'motard-map': 'circuit' }), shows = () => els.lap.children[0].textContent;
  await ready(); run(5); assert.deepEqual([els.lap.className, shows()], ['hud on', '0:00.0']);
  key('KeyW'); run(200); const { time } = window.__game.laps; assert.ok(time > 1 && time < 3.3 && shows() === `0:0${time.toFixed(1)}`, `${time} ${shows()}`);
  key('Escape'); run(100); assert.ok(els.menu.open && window.__game.laps.time - time < 0.1);
  assert.deepEqual(errors, []);
});

test('the built page saves its map to the letter', async () => {
  const saved = []; // build.mjs shortens the code, and must leave this text alone
  const { els, ready, run } = page({}, (w) => { w.Blob = class { constructor(parts) { saved.push(...parts); } }; w.URL = { createObjectURL: () => 'blob:', revokeObjectURL() {} }; const { createElement } = w.document; w.document.createElement = (tag) => Object.assign(createElement(tag), { click() {} }); w.setTimeout = (f, ms) => { const t = setTimeout(f, ms); t.unref?.(); return t; }; });
  await ready(); run(2);
  els.saveMap.on.click[0]();
  assert.equal(saved.at(-1), readFileSync(new URL('../maps/lot.json', import.meta.url), 'utf8').replace(/\r/g, ''));
});

test('an error closes the menu, which would hide what it says', async () => {
  const { window, els, errors, ready, key, run } = page();
  await ready();
  run(5); key('Escape'); run(3);
  assert.ok(els.menu.open);
  Object.defineProperty(window.__game.scene, 'lost', { get() { throw new Error('no picture'); } });
  run(2);
  assert.ok(!els.menu.open && /no picture/.test(els.error.textContent) && errors.length === 1, `${els.error.textContent}`);
});
