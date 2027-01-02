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
  const el = () => { const on = {}, e = { style: {}, classList: { toggle() {}, add() {}, remove() {} }, options: [], hidden: false, on, clientWidth: 1200, clientHeight: 700, offsetWidth: 390, setAttribute(k, v) { assert.ok(!/NaN|undefined/.test(v), `${k}="${v}"`); e[k] = v; }, addEventListener: (t, f) => { (on[t] ??= []).push(f); }, append() {}, replaceChildren(...kids) { e.children = kids; }, before() {}, remove() {}, focus() {}, querySelectorAll: () => [{ offsetParent: {}, focus() {}, addEventListener() {} }], showModal() { e.open = true; }, close() { e.open = false; }, getContext: (kind) => (kind === 'webgl2' ? pretend({ drawingBufferWidth: 1200, drawingBufferHeight: 700 }) : pretend({})), cloneNode: el, open: false }; e.children = [0, 1, 2].map(() => ({ style: {} })); let kid; Object.defineProperty(e, 'firstElementChild', { get: () => (kid ??= el()) }); return e; };
  const window = { console: { ...console, error: (e) => errors.push(e) }, setTimeout, clearTimeout, devicePixelRatio: 1, innerWidth: 1200, innerHeight: 700, screen: { width: 1200, height: 700 }, performance, navigator: { getGamepads: () => [] },
    document: { hidden: false, getElementById: (id) => (ids.has(id) ? els[id] ??= el() : null), createElement: el, addEventListener() {} }, addEventListener: (t, f) => { (heard[t] ??= []).push(f); }, requestAnimationFrame: (f) => frames.push(f), localStorage: { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; }, removeItem(key) { delete stored[key]; } }, location: { reload() { window.reloads++; } }, reloads: 0 };
  window.window = window; window.touched = (e) => heard.pointerdown.forEach((f) => f(e)); change(window);
  runInContext(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')), createContext(window));
  let time = performance.now();
  return { window, els, errors, ready: async () => { for (let i = 0; i < 300 && !window.__game && !errors.length; i++) await new Promise((r) => setTimeout(r, 20)); assert.deepEqual(errors, []); }, key: (code, type = 'keydown') => heard[type].forEach((f) => f({ code, preventDefault() {} })), run: (n) => { while (n--) for (const f of frames.splice(0)) f(time += 1000 / 60); } };
}

test('the page starts, rides, crashes, goes back to the start and opens its menu', async () => {
  const { window, els, errors, ready, key, run } = page();
  assert.ok(!els.loading?.hidden);
  await ready();
  assert.ok(els.loading.hidden);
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

test('after a fall the bike stands up by itself, not in the menu; a press that comes just too late stays there, a second one goes to the start', async () => {
  const { window, els, errors, ready, key, run } = page(); await ready();
  const { __game: game } = window, { bike } = game, press = () => { key('KeyR'); key('KeyR', 'keyup'); run(2); }, fromStart = () => Math.hypot(bike.pos.x, bike.pos.z + 66);
  const fall = () => { game.drive = () => ({ throttle: 0.5 }); run(200); game.drive = () => ({ frontBrake: 1, weight: 1 }); for (let i = 0; i < 300 && !bike.crashed; i++) run(1); game.drive = null; assert.ok(bike.crashed); };
  fall(); key('Escape'); key('Escape', 'keyup'); run(500); assert.ok(bike.crashed, 'the menu stops the time'); els.menu.close();
  run(30); assert.ok(bike.crashed, 'one sees it lie there'); run(420); assert.equal(bike.crashed, null);
  const { x, z } = bike.pos; assert.ok(fromStart() > 5 && bike.vel.length() < 0.5, `${fromStart()} m from the start`);
  press(); assert.ok(Math.hypot(bike.pos.x - x, bike.pos.z - z) < 0.5, 'the same place'); press(); assert.ok(fromStart() < 0.5);
  assert.deepEqual(errors, []);
});

test('the menu starts a lesson where it belongs; what it asks for gives points, a record and the next lesson; a second reset goes back to its start', async () => {
  const stored = {}, { window, els, errors, ready, key, run } = page(stored); await ready(); run(2);
  const { __game: game } = window, { bike } = game, press = () => { key('KeyR'); key('KeyR', 'keyup'); run(2); };
  key('Escape'); key('Escape', 'keyup'); run(3); els.toTricks.on.click[0](); assert.ok(!els.tricks.hidden && els.lessonList.children.length === 10);
  els.lessonList.children[2].on.click[0](); assert.ok(!els.menu.open); run(3);
  assert.deepEqual([els.lesson.hidden, els.lesson.children[0].textContent, /\(W\)/.test(els.lesson.children[1].textContent)], [false, 'Burnout', true]);
  game.drive = () => ({ throttle: 1, frontBrake: 1 }); run(300); game.drive = null; run(30);
  assert.match(els.lesson.children[0].textContent, /^Burnout: done/); assert.match(els.combo.textContent, /^\d+$/); run(260); assert.match(els.combo.textContent + els.combo.className, /^\d+ points/);
  assert.ok(JSON.parse(stored['motard-feats'])['on Playground'].burnout > 3 && /Burnout/.test(stored['motard-lessons']));
  run(200); assert.equal(els.lesson.children[0].textContent, 'Wheelie'); press(); press(); assert.ok(Math.hypot(bike.pos.x + 98, bike.pos.z + 122) < 0.5, `${bike.pos.x} ${bike.pos.z}`);
  key('Escape'); key('Escape', 'keyup'); run(3); els.toTricks.on.click[0](); els.lessonList.children[0].on.click[0](); els.menu.close(); run(2); assert.ok(els.lesson.hidden, 'chosen again, it ends');
  assert.deepEqual(errors, []);
});

test('the replay starts in the menu, stops, slows down and winds by key, leaves the ride alone and goes back to the menu', async () => {
  const { window, els, errors, ready, key, run } = page(); await ready(); run(2);
  const { __game: { replay, bike } } = window, tap = (code) => { key(code); run(4); key(code, 'keyup'); run(6); };
  key('Escape'); key('Escape', 'keyup'); run(3); assert.ok(els.toFilm.disabled, 'nothing has happened yet'); els.menu.close(); window.__game.drive = () => ({ throttle: 1, weight: 1 }); run(200); window.__game.drive = null;
  key('Escape'); key('Escape', 'keyup'); run(3); const now = JSON.stringify(bike.pos); assert.ok(!els.toFilm.disabled); els.toFilm.on.click[0]();
  assert.ok(!els.menu.open && !els.film.hidden && replay.on); run(30); assert.ok(replay.at > 0.4 && replay.at < 0.6 && !replay.still, `${replay.at}`);
  tap('Space'); const at = replay.at; run(20); assert.ok(replay.still && replay.at === at); tap('Space'); run(20); assert.ok(replay.at > at); els.filmSpeed.on.click[0](); assert.equal(replay.speed, 0.5);
  key('KeyD'); run(30); key('KeyD', 'keyup'); assert.ok(replay.at > at + 1, 'wound on'); run(300); assert.ok(replay.still && replay.at === replay.end);
  tap('Space'); assert.ok(replay.at < 0.1, 'from the start again'); assert.equal(JSON.stringify(bike.pos), now);
  tap('Escape'); assert.ok(els.film.hidden && els.menu.open && !replay.on); els.menu.close(); run(60); assert.ok(JSON.stringify(bike.pos) !== now); assert.deepEqual(errors, []);
});

test('a finger brings the touch controls, rides and opens the menu, in which nothing is held any longer; a key puts them away', async () => {
  const { window, els, errors, ready, key, run } = page(); await ready(); run(2);
  const { bike } = window.__game, { touch } = els, on = (name) => ({ dataset: { on: name }, classList: { toggle() {} } });
  const finger = (type, pointerId, name, clientX = 950, clientY = 320) => { const el = on(name); touch.on[type][0]({ pointerId, clientX, clientY, preventDefault() {}, target: { closest: () => (name ? el : null) } }); };
  assert.ok(touch.hidden); window.touched({ pointerType: 'mouse' }); assert.ok(touch.hidden); window.touched({ pointerType: 'touch' }); assert.ok(!touch.hidden);
  finger('pointerdown', 1, '', 200, 500); finger('pointermove', 1, '', 212, 440); run(60);
  assert.ok(bike.throttle > 0.9 && bike.speed > 3 && bike.steerAngle !== 0, `${bike.throttle} ${bike.speed} ${bike.steerAngle}`);
  finger('pointerdown', 3, 'pause'); finger('pointerup', 3, 'pause'); run(2); assert.ok(els.menu.open, 'a tap between two pictures');
  els.menu.close(); run(30); assert.ok(bike.throttle < 0.01, 'the thumb that went up meanwhile');
  finger('pointerdown', 4, '', 200, 500); finger('pointermove', 4, '', 200, 440); finger('pointerdown', 5, '', 1000, 500); finger('pointermove', 5, '', 1060, 500); run(30); assert.ok(bike.throttle > 0.9 && bike.sway > 0.9, `${bike.throttle} ${bike.sway}`); finger('pointercancel', 4, ''); run(30); assert.ok(bike.throttle < 0.01);
  key('KeyW'); run(2); assert.ok(touch.hidden);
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

test('the second start takes the meshes and the textures from the browser; what other settings, maps or pages need is made anew', async () => {
  const stored = {}, all = new Map(); let called = 0, asked = 0, broken = false;
  const indexedDB = { open() {
    asked++;
    const it = { result: { close() {}, transaction() {
      const work = { objectStore: () => ({ put: (part) => { all.set(part.name, structuredClone(part)); }, getAll: () => ({ result: [...all.values()] }) }) };
      setTimeout(() => (broken ? work.onabort() : work.oncomplete()));
      return work;
    } } };
    setTimeout(() => it.onsuccess());
    return it;
  } };
  const visit = async (code = 'one page') => {
    called = 0;
    const it = page(stored, (w) => { Object.assign(w, { indexedDB, URL: { createObjectURL() {} }, Blob: class {}, Worker: class { constructor() { called++; throw new Error('none'); } }, setTimeout: (f, ms) => setTimeout(f, ms === 3000 ? 10 : ms) }); w.navigator.hardwareConcurrency = 4; w.document.currentScript = { textContent: code }; });
    await it.ready(); it.run(2);
    const { movers } = it.window.__game.scene, old = { movers: !!movers.old, helpers: called };
    for (let quiet = 0, n; quiet < 12; quiet++) { n = asked; await new Promise((r) => setTimeout(r, 10)); if (n !== asked) quiet = 0; } // until it has kept what is new
    assert.deepEqual(it.errors, []);
    for (const part of all.values()) part.made.old = true;
    return old;
  };
  assert.deepEqual(await visit(), { movers: false, helpers: 1 });
  assert.deepEqual([...all.keys()].sort(), ['detail', 'movers', 'world']);
  assert.deepEqual(await visit(), { movers: true, helpers: 0 });
  stored.motard = JSON.stringify({ graphics: 'normal', colors: { body: 0x12803a } });
  assert.deepEqual(await visit(), { movers: false, helpers: 1 }, 'another colour');
  assert.deepEqual(await visit(), { movers: true, helpers: 0 });
  assert.deepEqual(await visit('a newer page'), { movers: false, helpers: 1 });
  stored['motard-map'] = 'circuit';
  assert.deepEqual(await visit('a newer page'), { movers: false, helpers: 1 });
  broken = true;
  assert.deepEqual(await visit('a newer page'), { movers: false, helpers: 1 }, 'a browser that lost them');
  assert.ok(!stored['motard-parts'], 'the next start does not wait for them');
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
