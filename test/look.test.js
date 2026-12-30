import test from 'node:test';
import assert from 'node:assert/strict';
import { linear } from '../src/gl.js';
import { FOG, SUN, SURFACE, SURFACE_COUNT, mat, surfaceData } from '../src/look.js';
import { ENV_GLSL, SKY_GLSL } from '../src/sky.js';

test('every surface fills its row of the table with real numbers', () => {
  const data = surfaceData();
  assert.equal(data.length, SURFACE_COUNT * 12);
  assert.ok(data.every(Number.isFinite), 'a layer or a value has a wrong name');
  assert.equal(data[SURFACE.chrome * 12 + 5], 1, 'chrome is not metal: the names and the rows are out of step');
  assert.throws(() => mat('chrom'));
});

test('the sky and its light go into the shaders without a hole', () => {
  assert.doesNotMatch(SKY_GLSL + ENV_GLSL, /NaN|undefined|\[object/);
});

test('the sky ends in the haze at the horizon and gives the light the rest of the world is balanced for', () => {
  // the shader itself, one colour at a time: every line of it works on red, green and blue alike
  const code = SKY_GLSL.slice(SKY_GLSL.lastIndexOf('float up')).replace('vec3 off = d - uSun.xyz, ', 'float ').replace('dot(off, off)', 'turn2').replace('uFog.rgb', 'fog[i]').replace(/vec3\(([^()]*)\)/g, (_, list) => `[${list}][${list.includes(',') ? 'i' : 0}]`)
    .replace(/\b(float|vec3|vec4) (?=\w+ [=+])/g, 'let ').replace(/^ *\/\/.*$/gm, '').replace(/\}$/, '');
  const clamp = (x) => Math.min(1, Math.max(0, x)), tools = { ...Object.fromEntries(['max', 'exp', 'abs', 'sqrt'].map((name) => [name, Math[name]])), exp2: (x) => 2 ** x, step: (a, b) => +(b >= a), mix: (a, b, t) => a + (b - a) * t, smoothstep: (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, clouds: () => ({ rgb: 0, a: 0 }) };
  const run = new Function('fog', 'd', 'turn2', 'i', 'disc', ...Object.keys(tools), code), sun = SUN.toArray(), fog = linear(FOG);
  const sky = (d) => [0, 1, 2].map((i) => run(fog, { y: d[1] }, d.reduce((sum, v, k) => sum + (v - sun[k]) ** 2, 0), i, 0, ...Object.values(tools)));
  let light = 0;
  for (let n = 0; n < 4000; n++) { // evenly over a flat surface's view of the sky, and a ring at the horizon
    const u = (n + 0.5) / 4000, turn = n * 2.39996, x = Math.cos(turn), z = Math.sin(turn), c = sky([x * Math.sqrt(u), Math.sqrt(1 - u), z * Math.sqrt(u)]);
    light += (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722) / 4000;
    if (x * sun[0] + z * sun[2] < 0.64 * Math.hypot(sun[0], sun[2])) sky([x, 0, z]).forEach((v, i) => assert.ok(Math.abs(v / fog[i] - 1) < 0.04, `${v} for ${fog[i]}`)); // from 50 degrees beside the sun on
  }
  assert.ok(light > 0.255 && light < 0.31, `${light}`);
});
