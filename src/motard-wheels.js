// The cast wheels one can choose for the Motard 450: what joins hub and rim, in the wheel's own space, its axle along z.
import { TAU, Rz, curve, rpoly, sstep } from './builder.js';
import { around } from './motard-parts.js';

const { cos, sin } = Math;
const polar = (r, a) => [r * cos(a), r * sin(a), 0];
/** A spoke along `points`. wide and deep: half its size round the wheel and along the axle, from hub to rim. groove: how far both faces lie in, as a share of the depth. */
function spoke(g, points, wide, deep, groove = 0) {
  g.sweep(points, (t) => {
    const w = curve(wide, t), d = curve(deep, t), face = groove ? [[-w, d], [-w * 0.66, d], [-w * 0.50, d * (1 - groove)], [w * 0.50, d * (1 - groove)], [w * 0.66, d], [w, d]] : [[-w, d * 0.75], [-w * 0.6, d], [w * 0.6, d], [w, d * 0.75]];
    return rpoly([...face.map(([x, y]) => [x, -y]), ...face.reverse()], 0.0028, 1);
  }, { n: g.fine ? 3 : 2, up: [0, 0, 1], caps: false });
}
/** From the hub straight out to the rim; turn: rad that it moves aside on the way. */
const radial = (from, to, turn = 0, n = 4) => Array.from({ length: n + 1 }, (_, i) => polar(from + (to - from) * i / n, turn * sstep(0, 1, i / n)));

/** By name: from, to: the radii of hub and rim, a little inside both; hub, rim: half the depth there. */
export const CAST = {
  five(g, { from, to, hub, rim }) {
    around(5, (a) => g.in(Rz(a), () => spoke(g, radial(from, to), [0.030, 0.0185, 0.0150, 0.0145, 0.0250], [hub, hub * 0.62 + rim * 0.38, rim * 1.2, rim * 1.08, rim], 0.34)));
  },
  three(g, { from, to, hub, rim }) { // broad blades, bent like an S
    around(3, (a) => g.in(Rz(a), () => spoke(g, radial(from, to, 0.55, 6), [Math.min(0.040, from * 0.8), 0.0285, 0.0255, 0.0245, 0.0250, 0.0290, 0.0420], [hub, hub * 0.7 + rim * 0.3, hub * 0.4 + rim * 0.6, rim * 1.15, rim * 1.1, rim, rim], 0.42)));
  },
  fork(g, { from, to, hub, rim }) { // every stem splits in two
    const split = from + (to - from) * 0.36, end = TAU / 20;
    around(5, (a) => g.in(Rz(a), () => {
      spoke(g, radial(from, split + 0.006, 0, 2), [0.0190, 0.0118, 0.0118], [hub, hub * 0.6 + rim * 0.4, rim * 1.15]);
      for (const s of [-1, 1]) spoke(g, [polar(split - 0.012, s * 0.035), polar(split + 0.022, s * 0.105), polar((split + to) / 2 + 0.012, s * end * 0.68), polar(to, s * end)], [0.0062, 0.0066, 0.0066, 0.0120], [rim * 1.1, rim * 1.05, rim * 0.95, rim * 0.95]);
    }));
  },
  disc(g, { from, to, hub, rim }) { // closed: two shells, with a step round the hub
    const step = from + 0.038, half = [[from, hub], [step, hub * 0.80 + rim * 0.20], [step + 0.003, hub * 0.62 + rim * 0.38], [to - 0.022, rim * 1.12], [to - 0.019, rim * 0.92], [to, rim * 0.92]], turns = g.fine ? 72 : 48;
    g.lathe([...half].reverse(), turns); g.lathe(half.map(([r, z]) => [r, -z]), turns);
  },
};
