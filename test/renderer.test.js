// The renderer on a WebGL that only writes down what it is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BONE } from '../src/bones.js';
import { SUN } from '../src/look.js';
import { Matrix4, Vector3 } from '../src/math.js';
import { PROFILES } from '../src/quality.js';
import { createRenderer } from '../src/renderer.js';
import { SHADOW_GLSL, createShadows } from '../src/shadows.js';
import { LOT, heightAt } from '../src/world.js';

const mesh = (casters, solids, cutCasters, all, step) => ({ vertices: Float32Array.from({ length: all * 7 }, (_, i) => (i % 7 ? 0 : i / 7 * step)).buffer, indices: Uint32Array.from({ length: all }, (_, i) => i), casters, solids, cutCasters }); // points in a row
function start(quality, more, several = true) {
  const calls = [], answers = { getParameter: 8, getProgramParameter: true, checkFramebufferStatus: 'FRAMEBUFFER_COMPLETE', getActiveUniform: { name: 'uDetail' }, isContextLost: false, getInternalformatParameter: [8, 4], ...more };
  const own = { drawingBufferWidth: 640, drawingBufferHeight: 360 }, gl = new Proxy(own, {
    get: (_, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args.map((a) => (ArrayBuffer.isView(a) ? a.slice() : a))]); const answer = answers[name] ?? {}; return typeof answer === 'function' ? answer(...args) : answer; }),
  });
  own.getExtension = (name) => (name === 'WEBGL_multi_draw' && !several ? null : gl);
  const canvas = { getContext: () => gl, addEventListener() {}, clientWidth: 640, clientHeight: 360 };
  const renderer = createRenderer(canvas, { world: mesh(30, 60, 6, 72, 0), movers: mesh(90, 120, 0, 120, 0.1), detail: { size: 4, layers: 5, data: new Uint8Array(320) }, art: { width: 8, height: 8 } }, quality);
  renderer.resize(1);
  renderer.ready();
  const camera = { viewProj: new Matrix4(), position: new Vector3(1, 2, 3), near: 0.1, far: 900 };
  /** Draws a picture; returns its calls and the blocks it sent. */
  return (focus = new Vector3(), effects = [], jump = false, inHead = false) => {
    calls.length = 0;
    renderer.draw(camera, focus, effects, 1 / 60, jump, inHead);
    return { list: [...calls], camera, sent: (length) => calls.filter(([name, , , data]) => name === 'bufferSubData' && data.length === length).map((c) => c[3]) };
  };
}

test('one picture draws every pass once, in order, and asks the driver nothing', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const draw = start(quality), order = [], sum = (a) => a.reduce((x, y) => x + y, 0);
    const drawn = ({ list }) => list.flatMap(([n, , counts, , , , , several]) => (n === 'drawElements' ? [counts] : n === 'multiDrawElementsWEBGL' ? [sum(counts.slice(0, several))] : [])), start0 = drawn(draw());
    const { list } = draw(new Vector3(), [{ draw: () => order.push('first') }, { draw: () => order.push('second') }]);
    const shadow = [30, 90, 6], whole = [120, 60, 12], early = quality.hdr ? whole : [], mirror = quality.mirror ? whole.slice(1) : []; // no water between bike and eye
    const later = [...Array(quality.cascades - 2).fill(shadow).flat(), ...mirror, ...early, ...whole];
    assert.deepEqual(drawn({ list }), later, name);
    assert.equal(start0.length - later.length, 4, `${name}: the last two shadow maps take what never moves, and only once`);
    assert.deepEqual(order, ['first', 'second']);
    assert.deepEqual(list.filter(([n]) => /^(get|is|check|read)/.test(n)), [], name);
    assert.ok(list.length < 420, `${name}: ${list.length} calls`);
    const plain = start(quality, {}, false);
    plain();
    assert.equal(sum(drawn(plain())), sum(later), `${name}: a browser that cannot draw several pieces at once draws them one by one`);
  }
});

test('the helmet camera sees no helmet, but its shadow and its mirror image stay', () => {
  for (const [name, quality] of Object.entries(PROFILES)) for (const inHead of [false, true]) {
    const { list } = start(quality)(new Vector3(), [], false, inHead), drawn = list.map(([n], i) => (/^(multiD|d)rawElements/.test(n) ? i : -1)).filter((i) => i >= 0);
    const gone = list.findIndex(([n, , at, data]) => n === 'bufferSubData' && at === BONE.head * 48 && data.length === 12 && data.every((v) => v === 0));
    const seen = quality.hdr ? 4 : 2, before = drawn.filter((i) => i < gone).length; // draws of the picture itself: solid and cut, with the depths before them
    if (inHead) assert.ok(gone > 0 && before > 0 && drawn.length - before <= seen * 2, `${name}: ${before} of ${drawn.length} draws with the head`);
    else assert.equal(gone, -1, name);
  }
});

test('the picture before is remembered, but not across a jump', () => {
  const draw = start(PROFILES.high), frame = (r) => r.sent(64)[0];
  draw();
  const { camera } = draw();
  camera.viewProj.elements[12] = 5;
  assert.deepEqual([...frame(draw())].filter((_, i) => i === 12 || i === 28), [5, 0]);
  assert.equal(frame(draw())[28], 5);
  camera.viewProj.elements[12] = 9;
  assert.equal(frame(draw(new Vector3(), [], true))[28], 9);
});

test('the shadow boxes hold what the camera looks at and move in whole texels', () => {
  for (const quality of [PROFILES.fast, PROFILES.high]) {
    const draw = start(quality), focus = new Vector3(12.3, 0.4, -47.1), boxes = (at) => draw(at).sent(24)[0], start0 = boxes(focus);
    const place = (d, i, p) => { const dot = (o) => d[o] * p.x + d[o + 1] * p.y + d[o + 2] * p.z, b = 8 + i * 4; return [dot(0) * d[b + 3] + d[b], dot(4) * d[b + 3] + d[b + 1], d[b + 2] - p.dot(SUN)]; };
    const post = new Vector3(10, 1, -40);
    for (let i = 0; i < quality.cascades - 2; i++) {
      for (const v of place(start0, i, focus).slice(0, 2)) assert.ok(v > 0.05 && v < 0.95, `cascade ${i}: ${v}`);
      const before = place(start0, i, post);
      for (let k = 1; k < 30; k++) {
        const now = place(boxes(focus.clone().add(new Vector3(k * 0.013, 0, k * 0.021))), i, post);
        for (const a of [0, 1]) { const texels = (now[a] - before[a]) * quality.shadow; assert.ok(Math.abs(texels - Math.round(texels)) < 0.05, `${texels}`); }
      }
    }
  }
});

test('the two still shadow maps hold the whole lot and what stands round it, and overlap where they meet', () => {
  for (const quality of Object.values(PROFILES)) {
    const d = start(quality)().sent(24)[0], [right, left] = SHADOW_GLSL(quality).match(/uSunRight.xyz\) > 0\. \? (\d) : (\d)/).slice(1).map(Number);
    for (let x = -LOT - 30; x <= LOT + 30; x += 10) for (let z = -LOT - 30; z <= LOT + 30; z += 10) for (const y of [0, 20, ...(heightAt(x, z) > 20 ? [heightAt(x, z)] : [])]) { // the high wall up to its top
      const dot = (o) => d[o] * x + d[o + 1] * y + d[o + 2] * z;
      const edges = [1, 2].map((k) => { const b = 8 + (quality.cascades - k) * 4; return Math.max(Math.abs(dot(0) * d[b + 3] + d[b] - 0.5), Math.abs(dot(4) * d[b + 3] + d[b + 1] - 0.5)); });
      const depth = d[8 + (quality.cascades - 1) * 4 + 2] - (x * SUN.x + y * SUN.y + z * SUN.z) / 640;
      assert.ok(Math.min(...edges) < 0.48 && depth > 0 && depth < 1, `${x} ${y} ${z}: ${edges} ${depth}`);
      assert.ok(edges[quality.cascades - 1 - (dot(0) > 0 ? right : left)] < 0.5, 'and the shader looks into the one that holds the place');
    }
  }
});

test('colour and depth of the picture get the same number of samples, no more than the card has for both: others make no picture', () => {
  for (const [colour, depth, want] of [[[8, 4], [8, 4], 8], [[4], [8, 4], 4], [[8, 4], [4], 4], [[], [4], 0]]) {
    const samples = [];
    start(PROFILES.ultra, { getInternalformatParameter: (_, format) => (format === 'DEPTH_COMPONENT24' ? depth : colour), renderbufferStorageMultisample: (_, n) => { samples.push(n); } });
    assert.deepEqual(samples, [want, want]);
  }
});

test('whatever a picture switches on or over, it switches back', () => {
  for (const [name, quality] of Object.entries(PROFILES)) {
    const draw = start(quality); draw();
    const { list } = draw(), first = {}, last = {};
    for (const [n, what] of list) {
      const [key, value] = n === 'enable' || n === 'disable' ? [what, n] : n === 'frontFace' || n === 'depthMask' ? [n, what] : [];
      if (key) { first[key] ??= value; last[key] = value; }
    }
    for (const key in first) assert.notEqual(first[key], last[key], `${name}: ${key} is left at ${last[key]}`);
  }
});

test('each moving shadow map gets what stands in its box, the still ones the whole world', () => {
  const sent = [], gl = new Proxy({}, { get: (_, name) => (/^[A-Z]/.test(name) ? name : (...args) => { if (name === 'bufferSubData') sent.push([...args[2]]); return {}; }) });
  const quality = PROFILES.high, shadows = createShadows(gl, quality), boxes = [], p = new Vector3(7, 1.5, -30);
  shadows.draw(new Vector3(3, 0.5, -40), { x: 0.3, z: 0.9 }, [{ use() {}, at: {} }], (_, box) => boxes.push(box && [...box]));
  const [d] = sent, dot = (o) => d[o] * p.x + d[o + 1] * p.y + d[o + 2] * p.z;
  assert.deepEqual(boxes.map(Boolean), Array.from({ length: quality.cascades }, (_, i) => i < quality.cascades - 2));
  boxes.slice(0, -2).forEach((m, i) => { for (const row of [0, 1]) { const o = 8 + i * 4, place = dot(row * 4) * d[o + 3] + d[o + row]; assert.ok(Math.abs(m[row] * p.x + m[row + 4] * p.y + m[row + 8] * p.z + m[row + 12] - (place * 2 - 1)) < 1e-5, `cascade ${i}`); } });
});
