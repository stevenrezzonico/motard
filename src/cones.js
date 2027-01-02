// The loose cones, one bone each.
import { band, net, facets } from './barriers.js';
import { FIRST_CONE, bones, setBone } from './bones.js';
import { Tr, blend } from './builder.js';
import { Matrix4 } from './math.js';
import { rng } from './noise.js';
import { CONE_HEIGHT } from './world.js';

const { fround } = Math;
const BASE = 0.13; // a cone's bone is its centre of mass, this far above the ground
const ORANGE = 0xff5a1a, BLEACHED = 0xf7a070, SLEEVE = 0xf4f3ee, RUBBER = 0x2b2a29, DIRT = 0x5b5449;
export function addCones(g, cones) {
  const rand = rng(5), up = 0.1 / CONE_HEIGHT, r = (y) => 0.125 - up * y, seg = g.fine > 1 ? 28 : 16;
  const foot = (half, y) => { const c = half - 0.03; return [[half, -c], [half, c], [c, half], [-c, half], [-half, c], [-half, -c], [-c, -half], [c, -half]].map(([x, z]) => [x, y, z]); };
  g.casts(true);
  cones.forEach((_, k) => {
    const old = k % 11 === 4 ? 0.8 : 0.3 * rand(), sunny = rand() * seg, rubber = blend(RUBBER, DIRT, 0.1 + 0.4 * rand()); // a few have stood out there for years
    /** Paler on the side that faced the sun, dirty near the ground and where it was dragged along it. */
    const worn = (color, y) => { const marks = Array.from({ length: seg }, () => rand()); return (i) => blend(blend(color, BLEACHED, color === ORANGE ? old * (0.7 + 0.3 * Math.cos((i - sunny) / seg * 6.28)) : 0), DIRT, (1 - y / 0.3) * 0.45 + 0.7 * marks[i] ** 4 + old * 0.2); };
    const ring = (surface, ...rings) => band(g, surface, seg, (p) => p, ...rings), side = (color, y, out = 0) => [r(y) + out, y, 1, up, worn(color, y)];
    g.bone(FIRST_CONE + k).in(Tr(0, -BASE, 0), () => {
      const low = foot(0.165, 0), edge = foot(0.163, 0.019), top = foot(0.153, 0.029), slope = low.map(([x, , z]) => { const l = Math.hypot(x, z); return [x / l, z / l]; });
      net(g.shade(0.6), 'rubber', 8, 1, (i, j) => [(j ? edge : low)[i % 8], [slope[i % 8][0], 0.15, slope[i % 8][1]], rubber]);
      net(g.shade(1), 'rubber', 8, 1, (i, j) => [(j ? top : edge)[i % 8], [slope[i % 8][0], j ? 3 : 0.7, slope[i % 8][1]], blend(rubber, DIRT, 0.3)]);
      facets(g, 'rubber', top, top.map(() => [0, 1, 0]), top.map(() => blend(rubber, DIRT, 0.5 * rand())), [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
      facets(g, 'rubber', low, low.map(() => [0, -1, 0]), low.map(() => rubber), [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
      g.shade((x, y) => 0.45 + (y + BASE) * 6);
      ring('rubber', [0.143, 0.028, 0.5, 0.9, rubber], [r(0.05), 0.052, 1, 0.3, rubber]);
      ring('cone', side(ORANGE, 0.05), side(ORANGE, 0.2));
      ring('satin', side(SLEEVE, 0.2, 0.0015), side(SLEEVE, 0.32, 0.0015));
      ring('cone', side(ORANGE, 0.32), side(ORANGE, CONE_HEIGHT));
      ring('cone', [r(CONE_HEIGHT), CONE_HEIGHT, 0, 1, 0x7a2a0c], [0, CONE_HEIGHT, 0, 1, 0x120a08]);
    });
  });
  g.shade(1);
}

const m = new Matrix4();
/** Awake cones, and those the physics put somewhere else: just fallen asleep, or stood up again by a reset. */
export function poseCones(cones) {
  for (let i = 0; i < cones.length; i++) {
    const { pos, quat, awake } = cones[i], o = (FIRST_CONE + i) * 12;
    if (awake || fround(pos.x) !== bones[o + 3] || fround(pos.y) !== bones[o + 7] || fround(pos.z) !== bones[o + 11]) setBone(FIRST_CONE + i, m.compose(pos, quat));
  }
}
