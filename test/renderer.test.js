// The renderer on a WebGL that only writes down what it is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderer } from '../src/renderer.js';
import { SUN } from '../src/look.js';
import { Matrix4, Vector3 } from '../src/math.js';

const calls = [], answers = { getParameter: 8, getProgramParameter: true, checkFramebufferStatus: 'FRAMEBUFFER_COMPLETE', getActiveUniform: { name: 'uDetail' }, isContextLost: false };
const gl = new Proxy({ drawingBufferWidth: 640, drawingBufferHeight: 360 }, {
  get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args.map((a) => (a instanceof Float32Array ? a.slice() : a))]); return answers[name] ?? {}; }),
});
answers.getExtension = gl;
const canvas = { getContext: () => gl, addEventListener() {}, clientWidth: 640, clientHeight: 360 };
const mesh = (casters, count) => ({ vertices: new ArrayBuffer(28), indices: new Uint32Array(count), casters });
const renderer = createRenderer(canvas, { world: mesh(30, 60), movers: mesh(90, 120), detail: { size: 4, layers: 5, data: new Uint8Array(320) }, art: { width: 8, height: 8 } });
const camera = { viewProj: new Matrix4(), position: new Vector3(1, 2, 3) };
renderer.resize(1);

/** Draws a frame; returns its calls and the Frame block it sent. */
function draw(focus, sparks = null) {
  calls.length = 0;
  renderer.draw(camera, focus, sparks);
  return { list: [...calls], frame: calls.find(([name, , , data]) => name === 'bufferSubData' && data.length === 48)[3] };
}
const inShadowMap = (frame, p) => p.clone().applyMatrix4({ elements: frame.subarray(16, 32) });

test('one frame draws the casters, then everything, and asks the driver nothing', () => {
  const order = [], { list } = draw(new Vector3(), { draw: () => order.push('sparks') });
  assert.deepEqual(list.filter(([name]) => name === 'drawElements').map((c) => c[2]), [30, 90, 120, 60]);
  assert.deepEqual(order, ['sparks']);
  assert.deepEqual(list.filter(([name]) => /^(get|is|check|read)/.test(name)), []);
  assert.ok(list.length < 40, `${list.length} calls`);
});

test('the shadow box is centred on the focus and moves in whole texels', () => {
  const focus = new Vector3(12.3, 0.4, -47.1), start = draw(focus).frame, middle = inShadowMap(start, focus);
  assert.ok(Math.abs(middle.x - 0.5) < 0.6 / 2048 && Math.abs(middle.y - 0.5) < 0.6 / 2048);
  const nearer = inShadowMap(start, focus.clone().addScaledVector(SUN, 10));
  assert.ok(Math.abs(nearer.x - middle.x) < 1e-5 && Math.abs(middle.z - nearer.z - 10 / 159) < 1e-5, 'depth grows away from the sun');
  const post = new Vector3(10, 1, -40), before = inShadowMap(start, post);
  for (let i = 1; i < 50; i++) {
    const now = inShadowMap(draw(focus.clone().add(new Vector3(i * 0.013, 0, i * 0.021))).frame, post);
    for (const k of ['x', 'y']) { const texels = (now[k] - before[k]) * 2048; assert.ok(Math.abs(texels - Math.round(texels)) < 0.02, `${texels}`); }
  }
});
