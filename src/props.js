// What stands about on the lot: concrete barriers, stacks of tyres, containers (none of them ever moves) and the loose cones, one bone each.
import { BARRIER, BARRIERS, CONTAINER, CONTAINERS, STACKS, TIRE, CONE_HEIGHT } from './world.js';
import { mat } from './look.js';
import { BONE, FIRST_CONE, bones, setBone } from './bones.js';
import { Matrix4 } from './math.js';
import { mm, Tr, Rx, Ry } from './builder.js';
import { rng } from './textures.js';

const { PI, fround } = Math;
const SHADES = [0xfffbf2, 0xf2ebdc, 0xe4dfd1, 0xd9d5c9], ORANGE = 0xff7842; // concrete is slightly warm

/** A Jersey barrier along z, open underneath. `r` rounds its edges by shading a small bevel; 0 leaves them sharp and costs a quarter. */
function jersey(r) {
  const half = BARRIER.width / 2, end = BARRIER.length / 2 - 0.02; // the gap to the next one shows
  const right = [[half, 0], [half, 0.08], [half - 0.13, 0.27], [0.09, BARRIER.height]], outline = [...right, ...right.map(([x, y]) => [-x, y]).reverse()];
  const ring = outline.slice(1).flatMap((b, i) => { // both ends of every face, short of its corners
    const a = outline[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, n = [uy, -ux, 0];
    const cut = (p, s) => ({ p: p[1] ? [p[0] + ux * s, p[1] + uy * s] : p, n });
    return [cut(a, r), cut(b, -r)];
  });
  const ps = [], ns = [], is = [], last = ring.length - 1, quad = (a, b, c, d) => is.push(a, b, c, a, c, d);
  for (const [z, inset, cap] of [[-end, r, -1], [r - end, 0, 0], [end - r, 0, 0], [end, r, 1]]) {
    for (const { p, n } of ring) { ps.push([p[0] - n[0] * inset, p[1] - n[1] * inset, z]); ns.push(cap ? [0, 0, cap] : n); }
  }
  const step = r ? 1 : 2; // sharp corners have no strip between the faces
  for (let s = r ? 0 : 1; s < (r ? 3 : 2); s++) for (let k = 0; k < last; k += step) { const a = s * (last + 1) + k, b = a + last + 1; quad(a, a + 1, b + 1, b); }
  for (let k = 0; k < last >> 1; k += step) { const a = 3 * (last + 1); quad(k, last - k, last - k - 1, k + 1); quad(a + k, a + k + 1, a + last - k - 1, a + last - k); }
  return [ps, ns, ps.map(() => [0, 0]), is];
}

/** A shipping container on its feet, along z: a steel frame with corrugated sheet set into it. */
function addContainer(g, { length, color }) {
  const { width, height } = CONTAINER, dark = ((color >> 1) & 0x7f7f7f) + ((color >> 2) & 0x3f3f3f), post = 0.13;
  /** One wall of sheet in the plane z = 0, facing +z, `w` wide: flats 3.5 cm apart in depth, joined by slopes. */
  const sheet = (w) => {
    const n = Math.round(w / 0.52), step = w / n, ps = [], ns = [], is = [], face = (x0, z0, x1, z1) => {
      const l = Math.hypot(x1 - x0, z1 - z0), k = ps.length, normal = [(z0 - z1) / l, 0, (x1 - x0) / l];
      ps.push([x0, post, z0], [x1, post, z1], [x1, height - post, z1], [x0, height - post, z0]); ns.push(normal, normal, normal, normal); is.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (let i = 0; i < n; i++) { const x = -w / 2 + i * step, at = (t) => x + t * step; face(at(0), 0, at(0.32), 0); face(at(0.32), 0, at(0.5), -0.035); face(at(0.5), -0.035, at(0.82), -0.035); face(at(0.82), -0.035, at(1), 0); }
    g.emit(ps, ns, ps.map(() => [0, 0]), is);
  };
  const bar = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  g.casts(false).set(mat('container', color));
  for (const s of [0, PI]) {
    g.in(mm(Ry(s + PI / 2), Tr(0, 0, width / 2 - 0.02)), () => sheet(length - 2 * post));
    g.in(mm(Ry(s), Tr(0, 0, length / 2 - 0.02)), () => sheet(width - 2 * post));
  }
  g.casts(true).in(Tr(0, 0.02, 0), () => g.vext(bar(width - 0.14, length - 0.14), 0, height - 0.05)); // behind the sheet; it alone throws the shadow, and is the roof
  g.casts(false).set(mat('container', dark));
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) g.in(Tr(x * (width - post) / 2, 0, z * (length - post) / 2), () => g.vext(bar(post, post), 0, height));
    for (const y of [0, height - post]) g.in(Tr(x * (width - post) / 2, y, 0), () => g.vext(bar(post, length - 2 * post), 0, post));
  }
  for (const z of [-1, 1]) for (const y of [0, height - post]) g.in(Tr(0, y, z * (length - post) / 2), () => g.vext(bar(width - 2 * post, post), 0, post));
}

export function addProps(g) {
  const rand = rng(3), loose = jersey(0.02), edge = jersey(0); // on the far edge a bevel is thinner than a pixel
  g.bone(BONE.world).casts(true);
  BARRIERS.forEach((b, i) => {
    g.set(mat('barrier', !b.edge && i % 2 ? ORANGE : SHADES[(rand() * 4) | 0]));
    g.in(mm(Tr(b.x, 0, b.z), Ry(b.yaw)), () => g.emit(...(b.edge ? edge : loose)));
  });

  // turned round z, lying flat; the undersides and the ground side of the hole are never seen
  const w = TIRE.width / 2, R = TIRE.radius, hole = [[0.2, w], [0.17, w * 0.6], [0.17, -w]];
  const outside = [[R - 0.05, -w], [R - 0.012, -w * 0.8], [R, -w * 0.4], [R, w * 0.4], [R - 0.012, w * 0.8], [R - 0.05, w], hole[0]], plain = [[R - 0.02, -w], [R, -w * 0.3], [R, w * 0.3], [R - 0.04, w], hole[0]];
  STACKS.forEach((s, k) => {
    for (let i = 0; i < s.n; i++) { // the walls along the track are made of plainer ones, with a red and a white block of five in turn
      g.set(mat('rubber', s.wall ? (i === 1 ? ((k / 5 | 0) % 2 ? 0xb03024 : 0xd8d4cc) : 0x242427) : i % 3 === 1 ? 0xd8d4cc : 0x242427));
      g.in(mm(Tr(s.x + (rand() - 0.5) * 0.04, w + i * TIRE.width, s.z + (rand() - 0.5) * 0.04), Ry(rand() * 6), Rx(-PI / 2)), () => {
        g.casts(true).lathe(s.wall ? plain : outside, s.wall ? 10 : 24);
        if (!s.wall || i > s.n - 3) g.casts(i > s.n - 3).lathe(hole, s.wall ? 10 : 24); // sunlight falls into the hole as far as the second tyre from the top
      });
    }
  });
  for (const c of CONTAINERS) g.in(mm(Tr(c.x, c.y, c.z), Ry(c.yaw)), () => addContainer(g, c));
}

const BASE = 0.13; // a cone's bone is its centre of mass, this far above the ground
export function addCones(g, cones) {
  const r = (y) => 0.125 - 0.1 * y / CONE_HEIGHT, s = 0.165, c = s - 0.03; // half the plate, and where its cut corners start
  const plate = [[s, -c], [s, c], [c, s], [-c, s], [-s, c], [-s, -c], [-c, -s], [c, -s]];
  const bands = [[0x1b1b1d, [[0.145, 0.03], [r(0.05), 0.05]]], ...[[0xff5312, 0.05, 0.2], [0xf3f1ea, 0.2, 0.32], [0xff5312, 0.32, CONE_HEIGHT]].map(([hex, a, b]) => [hex, [[r(a), a], [r(b), b]]]), [0x7a2a0c, [[r(CONE_HEIGHT), CONE_HEIGHT], [0, CONE_HEIGHT]]]];
  g.casts(true);
  cones.forEach((_, i) => {
    g.bone(FIRST_CONE + i).set(mat('cone', 0x1b1b1d)).in(Tr(0, -BASE, 0), () => g.vext(plate, 0, 0.03, 0));
    g.in(mm(Tr(0, -BASE, 0), Rx(-PI / 2)), () => { for (const [hex, line] of bands) g.set(mat('cone', hex)).lathe(line, 17); });
  });
}

const m = new Matrix4();
/** Awake cones, and those the physics put somewhere else: just fallen asleep, or stood up again by a reset. */
export function poseCones(cones) {
  for (let i = 0; i < cones.length; i++) {
    const { pos, quat, awake } = cones[i], o = (FIRST_CONE + i) * 12;
    if (awake || fround(pos.x) !== bones[o + 3] || fround(pos.y) !== bones[o + 7] || fround(pos.z) !== bones[o + 11]) setBone(FIRST_CONE + i, m.compose(pos, quat));
  }
}
