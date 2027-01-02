// The concrete barriers and the stacks and walls of tyres. None of them ever moves.
import { Ry, Sc, Tr, blend, clamp, mix, mm, norm, triangulate } from './builder.js';
import { mat } from './look.js';
import { rng } from './noise.js';
import { EDGE } from './photo/stone-look.js';
import { BARRIER, BARRIERS, STACKS, TIRE } from './world.js';

const { PI, abs, atan2, cos, hypot, max, min, round, sign, sin } = Math;
const RED = 0xb23c32, WHITE = 0xf0eee6, ORANGE = 0xdc7a45, DIRT = 0x625d52, SOOT = 0x45423c, MOSS = 0x6b7840, RUST = 0x86502f, STEEL = 0x9a9d9c, HOLLOW = 0x100f0e, STRAP = 0x6e6854;

/** Triangles whose corners have a colour each: places, normals and colours in step, and UVs, if photo/stone-look.js is told any. Which way round they go does not matter: the builder turns them to their normals. */
export function facets(g, surface, ps, ns, cs, is, ts) {
  while (NO_UV.length < ps.length) NO_UV.push([0, 0]);
  g.set(mat(surface)).emit(ps, ns, ts || NO_UV, is, null, cs, !!ts);
}
const nets = {}, NO_UV = [];
/** A net of nu by nv cells made of them; at(i, j) gives [place, normal, colour, UV or nothing] of a corner. */
export function net(g, surface, nu, nv, at) {
  const ps = [], ns = [], cs = [], ts = [], w = nv + 1, is = nets[nu * 99 + nv] ??= Array.from({ length: nu * nv }, (_, k) => { const a = k + (k / nv | 0); return [a, a + 1, a + w + 1, a, a + w + 1, a + w]; }).flat();
  for (let i = 0; i <= nu; i++) for (let j = 0; j < w; j++) { const [p, n, c, t] = at(i, j); ps.push(p); ns.push(n); cs.push(c); if (t) ts.push(t); }
  facets(g, surface, ps, ns, cs, is, ts.length ? ts : undefined);
}
/** One flat piece, its outline in order and bent inwards nowhere. */
const plate = (g, surface, ps, n, color) => facets(g, surface, ps, ps.map(() => n), ps.map(() => color), ps.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
const wheels = {};
/** Bands round the y axis through rings of [radius, height, normal outwards, normal upwards, colour, or a function that gives one for each of the seg corners]. put: moves a place. */
export const band = (g, surface, seg, put, ...rings) => {
  // 8 or 16 sides have corners on the diagonals, where the detail changes the side it is laid on from. The plain shader asks that of each corner, so there each side gets corners of its own that lean to its middle.
  const own = seg % 8 ? 0 : 1, wheel = wheels[seg] ??= Array.from({ length: own ? seg * 2 : seg + 1 }, (_, i) => { const q = (own ? i + 1 >> 1 : i) % seg, a = q / seg * 2 * PI, n = a + own * (i % 2 ? -0.03 : 0.03); return [q, cos(a), sin(a), cos(n), sin(n)]; });
  net(g, surface, wheel.length - 1, rings.length - 1, (i, j) => { const [r, y, out, up, color] = rings[j], [q, c, s, nc, ns] = wheel[i]; return [put([r * c, y, r * s]), [out * nc, up, out * ns], typeof color === 'function' ? color(q) : color]; });
};

/** Keeps what `build` sends to a mesh builder, to send it to the real one as often as wanted: most of the work is in making the shapes. */
function record(build) {
  const parts = []; let look, cast = true, open = 1;
  const tape = { casts(on) { cast = on; return tape; }, shade(v) { open = v; return tape; }, set(m) { look = m; return tape; }, emit(...shape) { parts.push([look, cast, open, shape]); } };
  build(tape);
  return (g) => { for (const [m, on, v, shape] of parts) g.casts(on).shade(v).set(m).emit(...shape); };
}

const END = BARRIER.length / 2 - 0.01, TOP = BARRIER.height, SIDE = [[BARRIER.width / 2, 0], [BARRIER.width / 2, 0.08], [BARRIER.width / 2 - 0.13, 0.27], [0.09, TOP]]; // one side, from the ground up
const FACES = SIDE.slice(1).map(([x, y], k) => { const [px, py] = SIDE[k], l = hypot(x - px, y - py); return [(y - py) / l, (px - x) / l]; });
const EYES = [-0.95, 0.95], SLOTS = [[-0.72, -0.45], [0.45, 0.72]]; // where it is lifted: at the loops on top, or by a forklift from the side

/**
 * One Jersey barrier along z. sides: which are built, 1 and -1; the other one only throws a shadow. bare: the colour of its concrete; paint: that of its upper part, if any.
 * moss: 0 to 1. told: stone-look.js wears it. fine: with everything one sees from close by. marks: how many scrapes and bare spots each side has.
 */
function jersey(g, rand, { sides, bare, paint, moss, fine, marks, told }) {
  const cuts = fine ? [...EYES.flatMap((z) => [z - 0.05, z, z + 0.05]), ...SLOTS.flat(), mix(-0.4, 0.4, rand())] : [mix(-1.2, -0.3, rand()), mix(0.3, 1.2, rand())];
  const posts = [-END, 0.02 - END, ...(told ? [...cuts, EDGE - END, END - EDGE] : cuts).sort((a, b) => a - b), END - 0.02, END], last = posts.length - 1, outer = (i) => (i === 0 ? -1 : i === last ? 1 : 0);
  const wet = posts.map((_, i) => (i < 2 || i > last - 2 ? 0.7 : 0.9) * rand()), damp = posts.map(() => rand()), rust = posts.map((z) => (fine && EYES.includes(z) ? 0.35 + 0.6 * rand() : 0));
  const color = (base, i, y) => {
    let c = blend(base, SOOT, told ? 0 : wet[i] * 0.5 * (y / TOP) ** 2);
    c = blend(c, RUST, (told ? 0.4 : 1) * rust[i] * (y / TOP) ** 3);
    if (told) return c;
    c = blend(c, DIRT, (1 - y / 0.34) * (0.55 + 0.35 * damp[i]));
    return blend(c, MOSS, moss * (damp[i] * 1.7 - 0.3) * (1 - y / 0.7));
  };
  const tell = ([, y, z], top = y) => (told ? [0.48 * max(0, 1 - (END - abs(z)) / EDGE), top] : undefined);
  const rim = {}, worn = blend(bare, 0xffffff, 0.25);
  for (const s of sides) {
    const broken = [-1, 1].map(() => (rand() < (fine ? 0.5 : 0.35) ? 0.03 + 0.09 * rand() : 0.012)), blunt = posts.map(() => (fine ? 0.01 + 0.035 * rand() ** 3 : 0)); // corners and edges knocked off
    const place = (k, i) => { // a corner of face k - 1 and k at post i
      const e = outer(i), next = i === 1 ? -1 : i === last - 1 ? 1 : 0, [x, y] = SIDE[k], cut = k < 3 ? 0 : e ? broken[(e + 1) / 2] : blunt[i];
      return [s * (x + cut * 0.145 - (e ? 0.02 : 0)), y - cut, k === 3 && next ? next * (END - max(0.02, broken[(next + 1) / 2] * 1.2)) : posts[i]];
    };
    const normal = (k, i) => norm([s * FACES[k][0], FACES[k][1], outer(i) * 0.8]);
    const corner = (k, i, t, base) => { const a = place(k, i), b = place(k + 1, i), p = a.map((v, q) => mix(v, b[q], t)); return [p, normal(k, i), color(base, i, p[1]), tell(p)]; };
    if (fine) for (const [from, to] of [[0, posts.indexOf(SLOTS[0][0])], [posts.indexOf(SLOTS[0][1]), posts.indexOf(SLOTS[1][0])], [posts.indexOf(SLOTS[1][1]), last]]) net(g, 'barrier', to - from, 1, (i, j) => corner(0, from + i, j, bare));
    else net(g, 'barrier', last, 1, (i, j) => corner(0, i, j, bare));
    net(g, 'barrier', last, 1, (i, j) => corner(1, i, j, bare));
    if (paint) { // the paint ends in a ragged line above the slope
      const ragged = posts.map(() => (told ? 0 : 0.03 + 0.16 * rand() ** 2));
      if (!told) net(g, 'barrier', last, 1, (i, j) => corner(2, i, j * ragged[i], bare));
      net(g, 'barrier', last, 1, (i, j) => corner(2, i, j ? 1 : ragged[i], outer(i) ? bare : blend(paint, bare, (told ? 0.1 : 0.45) * damp[(i * 3 + j) % posts.length] ** 2)));
    } else net(g, 'barrier', last, 1, (i, j) => corner(2, i, j, bare));
    rim[s] = posts.map((_, i) => { const p = place(3, i); return outer(i) || !fine ? p : [s * (0.09 - blunt[i] * 1.2), TOP, p[2]]; });
    if (fine) net(g, 'barrier', last, 1, (i, j) => [j ? rim[s][i] : place(3, i), norm([s, j ? 1.6 : 0.7, 0]), told ? bare : blend(worn, RUST, rust[i]), told && [0.3, TOP]]);
    if (fine) for (const [a, b] of SLOTS) { // the hollow under the block, dark a hand's breadth in
      const x = s * SIDE[0][0], q = s * 0.1;
      g.casts(false).shade(0.25);
      plate(g, 'concrete', [[q, 0, a], [q, 0.08, a], [q, 0.08, b], [q, 0, b]], [s, 0, 0], SOOT);
      for (const [z, n] of [[a, 1], [b, -1]]) plate(g, 'concrete', [[x, 0, z], [x, 0.08, z], [q, 0.08, z], [q, 0, z]], [0, 0, n], DIRT);
      g.casts(true).shade(footing);
    }
    g.casts(false);
    const on = (k, t, z) => { const [ax, ay] = SIDE[k], [bx, by] = SIDE[k + 1], [nx, ny] = FACES[k]; return [s * (mix(ax, bx, t) + nx * 0.0015), mix(ay, by, t) + ny * 0.0015, z]; }; // just above face k
    for (let i = 0; i < marks && !told; i++) { // where tyres, pegs and pipes rubbed along the slope: dark along the middle, nothing at the rim
      const long = mix(0.25, 1.5, rand() ** 2), from = mix(-END + 0.05, END - 0.05 - long, rand()), at = mix(0.2, 0.85, rand()), rise = (rand() - 0.5) * 0.25, thick = mix(0.03, 0.12, rand()), dark = blend(SOOT, 0x1c1b1b, rand()), strong = 0.4 + 0.6 * rand();
      net(g, 'barrier', 3, 2, (u, v) => {
        const p = on(1, clamp(at + rise * u / 3 + [0, 1, 0.7, 0][u] * thick * (v - 1), 0.02, 0.98), from + [0, 0.3, 0.75, 1][u] * long), under = color(bare, 3, p[1]);
        return [p, [s * FACES[1][0], FACES[1][1], 0], v === 1 && u % 3 ? blend(under, dark, strong) : under];
      });
    }
    if (paint && !told) for (let i = 0; i < marks * 2; i++) { // where the paint flaked off, mostly low down and along the top
      const n = 6 + (rand() * 3 | 0), t = i % 3 ? mix(0.12, 0.35, rand()) : mix(0.75, 0.95, rand()), z = mix(-END + 0.1, END - 0.1, rand()), size = mix(0.008, 0.045, rand() ** 2);
      plate(g, 'barrier', Array.from({ length: n }, (_, q) => { const a = q / n * 2 * PI, r = size * mix(0.35, 1.2, rand()); return on(2, clamp(t + r * sin(a) / 0.55, 0, 0.97), z + r * cos(a) * 1.8); }), [s * FACES[2][0], FACES[2][1], 0], color(bare, 3, mix(0.27, TOP, t)));
    }
    g.casts(true);
  }
  const far = (i) => (sides.length > 1 ? rim[-sides[0]][i] : [-rim[sides[0]][i][0], TOP, posts[i]]);
  net(g, 'barrier', last, 1, (i, j) => [j ? far(i) : rim[sides[0]][i], norm([0, 1, outer(i) * 0.5]), told ? paint ?? bare : blend(blend(paint && fine ? blend(paint, worn, 0.5) : bare, DIRT, 0.25 + 0.4 * damp[i]), RUST, rust[i]), told && [0.1, TOP - 0.04]]);
  for (const e of [-1, 1]) {
    const i = e < 0 ? 0 : last, half = (s) => [...SIDE.slice(0, 3).map(([x, y]) => [s * (x - 0.02), y]), (sides.includes(s) ? rim[s][i] : far(i)).slice(0, 2)], outline = fine ? [...half(1), ...half(-1).reverse()] : [...half(sides[0]), [0, TOP], [0, 0]];
    const key = [[-0.045, 0.16], [0.045, 0.16], [0.035, 0.7], [-0.035, 0.7]], { v, t } = triangulate(outline, fine ? [[...key].reverse()] : []);
    facets(g, 'barrier', v.map(([x, y]) => [x, y, e * END]), v.map(() => [0, 0, e]), v.map((p) => blend(bare, DIRT, told ? 0 : 0.15 + (1 - p[1] / 0.4) * 0.6)), t, told && v.map(([, y]) => [0.1, y]));
    g.casts(false);
    if (fine) { // a groove, with the steel that hooks into the next block standing in one of them
      g.shade(0.3); key.forEach(([x, y], q) => { const [u, w] = key[(q + 1) % 4]; plate(g, 'concrete', [[x, y, e * END], [u, w, e * END], [u, w, e * (END - 0.05)], [x, y, e * (END - 0.05)]], norm([y - w, u - x, 0]), DIRT); });
      plate(g, 'concrete', key.map(([x, y]) => [x, y, e * (END - 0.05)]), [0, 0, e], SOOT);
      g.shade(0.7); if (e > 0) post(g, 0, END - 0.045, END + 0.022, 0.022, 0.2, 0.64, blend(STEEL, RUST, 0.3 + 0.5 * rand()));
    } else if (e > 0) plate(g, 'steel', [[0.12, 0], [0.12, 0.07], [0.62, 0.07], [0.62, 0]].map(([y, z]) => [sides[0] * 0.05, y, END + z]), [sides[0], 0, 0], blend(STEEL, RUST, 0.6));
    g.casts(true).shade(footing);
  }
  if (sides.length < 2) { const s = -sides[0]; plate(g, 'barrier', [[SIDE[0][0], 0, -END], [0.09, TOP, -END], [0.09, TOP, END], [SIDE[0][0], 0, END]].map(([x, y, z]) => [s * x, y, z]), [s, 0.2, 0], bare); }
  if (fine) for (const z of EYES) { // a loop of bent bar, square to spare triangles
    const bar = [[-0.07, TOP - 0.02], [-0.045, TOP + 0.024], [0.045, TOP + 0.024], [0.07, TOP - 0.02]], c = blend(RUST, 0x3a2a20, rand());
    net(g.casts(false), 'rubber', 3, 4, (i, j) => { const a = j % 4 / 2 * PI, [u, y] = bar[i], lean = [-0.8, -0.5, 0.5, 0.8][i], n = [cos(a), sin(a) * (1 - abs(lean) / 2), sin(a) * lean]; return [[n[0] * 0.009, y + n[1] * 0.009, z + u + n[2] * 0.009], n, c]; });
    g.casts(true);
  }
}
/** An upright steel bar, `half` as wide to either side of x, from z0 to z1. */
function post(g, x, z0, z1, half, low, high, color) {
  const p = [[x - half, z0], [x - half, z1], [x + half, z1], [x + half, z0]];
  p.forEach(([u, w], i) => { const [q, v] = p[(i + 1) % 4]; plate(g, 'steel', [[u, low, w], [q, low, v], [q, high, v], [u, high, w]], norm([w - v, 0, q - u]), color); });
  plate(g, 'steel', p.map(([u, w]) => [u, high, w]), [0, 1, 0], color);
}
const footing = (x, y) => 0.55 + y * 1.6; // the ground takes away half of the sky

function addBlocks(g, rand, level) {
  const faded = (c) => blend(blend(c, 0xd5cec2, 0.04 + 0.26 * rand()), DIRT, 0.2 * rand());
  const some = (n, paint, moss, fine = false) => Array.from({ length: n }, (_, k) => record((t) => jersey(t.shade(footing), rand, { // from light to dark
    sides: fine ? [1, -1] : [1], bare: level > 1 ? blend(0xc2c1bd, 0x86847f, (k + rand()) / n) : blend(blend(0xe2e0d9, 0x86837c, (k + rand()) / n), 0xada594, rand() * 0.4), paint: paint && faded(paint), moss: moss * (0.5 + 0.5 * rand()), fine, told: level > 1, marks: fine ? 3 * level : paint ? 2 * level : 0 })));
  const mossy = some(10, null, 1), clean = some(10, null, 0.2), red = some(4, RED, 0.1), white = some(4, WHITE, 0.1);
  const near = { red: some(3, RED, 0.1, true), white: some(3, WHITE, 0.1, true), orange: some(2, ORANGE, 0.1, true), plain: some(2, null, 0.2, true) };
  let left = 0, lot = 0; // the edge was put up from blocks of several lots, some rows of one and some of another
  BARRIERS.forEach((b, i) => {
    if (left-- < 1) { left = 12 + rand() * 40; lot = rand(); } // four sides in turn
    const slip = () => (rand() - 0.5) * 0.02, place = (turn) => mm(Tr(b.x + slip(), 0, b.z + slip()), Ry(b.yaw + (turn ? PI : 0) + slip() * 0.7), Sc(1, 1 - 0.012 * rand(), 1));
    if (b.edge) { // built with the side that shows towards +x
      const across = b.yaw ? b.z : b.x, odd = rand();
      const kind = b.paint ? (i >> 2 & 1 ? red : white) : odd < 0.02 ? red : odd < 0.05 ? white : across < 0 ? mossy : clean, at = b.paint ? rand() : lot * 0.6 + rand() * 0.4 + (rand() < 0.1 ? 0.4 : 0);
      g.in(place(b.yaw ? across < 0 : across > 0), () => kind[clamp(at * kind.length | 0, 0, kind.length - 1)](g));
    } else {
      const kind = near[b.paint];
      g.in(place(i >> 3 & 1), () => kind[(i >> 1) % kind.length](g));
    }
  });
}

const RUBBER = 0x4a4847, DUST = 0x878175, BEAD = 0.2;
/** Three tyres on each other, dark inside. */
function stack(g, rand, seg, paint) {
  const w = TIRE.width, top = 3 * w, level = [0, w + (rand() - 0.5) * 0.014, 2 * w + (rand() - 0.5) * 0.014, top];
  for (let i = 0; i < 3; i++) {
    const y0 = level[i], y1 = level[i + 1], x = (rand() - 0.5) * 0.03, z = (rand() - 0.5) * 0.03, flat = 1 - 0.03 * rand(), R = TIRE.radius - (i === 1 ? 0 : 0.012 * rand());
    const bare = blend(RUBBER, DUST, rand() * 0.35), marks = Array.from({ length: seg }, () => rand() ** 3), color = i === 1 ? (q) => blend(paint, bare, marks[q]) : bare, wall = blend(RUBBER, DUST, 0.15 + 0.4 * rand()), edge = i === 1 ? (q) => blend(wall, color(q), 0.5) : wall;
    const ring = (surface, ...rings) => band(g, surface, seg, ([px, y, pz]) => [x + px * flat, y, z + pz], ...rings);
    g.casts(true).shade((_, y) => 0.35 + 0.65 * clamp(min(y - y0 + (i ? 0 : 0.03), i === 2 ? 1 : y1 - y) / 0.05, 0, 1) * clamp(0.5 + y, 0, 1));
    ring('tread', [R, i ? y0 + 0.028 : 0, 1, 0, color], [R, y1 - 0.028, 1, 0, color]);
    ring('rubber', [R, y1 - 0.028, 0.9, 0.44, edge], [0.262, y1, 0.25, 0.97, wall]);
    if (i) { g.casts(false); ring('rubber', [R, y0 + 0.028, 0.9, -0.44, edge], [0.262, y0, 0.25, -0.97, wall]); }
    if (i < 2) continue;
    g.casts(true);
    ring('rubber', [0.262, y1, 0, 1, wall], [BEAD, y1 - 0.016, -0.35, 0.94, blend(wall, DUST, 0.4)]);
    g.shade((_, y) => (y - top + 0.2) * 2.5);
    ring('rubber', [BEAD, y1 - 0.016, -1, 0, blend(RUBBER, HOLLOW, 0.4)], [BEAD + 0.01, top - 0.27, -1, 0, HOLLOW]);
    ring('rubber', [BEAD + 0.01, top - 0.27, 0, 1, HOLLOW], [0, top - 0.27, 0, 1, HOLLOW]);
  }
}

/** A board on two posts in the topmost tyre. It faces +z; way: 1 when its arrows point to the right of who looks at it, -1 to the left. */
function board(g, rand, way) {
  const w = 0.36, low = 0.66, high = 1.14, face = (surface, color, z, n, ...ps) => plate(g, surface, ps.map(([x, y]) => [x, y, z]), [0, 0, n], color), sheet = [[-w, low], [w, low], [w, high], [-w, high]];
  g.shade(1).casts(true); face('satin', blend(0xf0eee6, DIRT, 0.15 * rand()), 0.075, 1, ...sheet); face('steel', STEEL, 0.07, -1, ...sheet);
  g.casts(false); // an arrow is two slanted bars
  for (const x of [-0.24, -0.02, 0.2]) for (const s of [-1, 1]) face('satin', blend(RED, 0xb8a090, 0.25 * rand()), 0.078, 1, ...[[x - 0.06, s], [x + 0.05, s], [x + 0.15, 0], [x + 0.04, 0]].map(([u, v]) => [way * u, (low + high) / 2 + v * 0.19]));
  for (const x of [-0.13, 0.13]) post(g, x, 0.025, 0.065, 0.02, 0.32, high - 0.04, blend(STEEL, RUST, 0.4 * rand()));
}

function addTyres(g, rand, fine) {
  const seg = [8, 11, 18][fine], runs = [];
  const old = (color) => blend(color, DUST, 0.35 * rand()), some = (n, seg, color) => Array.from({ length: n }, () => record((t) => stack(t, rand, seg, old(color)))), any = (list) => list[rand() * list.length | 0];
  const red = some(4, seg, 0xb8453a), white = some(4, seg, 0xe4decf), free = some(3, seg * 2, 0xe4decf);
  STACKS.forEach((s, k) => {
    const last = STACKS[k - 1];
    if (s.wall) { if (!last?.wall || hypot(s.x - last.x, s.z - last.z) > 0.8) runs.push([]); runs.at(-1).push(s); }
    g.in(mm(Tr(s.x, s.y, s.z), Ry(fine ? rand() * 6 : (rand() * 8 | 0) * PI / 4)), () => any(!s.wall ? free : k / 5 & 1 ? white : red)(g));
  });
  for (const run of runs) { // a strap holds each wall together, and boards on top show the way round the corner
    const n = run.length, last = n - 1, ways = run.map((_, i) => { const a = run[max(0, i - 1)], b = run[min(last, i + 1)]; return norm([b.x - a.x, 0, b.z - a.z]); });
    /** Where the strap lies on stack i, `turn` half turns from the side on the right. */
    const at = (i, turn) => { const [x, , z] = ways[i], c = cos(turn * PI), s = sin(turn * PI); return [run[i], [x * s + z * c, 0, z * s - x * c]]; }, ends = [0.25, 0.5, 0.75];
    const loop = [...run.map((_, i) => at(i, 0)), ...ends.map((q) => at(last, q)), ...run.map((_, i) => at(last - i, 1)), ...ends.map((q) => at(0, 1 + q))];
    g.casts(false).shade(0.8);
    net(g, 'cloth', loop.length, 1, (i, j) => { const [s, o] = loop[i % loop.length], r = TIRE.radius + 0.022; return [[s.x + o[0] * r, s.y + TIRE.width * 2.5 + (j - 0.5) * 0.038, s.z + o[2] * r], o, STRAP]; });
    const inner = sign(ways[0][2] * ways[last][0] - ways[0][0] * ways[last][2]); // 1 when the wall bends to the left
    for (const q of n > 14 ? [0.3, 0.7] : [0.5]) { const i = round(q * last), [x, , z] = ways[i]; g.in(mm(Tr(run[i].x, run[i].y, run[i].z), Ry(atan2(z * inner, -x * inner))), () => board(g, rand, -inner)); }
  }
}

export function addBarriers(g, { fine }) {
  const rand = rng(3);
  g.casts(true).shade(footing);
  addBlocks(g, rand, fine);
  addTyres(g, rand, fine);
  g.casts(false).shade(1);
}
