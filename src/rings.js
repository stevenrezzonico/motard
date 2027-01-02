// Rings on the puddles: what a wheel, a wreck or its rider sets going, each a few crests that run outwards. A rolling wheel lays one after the other, and together they make its wake.
import { Vector3, clamp } from './math.js';
import { rng } from './noise.js';
import { WHEEL_RADIUS } from './physics.js';

const { abs, exp, hypot, max, min, sqrt } = Math;
const COUNT = 48; // rings at most: over a few wheel tracks more of them could not be told apart
const PACE = 0.8, LASTS = 1.3, OVER = 3.5; // m/s, as waves run in 6 cm of water; s in which a ring loses two thirds of its height, and until it is gone
const APART = 0.5, MOST = 20; // metres from one ring of a track to the next, rings a second

/** For the shaders: x, z, radius and steepness of every ring, the newest first; after the last one steepness is 0. */
export const rings = new Float32Array(COUNT * 4);

const ringsAt = (more) => `
layout(std140) uniform Rings { vec4 uRing[${COUNT}]; };
vec2 ringsAt(vec2 at, float grain) {
  vec2 tilt = vec2(0);
  for (int i = 0; i < ${COUNT} && uRing[i].w > 0.; i++) {
    vec2 out2 = at - uRing[i].xy;
    float far = length(out2), off = far - uRing[i].z, wide = .11 + .09 * uRing[i].z; // the crests drift apart on the way
    if (abs(off) > 2.2 * wide) continue;
    tilt += out2 / max(far, .01) * (uRing[i].w * sin(off * 4. / wide) * exp(-off * off / (wide * wide)) / (1. + grain * grain * 900.));${more}
  }
  return tilt;
}`;
/** vec2 ringsAt(vec2 at, float grain): how the rings tilt still water at (x, z); grain: metres of ground in a pixel. */
export const RINGS_GLSL = ringsAt('');
/** The same for `photo`: with the short waves that run ahead of the long ones. It leaves in crest how much the surface is bent there, 1/m, more than 0 on a crest. */
export const FINE_RINGS_GLSL = `float crest = 0.;${ringsAt(`
    float front = (off - .7 * wide) / (.6 * wide), low = uRing[i].w * exp(-off * off / (wide * wide)) / (1. + grain * grain * 900.), high = .6 * uRing[i].w * exp(-front * front) / (1. + grain * grain * 9000.);
    tilt += out2 / max(far, .01) * (high * sin(off * 15. / wide));
    crest += (low * 4. * cos(off * 4. / wide) + high * 15. * cos(off * 15. / wide)) / wide;`)}`;

const rand = rng(23), some = (much) => (rand() * 2 - 1) * much, ALONG = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0), way = new Vector3();
let live = []; // the oldest first
const due = { front: 0, rear: 0, wreck: 0, rider: 0 }; // share of the next ring that each has earned
let struck = [0, 0]; // `plunge` of the wreck and of the rider in the last picture

function ring(x, z, steep, age = 0) { // no two alike
  live.push({ x, z, steep: steep * (0.7 + 0.6 * rand()), age });
  if (live.length > COUNT) live.shift();
}
/** A track of rings from what goes through the water at (x, z) with the velocity vel; more: rings a second besides, wide: how far to either side along `way` they begin. */
function track(name, x, z, vel, steep, dt, more = 0, wide = 0) {
  const rate = min(MOST, hypot(vel.x, vel.z) / APART + more);
  for (due[name] += rate * dt; due[name] >= 1;) {
    due[name]--;
    const age = min(dt, due[name] / rate), aside = some(wide); // laid between two pictures
    ring(x - vel.x * age + way.x * aside, z - vel.z * age + way.z * aside, steep, age);
  }
}

/** Once per picture: lets the rings run and adds those of what stirs the water now. */
export function stir({ pos, vel, quat, deep, plunge, crashed, ragdoll, wheels }, dt) {
  if (!dt) return;
  for (const r of live) r.age += dt;
  live = live.filter((r) => r.age < OVER);
  if (!crashed) {
    struck = [0, 0];
    const v = hypot(vel.x, vel.z);
    for (const name of ['front', 'rear']) {
      const { deep, grounded, speed, pos, n } = wheels[name];
      if (grounded && deep > 0.03) track(name, pos.x - n.x * WHEEL_RADIUS, pos.z - n.z * WHEEL_RADIUS, vel, (0.35 + 0.65 * min(1, max(v, abs(speed)) / 6)) * sqrt(deep), dt, min(2.5, max(0, abs(speed) - v - 0.5))); // one that spins on the spot as well; any faster, and the crests of one ring fill the troughs of the last
    }
  } else [{ pos, vel, quat, deep, plunge }, ragdoll].forEach((body, i) => {
    const hit = body.plunge - struck[i];
    struck[i] = body.plunge;
    if (hit > 0) ring(body.pos.x, body.pos.z, clamp(hit / 3, 0.4, 1.6));
    way.copy(i ? UP : ALONG).applyQuaternion(body.quat);
    if (body.deep > 0.03) track(i ? 'rider' : 'wreck', body.pos.x, body.pos.z, body.vel, sqrt(body.deep) * min(1, hypot(body.vel.x, body.vel.z) / 2), dt, 0, i ? 0.4 : 0.8);
  });
  const spare = COUNT - live.length;
  rings.fill(0);
  live.forEach(({ x, z, steep, age }, i) => { // the last of a full list fade out, for the next ones take their place
    const radius = PACE * age, left = min(1, (i + 1 + spare) / 8) * min(1, (OVER - age) * 2);
    rings.set([x, z, radius, 0.3 * steep * left * exp(-age / LASTS) / sqrt(1 + 2 * radius)], (live.length - 1 - i) * 4);
  });
}
