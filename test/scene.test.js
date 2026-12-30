// The scene on a page and a WebGL that only pretend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { createBike } from '../src/physics.js';
import { createScene } from '../src/scene.js';
import { clean, wear } from '../src/settings.js';
import { createCones } from '../src/world.js';

const answers = { getParameter: 8, getProgramParameter: true, getActiveUniform: { name: 'uDetail' }, isContextLost: false, getError: 0 };
const pretend = (own) => new Proxy(own, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => (name === 'getExtension' ? pretend({}) : answers[name] ?? {})) });
const sizes = [], sent = {}; // sizes: of the pictures that were made; sent: the newest of what went into each buffer, by its length
function page(width, height) {
  const heard = {}, canvas = { heard, style: {}, clientWidth: width, clientHeight: height, cloneNode: () => (canvas.next = page(width, height)), before() {}, remove() {}, addEventListener: (type, f) => { heard[type] = f; }, getContext: () => gl };
  const gl = pretend({ get drawingBufferWidth() { return canvas.width; }, get drawingBufferHeight() { return canvas.height; }, texStorage2D: (...a) => { sizes.push(a.slice(3)); }, bufferSubData: (_, at, data) => { sent[data.length] = [...data]; }, bufferData: (_, data) => { if (data instanceof ArrayBuffer) newest = Buffer.from(data.slice(0)); if (data.length) sent[data.length] = [...data]; } });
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
