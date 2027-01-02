// The evening: chosen before anything is loaded, so this file has a process of its own in which it is evening.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

globalThis.motardEvening = true;
const { SUN, EXPOSURE } = await import('../src/look.js');
const { LAMPS_GLSL } = await import('../src/lamps.js');
const { LOT } = await import('../src/map.js');
const { surfaceShaders } = await import('../src/shaders.js');

/** lampAt() and lampOn() themselves, as JavaScript. */
const mast = (() => {
  const edge = LOT + 3, all = [-1, -1 / 3, 1 / 3, 1].flatMap((a) => [-1, 1].flatMap((b) => [[a * edge, b * edge], [b * edge, a * edge]]));
  return (x, z) => all.reduce((best, [mx, mz]) => (Math.hypot(mx - x, mz - z) < Math.hypot(best[0] - x, best[1] - z) ? [mx, mz] : best));
})();
const lampAt = (x, y, z) => {
  const numbers = LAMPS_GLSL.match(/\d*\.\d+(e-\d+)?/g).map(Number), edge = LOT + 2, apart = (LOT + 3) / 3;
  assert.ok(numbers.includes(edge) && numbers.some((v) => Math.abs(v - apart) < 1e-3), 'the masts of stands.js');
  let [a, b] = [Math.abs(x), Math.abs(z)]; const turned = b > a; if (turned) [a, b] = [b, a];
  const far = Math.hypot(edge - a, 14.85 - y, (b > 2 * apart ? edge : apart) - b);
  return Math.max(1 - far * far / apart ** 2, 0);
};

test('in the evening the sun is low, and every shader that is lit knows the lamps', () => {
  assert.ok(SUN.y > 0.1 && SUN.y < 0.3); assert.ok(EXPOSURE > 1);
  for (const quality of [{}, { hdr: true, ao: 1 }, { photo: true, hdr: true, ao: 1, fine: 2 }]) assert.match(surfaceShaders({ soft: 4, cascades: 3, size: 2048, aniso: 1, ...quality })[1], /lampAt\(/);
});

test('each place gets the light of the mast next to it, and none where two are as near', () => {
  const apart = (LOT + 3) / 3;
  for (const [x, z] of [[LOT - 10, apart], [-apart, LOT - 20], [LOT - 9, 9 - LOT], [-LOT + 30, -apart - 9]]) {
    const [mx, mz] = mast(x, z); assert.ok(Math.hypot(mx - x, mz - z) < 40); assert.ok(lampAt(x, 0, z) > 0.3, `${x} ${z}`);
  }
  for (const [x, z] of [[LOT, 0], [0, -LOT], [LOT, 2 * apart], [0, 0]]) assert.equal(lampAt(x, 0, z), 0);
});

test('by day no shader has a word of it, and the sun is where it was', () => {
  const { stdout } = spawnSync(process.execPath, ['--input-type=module', '-e', `import { SUN } from './src/look.js'; import { LAMPS_GLSL, LAMP_LIT } from './src/lamps.js'; import { ENV_GLSL, SKY_GLSL } from './src/sky.js'; console.log(JSON.stringify([LAMPS_GLSL + LAMP_LIT('a', 'b'), SUN.y.toFixed(3), SKY_GLSL.includes('vec3(1., .94, .76)')]))`], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(stdout), ['', '0.529', true]);
});
