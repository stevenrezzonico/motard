// The inputs and the state of the bike on the screen: what a recording of the game has to tell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputState, mapInput } from '../src/input.js';
import { createBike, stepBike } from '../src/physics.js';
import { readout } from '../src/values.js';

const DT = 1 / 60, rest = mapInput(new Set(), null, createInputState(), DT), more = { time: 12.34, dt: DT, place: 'Playground', picture: 'high', landing: null };
const show = (bike, controls) => { const text = readout(bike, { ...rest, ...controls }, more); assert.doesNotMatch(text, /NaN|undefined|null|Infinity|-0(\.0+)?(?![.\d])/); return text; };

test('it shows each input as the bike gets it, with a bar from the side it is pushed to', () => {
  const text = show(createBike(), { steer: -0.5, weight: 1, throttle: 0.75, rearBrake: 1, connected: true });
  for (const line of [/^INPUT +controller found$/m, /^steer +-0\.50 {2}···███······$/m, /^body ahead +1\.00 {2}······██████$/m, /^gas +0\.75 {2}█████████···$/m, /^front brake +0\.00 {2}·{12}$/m, /^rear brake +1\.00 {2}█{12}$/m]) assert.match(text, line);
});

test('it names what the bike does, up to the reason of a fall', () => {
  const bike = createBike(), seen = new Set(); bike.pos.y += 3; bike.vel.z = 12;
  for (let t = 0; t < 12; t += DT) { const controls = { throttle: 1, weight: t > 0.9 ? -1 : 0 }; stepBike(bike, controls, DT); seen.add(show(bike, controls).match(/^BIKE +(.*)$/m)[1]); }
  for (const state of ['in the air', 'riding', 'wheelie', `FALL: ${bike.crashed}`]) assert.ok(bike.crashed && seen.has(state), `${state} is not in ${[...seen]}`);
});
