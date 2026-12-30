// The built page on a browser that only pretends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), ids = new Set([...html.slice(0, html.indexOf('<script>')).matchAll(/id="(\w+)"/g)].map((m) => m[1]));
ids.add('error');
const answers = { getParameter: 8, getProgramParameter: true, getActiveUniform: { name: 'uDetail' }, isContextLost: false, getError: 0, checkFramebufferStatus: 'FRAMEBUFFER_COMPLETE', getInternalformatParameter: [4] };
const pretend = (own) => new Proxy(own, { get: (o, n) => (n in o ? o[n] : /^[A-Z]/.test(n) ? n : () => (n === 'getExtension' ? pretend({}) : answers[n] ?? {})) });
function page() {
  const heard = {}, frames = [], els = {}, errors = [];
  const el = () => { const on = {}, e = { style: {}, classList: { toggle() {}, add() {}, remove() {} }, options: [], hidden: false, on, clientWidth: 1200, clientHeight: 700, offsetWidth: 390, setAttribute(k, v) { assert.ok(!/NaN|undefined/.test(v), `${k}="${v}"`); e[k] = v; }, addEventListener: (t, f) => { (on[t] ??= []).push(f); }, append() {}, before() {}, remove() {}, focus() {}, querySelectorAll: () => [{ offsetParent: {}, focus() {}, addEventListener() {} }], showModal() { e.open = true; }, close() { e.open = false; }, getContext: (kind) => (kind === 'webgl2' ? pretend({ drawingBufferWidth: 1200, drawingBufferHeight: 700 }) : pretend({})), cloneNode: el, open: false }; e.children = [0, 1].map(() => ({ style: {} })); let kid; Object.defineProperty(e, 'firstElementChild', { get: () => (kid ??= el()) }); return e; };
  const window = { console: { ...console, error: (e) => errors.push(e) }, setTimeout, clearTimeout, devicePixelRatio: 1, innerWidth: 1200, innerHeight: 700, screen: { width: 1200, height: 700 }, performance, navigator: { getGamepads: () => [] },
    document: { hidden: false, getElementById: (id) => (ids.has(id) ? els[id] ??= el() : null), createElement: el, addEventListener() {} }, addEventListener: (t, f) => { (heard[t] ??= []).push(f); }, requestAnimationFrame: (f) => frames.push(f), localStorage: { getItem: () => null, setItem() {} } };
  window.window = window;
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

test('an error closes the menu, which would hide what it says', async () => {
  const { window, els, errors, ready, key, run } = page();
  await ready();
  run(5); key('Escape'); run(3);
  assert.ok(els.menu.open);
  Object.defineProperty(window.__game.scene, 'lost', { get() { throw new Error('no picture'); } });
  run(2);
  assert.ok(!els.menu.open && /no picture/.test(els.error.textContent) && errors.length === 1, `${els.error.textContent}`);
});
