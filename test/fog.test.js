import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, HAZE_GLSL } from '../src/fog.js';
import { FOG_DENSITY } from '../src/look.js';

test('through the haze the far edge of the lot stays readable, and the end of the land is gone', () => {
  const through = (metres) => { const far = metres * FOG_DENSITY; return Math.exp(-far * (AIR.near + AIR.deep * far * far)); };
  assert.ok(through(160) > 0.9 && through(300) > 0.7, `${through(160)}, ${through(300)}`);
  assert.ok(through(780) < 0.03, `${through(780)}`);
});

test('the dust thins out with the height and does not thicken below the ground, or the void looks grey', () => {
  const low = new Function('eye', 'way', `const { max, abs } = Math, exp2 = (x) => 2 ** x; return ${HAZE_GLSL.match(/float low = (exp2\(.*?\)), glow/)[1].replaceAll('uEye.y', 'eye').replace('way.y', 'way')};`);
  assert.ok(low(1, 20) < low(1, 5) && low(1, 5) < low(1, 0));
  assert.equal(low(3, -43), 1);
  assert.equal(low(-1, 9), low(1, 7), 'the eye of the mirror picture lies as far below the ground as the camera above it');
});
