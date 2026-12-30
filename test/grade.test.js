import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADE_GLSL } from '../src/grade.js';
import { EXPOSURE } from '../src/look.js';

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
