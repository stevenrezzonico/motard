import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADE_GLSL } from '../src/grade.js';
import { createLines } from '../src/lines.js';
import { EXPOSURE } from '../src/look.js';
import { PROFILES } from '../src/quality.js';
import { createRenderer } from '../src/renderer.js';
import { createSkids, createWetTracks } from '../src/skids.js';
import { createSmoke } from '../src/smoke.js';
import { createSparks } from '../src/sparks.js';

// the curve's formula reads the same in JavaScript
const k = new Function('x', `return ${GRADE_GLSL.match(/vec4 k = ([^;]+);/)[1]}`), film = (light) => light * EXPOSURE * k(light * EXPOSURE);

test('the film curve climbs from black to white, up to the sun, and never past it', () => {
  assert.equal(film(0), 0);
  for (let light = 1e-4, last = 0; light < 600; light *= 1.1) { const now = film(light); assert.ok(now > last && now < 1, `${light}: ${now}`); last = now; }
  assert.ok(film(500) > 0.99);
});

test('a sunlit mid-grey keeps its brightness: every albedo was tuned by it', () => {
  assert.ok(Math.abs(film(0.3) / 0.357 - 1) < 0.05, `${film(0.3)}`);
});

test('light becomes screen colour once: in `fast` in every shader that draws light, else in the last pass alone', () => {
  const mesh = () => ({ vertices: new ArrayBuffer(28 * 3), indices: new Uint32Array(3), casters: 3, solids: 3, cutCasters: 0 });
  for (const [name, quality] of Object.entries(PROFILES)) {
    const codes = [], own = { drawingBufferWidth: 64, drawingBufferHeight: 36, getExtension: () => gl, shaderSource: (_, code) => codes.push(code), getParameter: () => 8, getProgramParameter: (_, what) => what === 'LINK_STATUS' };
    const gl = new Proxy(own, { get: (_, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
    createRenderer({ getContext: () => gl, clientWidth: 64, clientHeight: 36 }, { world: mesh(), movers: mesh(), detail: { size: 4, layers: 1, data: new Uint8Array(64) }, art: { width: 8, height: 8 } }, quality);
    for (const create of [createLines, createSkids, createWetTracks, createSmoke, createSparks]) create(gl, quality);
    const calls = codes.map((code) => code.split('grade(').length - 1).filter(Boolean); // one is its definition
    assert.deepEqual(calls, Array(quality.hdr ? 1 : 13).fill(2), name); // 13: surfaces, those with holes and lines, each also as the simpler one for the first pictures, the ghost, sky, skids, wet tracks, smoke, sparks and their glow
  }
});

test('the screen gets sRGB: a fifth of the light is a mid-grey', () => {
  const [, power, by, less] = GRADE_GLSL.match(/vec3\(1\. \/ ([\d.]+)\)\) \* ([\d.]+) - ([\d.]+)/);
  assert.ok(Math.abs(0.214 ** (1 / power) * by - less - 0.5) < 1e-3);
});
