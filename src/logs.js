// The low things one rides over: logs, kerbs, railway sleepers and tyres. Their size is that of LOW in world.js; the rest is only looks.
import { net } from './barriers.js';
import { Ry, Tr, aim, blend, mm } from './builder.js';
import { SURFACE, mat } from './look.js';
import { rng } from './noise.js';
import { LOW, TIRE } from './world.js';

const BARK = 0x5a4a3a, CUT = 0xb8976a, OAK = 0x6b5743, CAST = 0xcfc9bd, YELLOW = 0xe0a81c, BLACK = 0x1b1c1e, RUBBER = 0x3b3a39, DUST = 0x878175;

export function addLogs(g, { fine }) {
  const rand = rng(29), foot = (x, y) => 0.5 + 1.6 * y; // the ground takes away half of the sky
  g.casts(true).shade(foot);
  for (const { kind, x, z, yaw, h, halfU, halfV } of LOW) g.in(mm(Tr(x, 0, z), Ry(yaw)), () => {
    const wide = 2 * halfV;
    if (kind === 'log') {
      const r = h / 2, seg = fine ? 14 : 7, rings = fine ? 9 : 3;
      g.in(aim([-halfV, r, 0], [1, 0, 0]), () => {
        const color = blend(BARK, DUST, 0.3 * rand()), sides = Array.from({ length: rings + 1 }, (_, i) => [r * (1 - 0.06 * rand()), wide * i / rings]);
        if (fine > 1) net(g, 'wood', rings, seg, (i, j) => { const [q, z] = sides[i], a = j / seg * 2 * Math.PI, n = [Math.cos(a), Math.sin(a), 0]; return [[q * n[0], q * n[1], z], n, color, [0.02, 0]]; }); // told: it has its bark
        else g.set({ surface: SURFACE.wood, color }).lathe(sides, seg);
        g.set({ surface: SURFACE.wood, color: CUT });
        if (fine > 1) for (const end of [0, 1]) { // the years of the tree, the bark, and a crack or two from the middle outwards
          const years = Array.from({ length: 9 }, (_, i) => (i && (i + 0.6 * rand()) / 9.5)), split = Array.from({ length: seg }, () => (rand() < 0.2 ? 0.7 : 0.3 * rand())), off = [0.1 * r * rand(), 0.1 * r * rand()];
          net(g, 'wood', years.length, seg, (i, j) => { const t = i === years.length ? 0.97 : years[i], a = j / seg * 2 * Math.PI; return [[r * t * Math.cos(a) + off[0] * (1 - t), r * t * Math.sin(a) + off[1] * (1 - t), end * wide], [0, 0, 2 * end - 1], i === years.length ? BARK : blend(blend(CUT, 0x8f8676, 0.5), 0x4a3d30, i & 1 ? 0.1 : 0.3 + split[j % seg])]; });
        } else { g.lathe([[0, 0], [r * 0.97, 0]], seg); g.lathe([[r * 0.97, wide], [0, wide]], seg); }
      });
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.in(Tr(a * (halfV - 0.35), h * 0.4, b * (r + 0.035)), () => g.set(mat('wood', OAK)).box(0.07, h * 0.8, 0.06, 0, 0)); // pegs hold it
    } else if (kind === 'tyres') {
      const n = Math.round(wide / (2 * TIRE.radius)), seg = fine ? 20 : 9, { radius: R, width: w } = TIRE;
      for (let i = 0; i < n; i++) g.in(aim([(i - (n - 1) / 2) * 2 * R, 0, 0], [0, 1, 0]), () => {
        g.set({ surface: SURFACE.rubber, color: blend(RUBBER, DUST, 0.35 * rand()) }).lathe([[R - 0.02, 0], [R, 0.03], [R, w - 0.03], [R - 0.05, w], [0.2, w - 0.016], [0.21, 0]], seg);
        g.set({ surface: SURFACE.rubber, color: 0x171615 }).lathe([[0.21, 0.02], [0, 0.02]], seg);
      });
    } else if (kind === 'sleepers') {
      for (const k of [-1, 1]) g.in(Tr((rand() - 0.5) * 0.15, h / 2, k * halfU / 2), () => g.set(mat('wood', blend(OAK, DUST, 0.35 * rand()))).box(wide - 0.15, h, halfU - 0.012, fine && 0.012, fine && 0.015));
    } else { // cast in pieces, painted like the edge of a pavement
      const n = Math.round(wide / 0.8), l = wide / n, round = fine ? 0.015 : 0;
      for (let i = 0; i < n; i++) g.in(Tr((i + 0.5) * l - halfV, h / 2, 0), () => g.set(mat(fine > 1 ? 'mark' : 'slab', blend(i & 1 ? BLACK : YELLOW, CAST, (0.25 + 0.3 * rand()) * (fine > 1 ? 0.4 : 1)))).box(l - 0.008, h, 2 * halfU, round, round));
    }
  });
  g.casts(false).shade(1);
}
