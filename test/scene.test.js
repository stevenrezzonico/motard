// The scene on a page and a WebGL that only pretend.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBikeModel } from '../src/bike.js';
import { createScene } from '../src/scene.js';
import { createCones } from '../src/world.js';

const answers = { getParameter: 8, getProgramParameter: true, getActiveUniform: { name: 'uDetail' }, isContextLost: false, getError: 0 };
const pretend = (own) => new Proxy(own, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => (name === 'getExtension' ? pretend({}) : answers[name] ?? {})) });
function page(width, height) {
  const canvas = { style: {}, clientWidth: width, clientHeight: height, cloneNode: () => page(width, height), before() {}, remove() {}, addEventListener() {}, getContext: () => gl };
  const gl = pretend({ get drawingBufferWidth() { return canvas.width; }, get drawingBufferHeight() { return canvas.height; } });
  return canvas;
}

test('the picture has the pixels of the screen, also after the page was zoomed or went to another screen', async () => {
  const drawing = pretend({});
  Object.assign(globalThis, { addEventListener() {}, devicePixelRatio: 1, document: { hidden: false, createElement: () => ({ getContext: () => drawing }) } });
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
