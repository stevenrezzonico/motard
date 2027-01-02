// The trees and bushes between the lot and the warehouses: leaves on cards, in clumps round the ends of the limbs. A few of each kind are built, then set out turned, stretched and lit anew.
import { Ry, Sc, Tr, add, cross, dim, dot, mix, mm, mul, norm, sub } from './builder.js';
import { PIECES } from './detail/leaves.js';
import { SUN, mat } from './look.js';
import { N, rng } from './noise.js';
import { addGrass, addTree as grow } from './photo/tree.js';
import { STANDS, STAND_LENGTH } from './stands.js';
import { LOT } from './world.js';

const { sin, cos, PI, abs, sqrt, exp, min, max, hypot, round } = Math, UP = [0, 1, 0];

// tall: metres, young and old. foot: where the crown begins, wide: its radius, both as shares of the height. clumps: how many of them make the crown, big: their radius as a share of the crown's.
// rise: how steeply the limbs climb. stems: more than one trunk. hang: the twigs point down. turns: the first leaves are yellow. wood: bark and colour of the trunk's foot and of the rest.
const KINDS = {
  birch: { tall: [6, 17], foot: 0.2, wide: 0.19, clumps: 17, big: 0.44, rise: 1.1, hang: true, turns: true, leaf: 'birch', greens: [0x8fac5c, 0x7e9e54, 0x9dae5a], wood: [0.05, 'bark', 0x6b645c, 'birchBark', 0xe4dfd5] },
  alder: { tall: [5, 12], foot: 0.14, wide: 0.25, clumps: 16, big: 0.42, rise: 0.6, leaf: 'broad', greens: [0x688c4e, 0x5d814a, 0x769552], wood: [0.1, 'bark', 0x857c72, 'bark', 0x9c9287] },
  rowan: { tall: [3.5, 7], foot: 0.24, wide: 0.36, clumps: 12, big: 0.45, stems: 3, turns: true, leaf: 'broad', greens: [0x7d9c50, 0x8ca250], wood: [0.1, 'bark', 0xa09a92, 'bark', 0xb0aaa2], berries: true },
  pine: { tall: [8, 17], foot: 0.52, wide: 0.19, clumps: 13, big: 0.46, rise: 0.2, leaf: 'pine', greens: [0x718f66, 0x678969], wood: [0.3, 'bark', 0x94867a, 'bark', 0xdca57c] },
  spruce: { tall: [4, 16], wide: 0.2, greens: [0x68835b, 0x5f7b57, 0x748a5c], wood: [0.1, 'bark', 0x857a6e, 'bark', 0x8f8276] },
  willow: { tall: [1.3, 3.4], foot: 0, wide: 0.65, clumps: 7, big: 0.5, stems: 3, turns: true, leaf: 'broad', greens: [0x93a578, 0x819a5e, 0xa2ad6a], wood: [0.1, 'bark', 0x8d8577, 'bark', 0x8d8577] },
};
const YELLOW = 0xaaa651, RED = 0xc8401f;

/** How much of a ball is in the way from p towards d, in units of its radius; p is seen from its middle. */
function through(p, d) {
  const a = dot(d, d), b = dot(p, d), root = b * b - a * (dot(p, p) - 1);
  return root > 0 ? max(0, (sqrt(root) - b) / sqrt(a)) : 0;
}
/** The light that comes through the crown (p in units of its size) and through the clump (q) from a direction. */
const light = (p, q, toCrown, toClump) => exp(-0.55 * through(p, toCrown) - 0.45 * through(q, toClump));
/** Which side of a card is its front: the one towards the lot, where everybody is. The shader turns the light round on the other. */
const towardsLot = (face) => (face[0] > 0 ? mul(face, -1) : face);
/** The normal n of a card's corner, bent until it is in front of the card: two corners on different sides would light its halves apart. */
const inFront = (n, face) => { const front = dot(n, face); return front < 0.35 ? add(n, mul(face, 0.35 - front)) : n; };
/** A place in one of the pieces of the sheet, 0 to 1 across it, short of its rim. */
export const uv = ([x, y, w, d], a, b) => [(x + 5 + a * (w - 10)) / N, (y + 5 + b * (d - 10)) / N];

/** Adds a trunk or a limb through the points, thinning from r0 to r1. */
function wood({ ps, ns, ts, is }, points, r0, r1, sides, piece) {
  const n = points.length - 1, axis = norm(sub(points[n], points[0])), a = norm(cross(axis, abs(axis[1]) > 0.9 ? [1, 0, 0] : UP)), b = cross(a, axis);
  points.forEach((p, i) => {
    for (let k = 0; k <= sides; k++) {
      const t = k / sides * PI * 2, out = add(mul(a, cos(t)), mul(b, sin(t))), at = ps.length;
      ps.push(add(p, mul(out, mix(r0, r1, i / n)))); ns.push(out); ts.push(uv(PIECES[piece], i & 1, k / sides));
      if (i && k) is.push(at, at - 1, at - sides - 2, at, at - sides - 2, at - sides - 1);
    }
  });
}

/**
 * One tree: leaves, a list of cards from the side of the lot to the far side, so that the near ones hide the others before those cost anything; wood: [shape, colour, how much sky it sees, whether it is thick enough to throw a shadow].
 * A card: points, normals, uvs and triangles; p, q: its place in the crown and in the clump, for light(); open: the sky's light there; odd: a random number for its colour.
 */
function createTree(kind, rand, fine) {
  const { foot, wide, clumps, big, rise, stems = 1, hang, leaf, wood: [low, lowBark, lowColor, bark, color], berries } = kind, some = (a, b) => a + (b - a) * rand();
  const tall = (kind.tall[0] + kind.tall[1]) / 2, R = wide * tall, cards = [], trunk = { ps: [], ns: [], ts: [], is: [] }, base = { ps: [], ns: [], ts: [], is: [] }, limbs = { ps: [], ns: [], ts: [], is: [] };
  const lean = leaf ? 0.06 * tall : 0, leanX = some(-lean, lean), leanZ = some(-lean, lean), spine = (y) => { const s = y / tall; return [leanX * s * s + sin(s * 6 + leanX) * lean * 0.2, y, leanZ * s * s + cos(s * 5) * lean * 0.2]; };
  const middle = leaf ? [leanX * 0.4, tall * (foot + (1 - foot) * 0.48), leanZ * 0.4] : [0, tall * 0.4, 0], size = [R * 1.05, tall * (leaf ? (1 - foot) * 0.55 : 0.6), R * 1.05], within = (v) => [v[0] / size[0], v[1] / size[1], v[2] / size[2]], up = within(UP);

  /** A card round `at`, facing along `face`; u and v lead from its middle to its edges, c is the middle of its clump and r its radius. */
  function card(piece, at, face, u, v, c, r, more) {
    const ps = [], ns = [], ts = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = add(at, add(mul(u, a), mul(v, b))), n = add(add(norm(sub(p, c)), norm(within(sub(p, middle)))), mul(face, 0.4));
      ps.push(p); ns.push(inFront(n, face));
      ts.push(uv(PIECES[piece], a / 2 + 0.5, b / 2 + 0.5));
    }
    const p = within(sub(at, middle)), q = mul(sub(at, c), 1 / r);
    cards.push([at[0], [{ ps, ns, ts, is: [0, 1, 2, 0, 2, 3], p, q, open: light(p, q, up, UP), odd: rand(), ...more }]]);
  }

  if (leaf) for (let i = 0, n = fine ? clumps : round(clumps * 0.52); i < n; i++) {
    const s = (i + rand()) / n, belly = s < 0.35 ? 0.6 + 0.4 * sin(s / 0.35 * PI / 2) : ((1 - s) / 0.65) ** 0.6, turn = i * 2.4 + some(-0.6, 0.6), far = R * belly * some(0.4, 0.95), r = R * big * mix(0.65, 1, belly) * some(0.75, 1.25) * (fine ? 1 : 1.3);
    const y = tall * mix(foot, 0.95, s), on = spine(y), c = [on[0] + cos(turn) * far, max(y, r * 0.6), on[2] + sin(turn) * far];
    if (stems === 1 && fine && i % 2) wood(limbs, [spine(max(foot * tall * 0.8, y - far * rise)), c], 0.004 * tall + 0.01, 0.01, 3, bark);
    for (let k = 0, each = [4, 6][fine]; k < each; k++) {
      const high = 1 - (k + rand()) / each * 1.8, a = k * 2.4 + turn, flat = sqrt(1 - high * high), out = [cos(a) * flat, high, sin(a) * flat];
      if (fine && out[0] > 0.6) continue; // behind its own clump, seen from the lot
      const at = add(c, mul(out, r * some(0.35, 0.9)));
      const face = towardsLot(norm(add(out, [some(-0.9, 0.9), some(-0.5, 0.7), some(-0.9, 0.9)]))), long = r * some(0.65, 1) * (fine ? 1 : 1.25), side = norm(cross(UP, face)), down = cross(side, face), t = hang ? some(-0.3, 0.3) : rand() * 6.3;
      const v = mul(add(mul(side, -sin(t)), mul(down, cos(t))), long * (hang ? 1.2 : 1));
      card(leaf, hang ? add(at, mul(v, 0.3)) : at, face, mul(add(mul(side, cos(t)), mul(down, sin(t))), long), v, c, r, { casts: !fine || k % 2 === 0 });
    }
    if (berries && fine) for (let k = 0; k < 3; k++) {
      const face = norm([some(-1, 0.4), some(-0.3, 0.5), some(-1, 1)]), side = norm(cross(UP, face));
      card('broad', add(c, mul(face, r * 0.85)), face, mul(side, 0.15), mul(cross(side, face), 0.15), c, r, { color: RED });
    }
  } else for (let i = 0, n = [48, 160][fine]; i < n; i++) { // a spruce: branches all round, longer and closer together towards the ground, each turned a little about itself
    const s = 1 - (1 - (i + rand()) / n) ** (fine ? 0.62 : 0.8), turn = i * 2.4 + some(-0.3, 0.3), out = [cos(turn), 0, sin(turn)], far = R * (1 - s) * some(0.8, 1.15) + (fine ? 0.2 : 0.5), long = min(far, R * (fine ? 0.7 : 0.9) * (1 - s * 0.5)), drop = mix(0.55, -1.2, s ** 3) + some(-0.15, 0.15);
    const along = norm([out[0], -drop, out[2]]), side = [-out[2], 0, out[0]], over = cross(side, along), t = some(-1, 1), wing = mul(add(mul(side, cos(t)), mul(over, sin(t))), long * (fine ? 0.45 : 0.6)), face = towardsLot(norm(cross(along, wing)));
    const part = (a, dark, is) => {
      const at = add([out[0] * (far - long), tall * mix(0.07, 0.995, s) - (far - long) * drop, out[2] * (far - long)], mul(along, a * long)), p = within(sub(at, middle));
      return { ps: [sub(at, wing), add(at, wing)], ns: [-1, 1].map((b) => inFront(add(norm(add(out, [0, 0.6, 0])), mul(wing, b * 0.5 / long)), face)), ts: [0, 1].map((b) => uv(PIECES.spruce, a, b)), is, p, q: mul(out, a * 0.8), open: mix(0.1, 1, a), odd: rand(), dark, casts: !fine || i % 2 === 0 };
    };
    cards.push([out[0] * far, [part(0, 0.7, []), part(1, 1, [-2, -1, 1, -2, 1, 0])]]);
  }

  const thick = 0.011 * tall + 0.03, top = leaf ? 0.92 : 0.98;
  if (stems === 1) {
    if (fine) {
      wood(base, [0, low].map((s) => spine(tall * s)), thick * 1.25, thick * (1 - 0.8 * low), 6, lowBark);
      base.ps.slice(7).forEach((p, k) => { p[1] += (k % 2 - 0.5) * tall * low * 0.12; }); // a ragged edge between the two barks
    }
    wood(trunk, (fine ? [0, 1 / 3, 2 / 3, 1] : [0, 1]).map((s) => spine(tall * mix(fine ? low * 0.85 : 0, top, s))), thick * (1 - 0.8 * low), thick * (leaf ? 0.2 : 0.08), fine ? 6 : 4, bark);
  } else if (fine) for (let i = 0; i < stems; i++) {
    const a = i * PI * 2 / stems + 1, x = cos(a) * R, z = sin(a) * R;
    wood(trunk, [[x * 0.1, 0, z * 0.1], [x * 0.2, tall * 0.35, z * 0.2], [x * 0.5, tall * some(0.6, 0.8), z * 0.5]], thick * 0.8, thick * 0.3, 4, bark);
  }
  return { tall, within, leaves: cards.sort((a, b) => a[0] - b[0]).flatMap((c) => c[1]), wood: [[base, lowColor, 0.7, stems === 1], [trunk, color, 0.7, stems === 1], [limbs, dim(color, 0.6), 0.4, false]] };
}

/** In groups of all ages. In each side's own space the lot ends at x = LOT and z runs along it. */
export function addTrees(g, { fine }) {
  const rand = rng(23), some = (a, b) => a + (b - a) * rand(), pick = (list) => list[rand() * list.length | 0];
  const trees = fine < 2 && Object.fromEntries(Object.entries(KINDS).map(([name, kind], i) => { const own = rng(i); return [name, [0, 1].map(() => createTree(kind, own, fine))]; }));

  /** sun: the way to it in the space of the side. Only a tree whose shadow reaches the lot throws one: near the bike the casters are drawn again for every picture; the finest profile can afford all. The others have no shadow inside either, so their colours are darker there. */
  function plant({ x, z, name, tall }, sun) {
    const tree = pick(trees[name]), yaw = some(-0.6, 0.6), flip = rand() < 0.5 ? -1 : 1, wide = tall / tree.tall * some(0.85, 1.2), green = pick(KINDS[name].greens), yellow = KINDS[name].turns ? (rand() < 0.25 ? 0.2 : 0.03) : 0, reaches = fine > 1 || x - LOT < sun[0] / sun[1] * tall, { surface } = mat(name === 'spruce' || name === 'pine' ? 'bark' : 'leaves'); // needles let no light through
    const toClump = [cos(yaw) * sun[0] - sin(yaw) * sun[2], sun[1], (sin(yaw) * sun[0] + cos(yaw) * sun[2]) * flip], toCrown = tree.within(toClump);
    g.in(mm(Tr(x, 0, z), Ry(yaw), Sc(wide, tall / tree.tall, wide * flip)), () => {
      for (const { ps, ns, ts, is, p, q, open, odd, casts, dark = 1, color } of tree.leaves) {
        const by = dark * mix(reaches ? 0.72 : 0.52, 1.1, light(p, q, toCrown, toClump)) * (0.85 + (odd * 7 % 1) * 0.25);
        g.casts(casts && reaches).shade(mix(0.5, 1, open)).set({ surface, color: dim(color ?? (odd < yellow ? YELLOW : green), min(1, by)) }).emit(ps, ns, ts, is);
      }
      for (const [{ ps, ns, ts, is }, color, open, casts] of tree.wood) g.casts(casts && reaches).shade(open).set(mat('bark', color)).emit(ps, ns, ts, is);
    });
  }

  /** Shoots and weeds at the foot of things: the upper half of a clump of leaves, upright on the ground. */
  function weeds(x, z) {
    const a = some(-1, 1), tall = some(0.35, 1), long = some(0.6, 1.4), n = [-cos(a), 1.5, sin(a)], green = pick([0x7f8f4c, 0x6d8445, 0x94965a, 0xa39a5c]);
    const at = (s, y) => [x + sin(a) * long * s, y, z + cos(a) * long * s], half = (b) => [0, 1].map((s) => uv(PIECES.broad, s, b));
    g.casts(false).shade(0.3).set(mat('leaves', dim(green, 0.5))).emit([at(-1, -0.05), at(1, -0.05)], [n, n], half(0.5), []);
    g.shade(0.95).set(mat('leaves', green)).emit([at(-1, tall), at(1, tall)], [n, n], half(0), [-2, -1, 1, -2, 1, 0]);
  }

  const sides = STANDS.map((stand) => { // all places first, so that they are the same in every profile
    const spots = [], free = (x, z, apart) => x > LOT + 8.5 && x < LOT + 32 && !(stand !== null && abs(z - stand) < STAND_LENGTH / 2 + 5) && !spots.some((s) => hypot(s.x - x, s.z - z) < apart);
    for (let z = -LOT - 24; z < LOT + 6; z += some(12, 31)) {
      const n = 1 + rand() ** 2 * 6 | 0, x = LOT + 10 + rand() ** 1.5 * 17, main = pick(['birch', 'birch', 'birch', 'alder', 'spruce', 'pine', 'pine', 'rowan']), wide = 2.6 * sqrt(n);
      for (let i = 0; i <= n; i++) {
        const name = i === n ? 'willow' : rand() < 0.65 ? main : pick(['birch', 'birch', 'alder', 'rowan', 'spruce']), spot = { x: x + some(-wide, wide), z: z + some(-wide, wide) * 1.3, name, tall: some(...KINDS[name].tall) };
        if (free(spot.x, spot.z, name === 'willow' ? 1.5 : 2.4)) spots.push(spot);
      }
    }
    return spots.sort((a, b) => a.x - b.x);
  });
  if (fine > 1) {
    sides.forEach((spots, k) => g.in(Ry(k * PI / 2), () => {
      for (const { x, z, name, tall } of spots) {
        g.in(Tr(x, 0, z), () => grow(g, name, tall, rand));
        for (let i = 5; i--;) g.in(Tr(x + some(-1.6, 1.2) * (i < 2 ? 0.2 : 1), 0, z + some(-1.8, 1.8) * (i < 2 ? 0.2 : 1)), () => addGrass(g, dim(pick([0xa39a5c, 0xb3a266, 0x8f9450, 0x7f8f4c]), some(0.8, 1.1)), ...(i % 2 ? [0.5, some(0.5, 1)] : [some(0.6, 1.1), some(0.25, 0.45)]), rand));
      }
    }));
    return;
  }
  sides.forEach((spots, k) => g.in(Ry(k * PI / 2), () => {
    const c = cos(k * PI / 2), s = sin(k * PI / 2), sun = [c * SUN.x - s * SUN.z, SUN.y, s * SUN.x + c * SUN.z];
    for (const spot of spots) {
      plant(spot, sun);
      for (let i = fine ? 3 : 1; i--;) weeds(spot.x + some(-1.6, 1), spot.z + some(-1.8, 1.8));
    }
  }));
}
