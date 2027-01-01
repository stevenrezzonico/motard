// The scene on a page and a WebGL that only pretend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { createBike } from '../src/physics.js';
import { PROFILES } from '../src/quality.js';
import { createScene } from '../src/scene.js';
import { clean, wear } from '../src/settings.js';
import { CONTAINERS, createCones, heightAt, hidden } from '../src/world.js';

const answers = { getParameter: 8, getProgramParameter: true, getActiveUniform: { name: 'uDetail' }, isContextLost: false, getError: 0 };
const pretend = (own) => new Proxy(own, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => (name === 'getExtension' ? pretend({}) : answers[name] ?? {})) });
const shaders = new Set(), sizes = [], sent = {}; // sizes: of the pictures that were made; sent: the newest of what went into each buffer, by its length
function page(width, height) {
  const heard = {}, canvas = { heard, style: {}, clientWidth: width, clientHeight: height, cloneNode: () => (canvas.next = page(width, height)), before() {}, remove() {}, addEventListener: (type, f) => { heard[type] = f; }, getContext: () => gl };
  const gl = pretend({ shaderSource: (_, code) => { shaders.add(code); }, get drawingBufferWidth() { return canvas.width; }, get drawingBufferHeight() { return canvas.height; }, texStorage2D: (...a) => { sizes.push(a.slice(3)); }, bufferSubData: (_, at, data) => { sent[data.length] = [...data]; }, bufferData: (_, data) => { if (data instanceof ArrayBuffer) newest = Buffer.from(data.slice(0)); if (data.length) sent[data.length] = [...data]; } });
  return canvas;
}
let newest; // the last mesh that was sent
const drawing = pretend({});
Object.assign(globalThis, { addEventListener() {}, devicePixelRatio: 1, document: { hidden: false, createElement: () => ({ getContext: () => drawing }) } });

test('the picture has the pixels of the screen, also after the page was zoomed or went to another screen', async () => {
  const scene = createScene(page(1200, 600), createCones(), createBikeModel()), size = () => { scene.shot([0, 2, -5], [0, 1, 0], 60); return [scene.gl.drawingBufferWidth, scene.gl.drawingBufferHeight]; };
  scene.setProfile('high');
  await scene.whole;
  assert.deepEqual(size(), [1200, 600]);
  globalThis.devicePixelRatio = 1.5;
  assert.deepEqual(size(), [1800, 900]);
  globalThis.devicePixelRatio = 3;
  assert.deepEqual(size(), [1800, 900], 'no more than the profile allows');
  scene.lowerResolution();
  assert.deepEqual(size(), [1440, 720], 'a lower resolution stays');
  globalThis.devicePixelRatio = 1;
  assert.deepEqual(size(), [1200, 600]);
});

test('every shader calls its own functions with as many arguments as they take: only a real card would notice', async () => {
  shaders.clear();
  for (const name of Object.keys(PROFILES)) { const scene = createScene(page(1200, 600), createCones(), createBikeModel()); scene.setProfile(name); await scene.whole; }
  let calls = 0;
  const count = (code, at) => { let deep = 1, n = 1, i = at; for (; deep; i++) { const c = code[i]; if ('(['.includes(c)) deep++; else if (')]'.includes(c)) deep--; else if (c === ',' && deep === 1) n++; } return code.slice(at, i - 1).trim() ? n : 0; };
  for (const text of shaders) {
    const code = text.replace(/\/\/.*|\/\*[^]*?\*\//g, ''), takes = {}, made = /\b(?:void|bool|u?int|float|u?vec[234]|mat[234]\w*)\s+(\w+)\s*\(/g;
    for (const m of code.matchAll(made)) (takes[m[1]] ??= new Set()).add(count(code, m.index + m[0].length));
    for (const [what, name] of code.matchAll(/\b(\w+)\s*\(/g).map((m) => [m, m[1]])) if (takes[name]) { calls++; const n = count(code, what.index + what[0].length); assert.ok(takes[name].has(n), `${name}() with ${n} arguments`); }
  }
  assert.ok(shaders.size > 60 && calls > 500, `${shaders.size} shaders, ${calls} calls`);
});

test('where the camera jumps nothing seems to have moved, or the motion blur would smear that picture', async () => {
  const scene = createScene(page(1200, 600), createCones(), createBikeModel()), bike = createBike({ x: 0, z: -60, yaw: 0 }), head = { position: bike.pos, visible: true };
  scene.setProfile('high');
  await scene.whole;
  bike.vel.set(0, 0, 24); bike.speed = 24; bike.grounded = true;
  const moved = () => { bike.pos.z += 0.4; scene.render(bike, head, 1 / 60); const m = sent[64]; return m.slice(0, 16).some((v, i) => v !== m[i + 16]); };
  moved();
  assert.ok(moved());
  assert.equal(scene.adjustCamera({ x: 1, y: 0, zoom: 0 }, 1 / 60), 'custom');
  assert.ok(!moved() && moved(), 'to the custom camera');
  while (scene.cycleCamera() !== 'trackside');
  assert.ok(!moved() && moved(), 'to the one beside the lot');
  let posts = 0;
  for (let i = 0; i < 300; i++) { const { z } = scene.camera.position, still = !moved(); if (Math.abs(scene.camera.position.z - z) > 3) { posts++; assert.ok(still, 'to its next place'); } }
  assert.ok(posts > 1, `${posts} places`);
  scene.snapCamera();
  assert.ok(!moved() && moved(), 'after a reset');
  while (scene.cycleCamera() !== 'helmet');
  assert.ok(!moved() && moved(), 'into the helmet');
  bike.crashed = 'looped out'; bike.ragdoll = { pos: bike.pos.clone(), vel: bike.vel.clone(), quat: bike.quat.clone(), w: bike.vel.clone() };
  assert.ok(!moved() && moved(), 'out of it in a crash');
});

test('a page that has no size yet gets all its pictures too, none of them larger than a card can hold', async () => {
  const made = async (width, height) => {
    sizes.length = 0;
    const scene = createScene(page(width, height), createCones(), createBikeModel());
    scene.setProfile('high');
    await scene.whole;
    return [...sizes];
  };
  const all = (await made(1200, 600)).length;
  for (const [width, height] of [[0, 0], [0, 900], [1200, 0]]) {
    const now = await made(width, height);
    assert.equal(now.length, all, `${width} x ${height}`);
    assert.ok(now.flat().every((size) => size >= 1 && size <= 4096), `${width} x ${height}: ${now.join(' ')}`);
  }
});

test('a lost graphics card is noticed, and a new profile draws again; one the card cannot draw leaves the picture as it was', async () => {
  const first = page(1200, 600), scene = createScene(first, createCones(), createBikeModel()), bike = createBike(), draw = () => scene.render(bike, { position: bike.pos, visible: true }, 1 / 60);
  scene.setProfile('high');
  await scene.whole;
  const { gl } = scene, own = first.next;
  assert.equal(scene.lost, null);
  own.heard.webglcontextlost();
  assert.deepEqual(scene.lost, { hidden: false });
  scene.setProfile('normal');
  assert.ok(scene.lost === null && scene.gl !== gl);
  draw();
  own.heard.webglcontextlost();
  assert.equal(scene.lost, null, 'that the old one went says nothing');
  const now = scene.gl, { cloneNode } = own.next;
  own.next.cloneNode = () => { const poor = cloneNode(); poor.getContext('webgl2').getProgramParameter = () => false; return poor; };
  assert.throws(() => scene.setProfile('high'));
  assert.equal(scene.gl, now);
  draw();
});

test('simpler shaders draw until the real ones are ready; if those are broken the picture counts as lost, but for the simplest profile', async () => {
  const quiet = console.error, bike = createBike(), head = { position: bike.pos, visible: true }; console.error = () => {};
  try {
    for (const [name, broken, lost] of [['high', 0, null], ['high', 1, { hidden: false }], ['fast', 0, null], ['fast', 1, null], ['fast', 2, null]]) { // broken: which of them
      const slow = page(1200, 600), { getContext } = slow, sources = new Map(), late = new Set(); let there = false, used;
      const gl = new Proxy(getContext(), { get: (own, what) => ({
        createProgram: () => ({ code: '' }), createShader: () => ({}), shaderSource: (s, code) => { shaders.add(code); sources.set(s, code); }, attachShader: (p, s) => { p.code += sources.get(s); },
        getProgramParameter: (p, ask) => (ask === 'COMPLETION_STATUS_KHR' ? (late.add(p), there) : p !== [...late][broken - 1]), useProgram: (p) => { used?.push(p); },
      })[what] ?? own[what] });
      slow.cloneNode = () => Object.assign(page(1200, 600), { getContext: () => gl });
      const scene = createScene(slow, createCones(), createBikeModel()), draw = () => { used = []; if (name === 'fast') scene.shot([0, 2, -5], [0, 1, 0], 60); else scene.render(bike, head, 1 / 60); return used; }; // the menu takes shots
      scene.setProfile(name);
      await scene.whole;
      assert.ok(scene.plain);
      const before = draw();
      there = true;
      draw(); const then = draw();
      assert.ok(late.size >= 3 && !before.some((p) => late.has(p)), `${name}: ${late.size}`);
      assert.deepEqual([scene.plain, scene.lost, then.includes([...late][0]), then.includes([...late][2])], [false, lost, !broken, true], `${name} ${broken}: the surfaces, and the paint on the ground, which is not broken`);
    }
  } finally { console.error = quiet; }
});

test('a browser that cannot tell when a shader is ready waits for the real ones, as for all others', async () => {
  for (const name of ['fast', 'high']) {
    const old = page(1200, 600), own = old.getContext(), gl = new Proxy(own, { get: (_, what) => (what === 'getExtension' ? (ask) => (ask === 'KHR_parallel_shader_compile' ? null : own.getExtension(ask)) : what === 'getProgramParameter' ? (_, ask) => { assert.ok(ask, 'asks for what there is not'); return true; } : own[what]) });
    old.cloneNode = () => Object.assign(page(1200, 600), { getContext: () => gl });
    const scene = createScene(old, createCones(), createBikeModel());
    scene.setProfile(name); await scene.whole;
    assert.deepEqual([scene.plain, scene.lost], [false, null], name);
  }
});

test('new colours in the settings reach the bike on the screen', async () => {
  const scene = createScene(page(1200, 600), createCones(), createBikeModel()), dress = () => { newest = null; scene.repaint(); return newest; };
  scene.setProfile('fast');
  await scene.whole;
  try {
    const before = dress();
    assert.deepEqual(dress(), before);
    wear(clean({ colors: { body: 0x12803a } }));
    assert.notDeepEqual(dress(), before);
  } finally { wear(clean()); }
});

test('a window that became too large for the card is noticed', async () => {
  const before = globalThis.addEventListener; let resized;
  globalThis.addEventListener = (type, f) => { if (type === 'resize') resized = f; };
  try {
    const scene = createScene(page(1200, 600), createCones(), createBikeModel()), errors = [];
    scene.setProfile('high');
    await scene.whole;
    resized();
    assert.equal(scene.lost, null);
    scene.gl.getError = () => errors.pop() ?? 0; errors.push('OUT_OF_MEMORY');
    resized();
    assert.deepEqual(scene.lost, { hidden: false });
  } finally { globalThis.addEventListener = before; }
});

test('the camera of the settings goes round the bike outside of the containers and above the ground', async () => {
  const scene = createScene(page(1200, 600), createCones(), createBikeModel()), { x, z, halfV } = CONTAINERS[0];
  scene.setProfile('fast');
  await scene.whole;
  for (const [bx, by, bz] of [[x + halfV + 0.8, 0.65, z], [x - halfV - 0.8, 0.65, z], [0, 0.65, -60]]) {
    const bike = createBike({ x: bx, z: bz }), far = [];
    bike.pos.y = by;
    for (let i = 0; i < 900; i++) {
      scene.showcase(bike, i * 0.4 / 60, 0.3);
      const [ex, ey, ez] = sent[64].slice(32, 35);
      assert.ok(!hidden(ex, ey, ez) && ey > heightAt(ex, ez) + 0.2, `inside something at ${[ex, ey, ez]}`);
      far.push(Math.hypot(ex - bx, ey - by, ez - bz));
    }
    assert.ok(Math.min(...far) > 0.7 && Math.max(...far) > 3, `${Math.min(...far)} to ${Math.max(...far)} m away`);
  }
});
