import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, HAZE_GLSL, createShafts } from '../src/fog.js';
import { FOG_DENSITY } from '../src/look.js';
import { PROFILES } from '../src/quality.js';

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

test('the shader dims as AIR says, and the shafts thin out with the height as the haze does', () => {
  const codes = [], gl = new Proxy({ shaderSource: (_, code) => codes.push(code) }, { get: (own, name) => own[name] ?? (/^[A-Z]/.test(name) ? name : () => ({})) });
  createShafts(gl, PROFILES.high);
  const clear = new Function('far', `return Math.${HAZE_GLSL.match(/float clear = (exp\(.*\));/)[1].replace('-low * far', '-far')};`);
  for (const far of [0.1, 0.5, 1.3]) assert.ok(Math.abs(clear(far) - Math.exp(-far * (AIR.near + AIR.deep * far * far))) < 1e-9);
  const halved = +HAZE_GLSL.match(/exp2\(-([.\d]+) \* max\(abs/)[1], shaft = +codes.map((c) => c.match(/exp2\(-([.\d]+) \* max\(uEye\.y \+ ray\.y/)).find(Boolean)[1];
  assert.ok(Math.abs(shaft - halved * 2 * 4) < 1e-9, `${shaft}`); // over level ground low is taken at twice the height, and dust() goes by its fourth power
});
