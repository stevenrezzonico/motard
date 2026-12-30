import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_CONE, bones } from '../src/bones.js';
import { HOLLOWS, wetness } from '../src/detail/puddles.js';
import { DETAIL } from '../src/look.js';
import { Matrix4 } from '../src/math.js';
import { rng } from '../src/noise.js';
import { rings } from '../src/rings.js';
import { createDetail } from '../src/textures.js';
import { WATER_GLSL, createMirror } from '../src/water.js';
import { CONTAINERS, LOT, SPAWN, STRIPS, heightAt } from '../src/world.js';

const { abs } = Math;

test('puddles cover a few per cent of the lot, and neither the start box nor the wheelie strip', () => {
  const { size, data } = createDetail(), from = DETAIL.puddles * size * size * 4;
  let wet = 0, damp = 0;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) / size * 2 * LOT - LOT, z = (j + 0.5) / size * 2 * LOT - LOT, level = data[from + (j * size + i) * 4] / 255 * 2.318 - 1.164; // as soak() reads it
    if (abs(level) < 0.9) assert.ok(abs(wetness(x, z) - level) < 0.03, `the tyres feel ${wetness(x, z)} where ${level} is drawn, at ${x}, ${z}`);
    if (level < -0.6) continue;
    damp++; wet += level > 0;
    assert.ok(Math.hypot(x - SPAWN.x, z - SPAWN.z) > 3, 'in the start box');
    const [STRIP] = STRIPS;
    assert.ok(Math.abs(z - STRIP.z) > STRIP.width / 2 || x < STRIP.x || x > STRIP.x + STRIP.length, `on the strip: ${x} ${z}`);
    assert.ok(HOLLOWS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + 1), 'where the mirror does not look for it');
  }
  assert.ok(wet / size ** 2 > 0.015 && damp / size ** 2 < 0.06, `${wet / size ** 2} ${damp / size ** 2}`);
});

test('the mirrored picture is drawn only where water is in view', () => {
  let part;
  const gl = new Proxy({ scissor: (...a) => { part = a; } }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) }), mirror = createMirror(gl, { mirror: 0.5 });
  mirror.resize(800, 400);
  const drawn = (x, z, yaw) => { // from 1.8 m above the ground, through 60 degrees
    const c = Math.cos(yaw), s = Math.sin(yaw), f = 1 / Math.tan(Math.PI / 6), frame = new Float32Array(64);
    frame.set([-c * f / 1.9, 0, 0, s, 0, f, 0, 0, s * f / 1.9, 0, 0, c, (c * x - s * z) * f / 1.9, -1.8 * f, 0, -s * x - c * z]);
    let n = 0;
    mirror.draw(frame, null, () => n++, () => {});
    for (const [a, b, r] of HOLLOWS) for (let k = 0; k < 24; k++) for (const share of [0, 0.5, 1]) {
      const px = a + share * r * Math.cos(k), pz = b + share * r * Math.sin(k), at = (row) => frame[row] * px + frame[row + 8] * pz + frame[row + 12], w = at(3), u = at(0) / w, v = at(1) / w;
      if (w < 0.1 || w > 45 || Math.max(Math.abs(u), Math.abs(v)) > 1) continue;
      const [left, low, wide, high] = part, sx = (u / 2 + 0.5) * 400, sy = (v / 2 + 0.5) * 200;
      assert.ok(n === 1 && sx >= left && sx <= left + wide && sy >= low && sy <= low + high, `water at ${sx}, ${sy}, drawn ${part}`);
    }
    return n;
  };
  const [x, z] = HOLLOWS[0];
  assert.equal(drawn(x, z - 20, 0), 1);
  assert.equal(drawn(x, z, 1), 1, 'from the middle of it');
  assert.equal(drawn(0, 170, 0), 0, 'over the edge of the lot');
  assert.equal(drawn(0, 170, Math.PI), 1, 'and back');
  for (let k = 0; k < 60; k++) drawn(Math.sin(k * 7) * 150, Math.cos(k * 5) * 150, k);
});

test('bike and rider are left out of the puddles only where no water can show them', () => {
  const gl = new Proxy({}, { get: (_, name) => (/^[A-Z]/.test(name) ? name : () => ({})) }), mirror = createMirror(gl, { mirror: 0.5 }), before = bones.slice(), rand = rng(9);
  mirror.resize(800, 400);
  let without = 0;
  for (let k = 0; k < 400; k++) {
    const x = (rand() - 0.5) * 300, z = (rand() - 0.5) * 300, turn = rand() * 7, away = 2 + rand() * 30, up = 0.5 + rand() * 10, ex = x + away * Math.sin(turn), ez = z + away * Math.cos(turn);
    for (let i = 1; i < FIRST_CONE; i++) { bones[i * 12 + 3] = x + (rand() - 0.5) * 1.4; bones[i * 12 + 11] = z + (rand() - 0.5) * 1.4; }
    const frame = new Float32Array(64), m = new Matrix4(); // looks everywhere at once: only the bike counts here
    frame.set(m.elements); frame[15] = 20; frame[32] = ex; frame[33] = up; frame[34] = ez;
    let bike;
    mirror.draw(frame, null, (_, b) => { bike = b; }, () => {});
    if (bike !== false) continue;
    without++;
    for (const [px, h, pz] of [[0, 0, 0], [1, 0.3, 0], [-1, 0.3, 0], [0, 1, 1], [0, 1.7, -1], [0.7, 1.7, 0.7]]) { // where the way from the eye to a mirrored point meets the ground
      const t = up / (up + h), a = ex + (x + px - ex) * t, b = ez + (z + pz - ez) * t;
      assert.ok(HOLLOWS.every(([c, d, r]) => Math.hypot(a - c, b - d) > r + 1), `bike at ${x} ${z}, eye at ${ex} ${ez}`);
    }
  }
  bones.set(before);
  assert.ok(without > 50, `${without} of 400`);
});

test('every container stands in the list that far puddles mirror, and no puddle near them lies across the line where it ends', () => {
  const glsl = WATER_GLSL({ mirror: 0 }), line = +/min\(from\.x, from\.z\) < (-?[\d.]+)\)/.exec(glsl)[1];
  for (const name of ['PLACE', 'SIZE', 'PAINT']) assert.ok(glsl.includes(`${name}[${CONTAINERS.length}]`), name);
  assert.equal(glsl.match(/vec4\(/g).length, CONTAINERS.length);
  for (const [x, z, r] of HOLLOWS) {
    const near = CONTAINERS.some((c) => Math.hypot(c.x - x, c.z - z) < r + 25);
    assert.ok(!near || Math.min(x, z) - r > line || x + r < line || z + r < line, `the puddle at ${x}, ${z} would show a straight cut`);
  }
});

test('no puddle hangs over the bowl or the void', () => {
  for (const [x, z, r] of HOLLOWS) for (let k = 0; k < 48; k++) for (const share of [0, 0.5, 0.95]) assert.ok(heightAt(x + share * r * Math.sin(k * Math.PI / 24), z + share * r * Math.cos(k * Math.PI / 24)) >= 0, `the one at ${x}, ${z}`);
});

test('the mirror looks up from under the ground, at things turned the other way round, and leaves all as it was; from down in a pit it draws nothing', () => {
  const calls = [], gl = new Proxy({}, { get: (_, name) => (/^[A-Z]/.test(name) ? name : (...args) => { calls.push([name, ...args.map((a) => (ArrayBuffer.isView(a) ? a.slice() : a))]); return {}; }) }), mirror = createMirror(gl, { mirror: 0.5 });
  mirror.resize(800, 400);
  const [x, z] = HOLLOWS[0], f = 1.7, frame = new Float32Array(64);
  frame.set([-f / 2, 0, 0, 0, 0, f, 0, 0, 0, 0, 0, 1, x * f / 2, -1.8 * f, 0, 20 - z]); frame[32] = x; frame[33] = 1.8; frame[34] = z - 20;
  calls.length = 0;
  mirror.draw(frame, null, () => calls.push(['solids']), () => {});
  const at = calls.findIndex(([n]) => n === 'solids'), last = (name, before) => calls.slice(0, before).findLast(([n]) => n === name)?.[1];
  assert.ok(at > 0 && last('frontFace', at) === 'CW' && last('frontFace') === 'CCW');
  assert.equal(calls.slice(0, at).find(([n]) => n === 'bufferSubData')[3][33], -frame[33], 'the eye');
  assert.ok(calls.findLastIndex(([n, what]) => n === 'disable' && what === 'SCISSOR_TEST') > calls.findLastIndex(([n, what]) => n === 'enable' && what === 'SCISSOR_TEST'));
  calls.length = 0; frame[33] = -1;
  mirror.draw(frame, null, () => calls.push(['solids']), () => {});
  assert.equal(calls.length, 0);
});

test('with rings on the water more of the mirrored picture is drawn, for they look further up and down', () => {
  let part;
  const gl = new Proxy({ scissor: (...a) => { part = a; } }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) }), mirror = createMirror(gl, { mirror: 0.5 }), frame = new Float32Array(64), [x, z] = HOLLOWS[0], f = Math.sqrt(3);
  frame.set([-f / 1.9, 0, 0, 0, 0, f, 0, 0, 0, 0, 0, 1, x * f / 1.9, -1.8 * f, 0, 20 - z]);
  mirror.resize(800, 400);
  const high = (steep) => { rings[3] = steep; mirror.draw(frame, null, () => {}, () => {}); rings[3] = 0; return part[3]; };
  assert.ok(high(0.1) > high(0) + 20, `${high(0.1)} ${high(0)}`);
});
