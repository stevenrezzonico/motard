// What stands along the edge of the lot: the fence, the light masts and two grandstands. None of it can be reached, and nobody sees it from behind.
import { Builder, Rx, Ry, Rz, Sc, Tr, aim, blend, clamp, cross, dim, len, mix, mm, mul, norm, sub } from './builder.js';
import { strokes, widths } from './livery.js';
import { mat } from './look.js';
import { rng } from './noise.js';
import { WIDER } from './map.js';
import { LOT } from './world.js';

const { PI, abs, cos, sin } = Math;
/** Per side of the lot, the middle of its grandstand: beside the start of the track, and beside the pads for drifting. A larger lot has none. */
export const STANDS = WIDER > 1 ? [null, null, null, null] : [-75, null, null, -30], STAND_LENGTH = 48;
const HALF = STAND_LENGTH / 2;

const ZINC = mat('steel', 0xaab0b2), WIRE = mat('wire', 0xb4babd), FRAME = mat('wall', 0x56636a), PANEL = mat('wall', 0xd4d6d2), DARK = mat('wall', 0x2b3033), CONCRETE = mat('concrete', 0xc6c8c6);
const GLASS = mat('paint', 0x182024), LAMP = mat('paint', 0x9ba4a7), YELLOW = mat('wall', 0xc9a227);
const mats = (surface, ...colors) => colors.map((color) => mat(surface, color));
const RED = mats('cone', 0x8c2b20, 0x9a382b, 0xa5493c, 0xb05c50), BLUE = mats('cone', 0x2a4c6e, 0x385d7e, 0x4a6f8d, 0x628199), WHITE = mats('cone', 0xb9b8ae, 0xc4c3ba, 0xcccbc4, 0xd3d2cd); // seats, from new to faded
const RUST = 0x5b3220, TRODDEN = mat('concrete', 0x9a937f), WINDOW = mat('glass', 0x59636b), weathered = new Map();
/** Of four seats from new to faded twenty: each was out in the sun and dirt as long as no other. */
const aged = (seats) => weathered.get(seats) ?? weathered.set(seats, seats.flatMap(({ color }) => [[1, 0], [0.9, 0.06], [1.06, 0.1], [0.96, 0.2], [0.8, 0.12]].map(([k, grey]) => mat('cone', blend(dim(color, k), 0x8f8a80, grey))))).get(seats);
const CLOTHS = mats('flag', 0x9c5a50, 0x5b7690, 0xb39f66, 0xc4c3bb, 0x5a7463, 0xb07e58), NET = mat('flag', 0x35493e);

/** A box along z from 0 to 1, open at both ends or closed, as emit() takes it. */
const [OPEN, CLOSED] = [4, 6].map((faces) => {
  const ps = [], ns = [], is = [];
  [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].slice(0, faces).forEach((n, i) => {
    const u = [n[1], n[2], n[0]], v = cross(n, u);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ps.push(n.map((x, k) => (x + a * u[k] + b * v[k] + (k === 2)) / 2)); ns.push(n); }
    is.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  return [ps, ns, ps.map(() => [0, 0]), is];
});
/** The same for round ones with 3 to 6 sides. */
const ROUND = [3, 4, 5, 6].map((n) => {
  const ns = Array.from({ length: 2 * n }, (_, i) => [cos((i >> 1) / n * 2 * PI), sin((i >> 1) / n * 2 * PI), 0]);
  return [ns.map(([x, y], i) => [x / 2, y / 2, i & 1]), ns, ns.map(() => [0, 0]), Array.from({ length: n }, (_, i) => [0, 2, 3, 0, 3, 1].map((k) => (i * 2 + k) % (2 * n))).flat()];
});
/** A bar from a to b. One that lies in a plane of equal z is `w` wide along z; one along z is `w` wide along x. */
const beam = (g, a, b, w, h = w, shape = OPEN) => { const d = sub(b, a); return g.in(mm(aim(a, d), Sc(w, h, len(d))), () => g.emit(...shape)); };
const box = (g, [x0, x1], [y0, y1], [z0, z1]) => beam(g, [(x0 + x1) / 2, (y0 + y1) / 2, z0], [(x0 + x1) / 2, (y0 + y1) / 2, z1], x1 - x0, y1 - y0, CLOSED);
const pipe = (g, a, b, r, seg = 5) => beam(g, a, b, 2 * r, 2 * r, ROUND[seg - 3]);
const mid = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
/** One face, seen with a, b, c, d running anticlockwise. */
const face = (g, ps, uvs = [[0, 0], [0, 0], [0, 0], [0, 0]]) => { const n = norm(cross(sub(ps[1], ps[0]), sub(ps[3], ps[0]))); g.emit(ps, [n, n, n, n], uvs, [0, 1, 2, 0, 2, 3]); };

/** The fence of side k, in bays of 4 m; gate: where its two posts stand. */
function addFence(g, rand, fine, k) {
  const X = LOT + 1.3, bays = 80 * WIDER, step = 2 * X / bays, seg = fine ? 6 : 3, gate = [[27.7, 38.3], null, [-68.5, -64.5], null][k], net = [[37, 45], [19, 26], null, [62, 70]][k], some = rng(47 + k); // cloths hang at the same places in every profile
  const mesh = (a, b, y0, y1, bulge = 0) => { // chain link between two posts, given as [foot, top]
    const at = (u, v) => { const y = mix(y0, y1, v) / 2.3; return [mix(mix(a[0][0], a[1][0], y), mix(b[0][0], b[1][0], y), u) + bulge * sin(PI * u) * sin(PI * v * 0.8), y * 2.3, mix(mix(a[0][2], a[1][2], y), mix(b[0][2], b[1][2], y), u)]; };
    const wide = Math.round((b[0][2] - a[0][2]) / 0.0707) / 96, high = Math.round((y1 - y0) / 0.0707) / 96;
    if (bulge) g.set(WIRE).surf(8, 5, at, { uv: (u, v) => [u * wide, v * high] }); else face(g.set(WIRE), [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], [[0, 0], [wide, 0], [wide, high], [0, high]]);
    return at;
  };
  g.casts(fine > 1);
  let last, places = Array.from({ length: bays + 1 }, (_, i) => i * step - X);
  if (gate) places = [...places.filter((z) => z < gate[0] - 0.5), ...gate, ...places.filter((z) => z > gate[1] + 0.5)]; // the first is where the road from horizon.js ends
  places.forEach((z, i) => {
    const strong = gate?.includes(z), end = !i || i === places.length - 1, firm = end || strong || !fine, hit = !firm && rand() < 0.05, lean = firm ? 0 : hit ? 0.25 : (rand() - 0.5) * 0.05;
    const post = [[X, 0, z], [X + lean, 2.3, z + (firm ? 0 : (rand() - 0.5) * 0.04)]], [foot, top] = post;
    g.set(ZINC);
    if (fine > 1) g.dirt(RUST, (_, y) => (0.5 - y * 2.2) * (1 + sin(z * 7.3)));
    if (i < places.length - 1) {
      pipe(g, foot, fine > 1 ? mid(foot, top, 0.25) : top, strong ? 0.055 : 0.032, seg);
      if (fine > 1) pipe(g, mid(foot, top, 0.25), top, strong ? 0.055 : 0.032, seg);
      if (fine) g.in(mm(Tr(...top), Rx(-PI / 2)), () => g.lathe([[strong ? 0.066 : 0.042, -0.02], [0, 0.03]], 6)); // its cap
    }
    if (fine && i % 10 === 0) for (const s of [-1, 1]) if (abs(z + s * step) <= X) pipe(g, [X + 0.04, 1.75, z], [X + 0.04, 0.05, z + s * 1.6], 0.022, 4); // props
    if (fine > 1) g.dirt();
    if (strong && z === gate[1]) {
      const middle = (gate[0] + z) / 2, wide = middle - gate[0] - 0.09;
      [[last, 1, 0], [post, -1, k ? -0.16 : 0]].forEach(([[at], s, ajar]) => g.in(mm(Tr(...at), Ry(s * ajar)), () => {
        const [a, b, c, d, e, f] = [[0.08, 0.12], [wide, 0.12], [wide, 2.15], [0.08, 2.15], [wide / 2, 0.12], [wide / 2, 2.15]].map(([z, y]) => [0, y, s * z]);
        g.set(ZINC); [[a, b], [b, c], [c, d], [d, a], ...(wide > 3 ? [[e, f], [a, f], [f, b]] : [[a, c]])].forEach(([p, q]) => pipe(g, p, q, 0.024, seg));
        mesh(...(s > 0 ? [[a, d], [b, c]] : [[b, c], [a, d]]), 0.14, 2.13);
      }));
      g.set(DARK); box(g, [X - 0.05, X + 0.05], [1.05, 1.17], [middle - 0.05, middle + 0.05]);
    } else if (last) {
      const at = mesh(last, post, 0.09, 2.24, hit && rand() < 0.7 ? 0.22 : 0), hung = net && i >= net[0] && i <= net[1];
      if (fine) { g.set(ZINC); for (const u of hit ? [0, 0.5] : [0]) pipe(g, at(u, 1), at(hit ? u + 0.5 : 1, 1), 0.018, 4); }
      const wide = some(), color = some(), wave = some() * 6, from = some() * 0.2;
      if (hung || (wide < 0.13 && (STANDS[k] === null || abs(z - STANDS[k]) > HALF + 4))) { // cloth, tied to the wire at its upper edge
        const [u0, u1, v0, v1] = hung ? [0.01, 0.99, 0.02, 0.97] : [0.05 + from, 0.5 + from + wide * 2, 0.42, 0.84];
        const cloth = (u, v) => { const [x, y, z] = at(mix(u0, u1, u), mix(v0, v1, v)); return [x - 0.06 - 0.03 * sin(u * 23 + wave + v * 4) * (1.2 - v), y - 0.04 * abs(sin(u * PI * 4)) * v, z]; };
        g.set(hung ? NET : CLOTHS[color * CLOTHS.length | 0]).surf(fine ? 14 : 2, fine ? 2 : 1, cloth, { uv: (u, v) => [0.12 * (1 - v), (u * 23 + wave + v * 4) / 40] });
        if (k % 3 && !hung) { g.casts(true); face(g, [cloth(1, 0), cloth(0, 0), cloth(0, 1), cloth(1, 1)]); g.casts(fine > 1); } // its back is in the sun and throws the shadow. Not the long net's: it would hide the bike from a camera outside the fence
      }
    }
    last = post;
  });
  g.casts(false).set(ZINC);
  if (!fine) for (const [a, b] of gate ? [[-X, gate[0]], [gate[1], X]] : [[-X, X]]) beam(g, [X, 2.26, a], [X, 2.26, b], 0.04);
}

/** A light mast; the lamps look along +z. */
function addMast(g, rand, fine, horns) {
  g.set(CONCRETE); box(g, [-0.5, 0.5], [0, 0.22], [-0.5, 0.5]);
  if (fine > 1) g.dirt(RUST, (x, y, z) => 0.75 - y * 0.5 + 0.35 * sin(x * 31 + z * 23) - (y > 2 ? 9 : 0) + (abs(y - 7.6) < 0.2 ? 15 : 0));
  g.set(ZINC).casts(true);
  for (const [y0, y1, ...r] of fine > 1 ? [[0.2, 1, 0.19, 0.186], [1, 7.8, 0.186, 0.155], [7.6, 7.95, 0.14, 0.138], [7.95, 15.4, 0.138, 0.1]] : [[0.2, 7.8, 0.19, 0.155], [7.6, 15.4, 0.14, 0.1]]) g.tube([[0, y0, 0], [0, y1, 0]], r, { seg: fine ? 12 : 6, caps: false });
  g.casts(false);
  for (const y of [14.5, 15.2]) {
    g.set(ZINC); beam(g, [-1.5, y, 0.12], [1.5, y, 0.12], 0.09, 0.09, CLOSED);
    for (const x of [-1.15, -0.4, 0.4, 1.15]) g.in(mm(Tr(x, y, 0.36), Ry((rand() - 0.5) * 0.5 + x * 0.2), Rx(0.42 + rand() * 0.2)), () => {
      g.set(FRAME).casts(true); beam(g, [0, 0, -0.1], [0, 0, 0.12], 0.6, 0.46, CLOSED); g.casts(false);
      g.set(LAMP); face(g, [[-0.26, -0.19, 0.17], [0.26, -0.19, 0.17], [0.26, 0.19, 0.17], [-0.26, 0.19, 0.17]]);
      if (!fine) return;
      g.set(DARK); beam(g, [0, -0.02, -0.26], [0, -0.02, -0.1], 0.34, 0.28, CLOSED);
      beam(g, [0, -0.3, -0.24], [0, 0, -0.24], 0.5, 0.05);
    });
  }
  if (!fine) return;
  box(g.set(ZINC), [-0.3, 0.3], [0.22, 0.25], [-0.3, 0.3]);
  if (fine > 1) {
    for (let k = 0; k < 8; k++) g.in(Ry(k * PI / 4), () => box(g, [0.17, 0.27], [0.25, 0.5], [-0.006, 0.006])); // plates at the foot
    beam(g.set(ZINC), [-0.9, 14.5, 0.1], [0, 13.6, 0.1], 0.05); beam(g, [0.9, 14.5, 0.1], [0, 13.6, 0.1], 0.05); pipe(g, [0, 15.4, 0], [0, 16.6, 0], 0.012, 4);
    g.dirt();
  }
  g.in(mm(Tr(0, 7.6, 0), Rx(-PI / 2)), () => g.lathe([[0.17, -0.12], [0.17, 0.02], [0.14, 0.03]], 12)); // where the two halves join
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; beam(g, [s * 0.1, 3 + i * 0.43, 0], [s * 0.3, 3 + i * 0.43, 0], 0.022); } // rungs to climb by
  g.set(PANEL); box(g, [-0.17, 0.17], [1.15, 1.75], [0.17, 0.37]);
  g.set(DARK); pipe(g, [0.05, 1.75, 0.2], [0.05, 14.4, 0.14], 0.02, 4);
  if (horns) for (const s of [-1, 1]) g.in(mm(Tr(s * 0.3, 6.1, 0.15), Ry(s * 0.7), Rx(0.2)), () => g.set(PANEL).lathe([[0.06, -0.1], [0.07, 0.06], [0.12, 0.2], [0.24, 0.32], [0.2, 0.3], [0.05, 0.1], [0, 0.1]], 10));
}

/** A plastic seat as emit() takes it: its middle line from the front edge up to the top of the back as [x, y], hollow across. Only its upper side, the other is never seen. */
function seat(line, across) {
  const n = line.length - 1, { ps, ns, w } = Builder().surf(n, across, (u, v) => {
    const [x, y] = line[Math.round(u * n)], side = v * 2 - 1, hollow = (1 - side * side) * 0.035;
    return u > 0.7 ? [x + hollow, y, side * 0.215] : [x, y - (u && hollow), side * 0.215];
  }, { flip: true });
  const is = Array.from({ length: n * across }, (_, i) => { const a = (i / across | 0) * w + i % across; return [a, a + w, a + w + 1, a, a + w + 1, a + 1]; }).flat();
  return [ps, ns, ps.map(() => [0, 0]), is];
}

const ROWS = 9, DEEP = 0.85, HIGH = 0.45, FIRST = 0.9;
const treadAt = (i) => FIRST + i * HIGH, roofAt = (x) => 7.97 + x * 0.09; // the underside of the roof

/** Rows of seats under a roof, along z, climbing towards +x; front row at x = 0. */
function addStand(g, rand, fine, name, seats) {
  const frames = fine ? 12 : 1, back = ROWS * DEEP + 0.1, front = -1.05;
  // concrete steps, each a tread with an upstand behind it and a gap below the next one
  g.set(CONCRETE).casts(true);
  for (let i = 0; i < ROWS; i++) {
    const x = i * DEEP, y = treadAt(i);
    g.shade((_, h) => (h > y - 0.01 ? 0.75 : 0.5)); box(g, [i ? x - 0.07 : front, x + DEEP], [y - 0.09, y], [-HALF, HALF]);
    g.shade((_, h) => (h > y + 0.1 ? 0.3 : 0.6)); if (i < ROWS - 1) face(g, [[x + DEEP - 0.02, y, -HALF], [x + DEEP - 0.02, y, HALF], [x + DEEP - 0.02, y + 0.25, HALF], [x + DEEP - 0.02, y + 0.25, -HALF]]);
  }
  // the frame that carries them
  g.casts(false).set(ZINC).shade((_, y) => clamp(0.55 - y * 0.08, 0.2, 0.6));
  for (let i = 0; i <= frames; i++) {
    const z = (i / frames - 0.5) * (STAND_LENGTH - 0.3), rake = (x) => FIRST - 0.24 + x * HIGH / DEEP;
    beam(g, [front, rake(front) + 0.3, z], [0, rake(0) + 0.05, z], 0.12, 0.2); beam(g, [0, rake(0), z], [back, rake(back), z], 0.14, 0.28, CLOSED);
    for (const x of [0.1, 2.6, 5.2]) beam(g, [x, 0, z], [x, rake(x), z], 0.14);
    beam(g, [2.6, 0.3, z], [5.2, rake(5.2) - 0.2, z], 0.07); beam(g, [5.2, 0.3, z], [2.6, rake(2.6) - 0.2, z], 0.07); beam(g, [5.2, 0.3, z], [back, rake(back) - 0.3, z], 0.07); beam(g, [5.2, 2.3, z], [back, 2.3, z], 0.1);
  }
  g.set(CONCRETE).shade(0.25); face(g, [[0, 0.02, HALF], [back, 0.02, HALF], [back, 0.02, -HALF], [0, 0.02, -HALF]]);
  // the wall behind, the posts and the roof
  g.casts(true).set(mat('cladding', 0xbec4c0));
  for (const [y0, y1, s0, s1] of [[0.3, 4.3, 0.12, 0.12], [4.3, 8.2, 0.8, 0.6]]) { g.shade((_, y) => mix(s0, s1, (y - y0) / (y1 - y0))); face(g, [[back + 0.22, y0, -HALF], [back + 0.22, y0, HALF], [back + 0.22, y1, HALF], [back + 0.22, y1, -HALF]]); }
  g.set(mat('wall', 0xbec4c0)).shade(0.6); face(g, [[back + 0.22, 8.2, -HALF], [back + 0.22, 8.2, HALF], [7, roofAt(7), HALF], [7, roofAt(7), -HALF]]); // a flat sheet turned from the sun, which would creep in under the roof and light the flanks of ribs
  g.set(mat('cladding', 0xc9cecc)).shade(0.8); g.in(mm(Tr(3.6, roofAt(3.6) + 0.03), Rz(0.09)), () => box(g, [-5, 5], [-0.03, 0.24], [-HALF - 0.6, HALF + 0.6]));
  g.casts(false).set(FRAME).shade(0.6);
  for (let i = 0; i <= 6; i++) {
    const z = (i / 6 - 0.5) * (STAND_LENGTH - 0.3), low = (x) => mix(7.62, 7.05, (x + 1.1) / 8.9), high = (x) => roofAt(x) - 0.19;
    beam(g, [back, 0, z], [back, roofAt(back) - 0.1, z], 0.2, 0.24);
    beam(g, [-1.15, high(-1.15), z], [8.4, high(8.4), z], 0.1, 0.12, CLOSED); beam(g, [-1.1, low(-1.1), z], [back, low(back), z], 0.1, 0.12);
    const n = fine ? 9 : 4;
    for (let k = 0; k < n; k++) { const a = mix(back, -1, k / n), b = mix(back, -1, (k + 1) / n); beam(g, [a, k % 2 ? low(a) : high(a), z], [b, k % 2 ? high(b) : low(b), z], 0.06); }
  }
  for (let i = 0; i < (fine ? 8 : 3); i++) { const x = mix(-1.15, 8.3, i / (fine ? 7 : 2)); beam(g, [x, roofAt(x) - 0.065, -HALF - 0.5], [x, roofAt(x) - 0.065, HALF + 0.5], 0.06, 0.13); }
  // its edge, gutter and downpipes
  g.shade(0.9).set(mat('wall', seats[0].color));
  box(g, [-1.46, -1.4], [roofAt(-1.4) - 0.03, roofAt(-1.4) + 0.27], [-HALF - 0.6, HALF + 0.6]);
  for (const s of [-1, 1]) beam(g, [-1.4, roofAt(-1.4) + 0.1, s * (HALF + 0.6)], [8.6, roofAt(8.6) + 0.1, s * (HALF + 0.6)], 0.05, 0.3, CLOSED);
  g.set(PANEL); beam(g, [-1.54, roofAt(-1.4) - 0.02, -HALF - 0.6], [-1.54, roofAt(-1.4) - 0.02, HALF + 0.6], 0.15, 0.13, CLOSED);
  for (const s of [-1, 1]) { const z = s * (HALF + 0.35); pipe(g, [-1.54, 7.8, z], [-1.2, 7.4, z], 0.05, 6); pipe(g, [-1.2, 7.4, z], [back, 6.85, z], 0.05, 6); pipe(g, [back, 6.85, z], [back, 0, z], 0.05, 6); }

  // seats, stairs between them, a box for the commentators
  const aisles = [-HALF + 0.7, -8, 8, HALF - 0.7], cabin = 2.9, shell = fine ? seat([[-0.01, 0.36], [0, 0.42], [0.2, 0.4], [0.4, 0.44], [0.47, 0.82]], 2 * fine) : seat([[0, 0.42], [0.4, 0.4], [0.47, 0.82]], 1);
  const rich = fine > 1, folded = rich && seat([[0.3, 0.36], [0.27, 0.48], [0.3, 0.76], [0.37, 0.79], [0.47, 0.84]], 4);
  for (let i = 0; i < ROWS; i++) {
    const y = treadAt(i), x = i * DEEP + 0.3, dusk = i > 4 ? 0.85 : 1;
    for (let b = 1; b < aisles.length; b++) {
      const from = aisles[b - 1] + 0.62, to = aisles[b] - 0.62, n = Math.floor((to - from) / 0.5), inBox = i > 6 && b === 2;
      g.set(ZINC).shade(0.4); if (!inBox) beam(g, [x + 0.22, y + 0.35, from], [x + 0.22, y + 0.35, to], 0.05);
      if (fine) for (let k = 0; k <= n; k += 3) { const z = mix(from + 0.1, to - 0.1, k / n); if (!inBox || abs(z) > cabin) face(g, [[x + 0.19, y, z - 0.03], [x + 0.19, y, z + 0.03], [x + 0.19, y + 0.36, z + 0.03], [x + 0.19, y + 0.36, z - 0.03]]); }
      g.shade((_, h) => dusk * clamp(0.35 + (h - y - 0.36) * 1.6, 0.35, 1));
      for (let k = 0; k < n; k++) {
        const z = mix(from, to, (k + 0.5) / n), colors = (k * 7 + i * 5) % 13 < 1 || (b === 2 && abs(k - n / 2) < 5 - abs(i - 3) * 1.4) ? WHITE : seats;
        if (rand() < 0.025 || (inBox && abs(z) < cabin + 0.3)) continue; // broken off
        if (rich) { // no two alike
          const gone = rand() < 0.03, up = rand() < (k % 11 < 3 ? 0.3 : 0.06), all = aged(colors);
          if (!gone) g.set(all[clamp(2.6 - i * 0.35 + rand() * 1.6 - (rand() < 0.06) * 3, 0, 3.99) * 5 | 0]).in(mm(Tr(x + rand() * 0.014, y, z + rand() * 0.014), Ry((rand() - 0.5) * 0.07), Rx((rand() - 0.5) * 0.03)), () => g.emit(...(up ? folded : shell)));
          continue;
        }
        g.set(colors[clamp(2.6 - i * 0.35 + rand() * 1.6 - (rand() < 0.04) * 3, 0, 3) | 0]).in(Tr(x, y, z), () => g.emit(...shell));
      }
    }
    if (!i || !fine) continue;
    for (const z of aisles) { // half steps, their edges painted
      g.set(CONCRETE).shade(0.8); box(g, [x - 0.3 - 0.32, x - 0.3], [y - HIGH, y - HIGH / 2], [z - 0.55, z + 0.55]);
      for (const [a, h] of [[x - 0.37, y], [x - 0.62, y - HIGH / 2]]) {
        const l = rich ? z - 0.15 - rand() * 0.25 : z + 0.55, r = rich ? z + 0.1 + rand() * 0.3 : 0; // where people tread the paint is gone
        g.set(YELLOW); beam(g, [a + 0.022, h - 0.017, z - 0.55], [a + 0.022, h - 0.017, l], 0.055, 0.045);
        if (rich) { beam(g, [a + 0.022, h - 0.017, r], [a + 0.022, h - 0.017, z + 0.55], 0.055, 0.045); beam(g.set(TRODDEN), [a + 0.022, h - 0.019, l], [a + 0.022, h - 0.019, r], 0.05, 0.045); }
      }
    }
  }
  g.shade(1).set(ZINC);
  const rail = (a, b, n, seg = 5) => { // a handrail with a second bar halfway down
    for (const h of [0.5, 1.02]) pipe(g, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.022, seg);
    for (let i = 0; i <= n; i++) { const p = a.map((v, k) => mix(v, b[k], i / n)); pipe(g, [p[0], p[1] - 0.1, p[2]], [p[0], p[1] + 1.02, p[2]], 0.022, seg); }
  };
  const seg = fine ? 5 : 3, up = [back - 0.2, treadAt(ROWS - 1), 0], gaps = [-HALF, -8.6, -7.4, 7.4, 8.6, HALF];
  for (let i = 0; i < 6; i += 2) rail([front + 0.05, FIRST, gaps[i]], [front + 0.05, FIRST, gaps[i + 1]], fine ? 7 : 3, seg);
  for (const s of [-1, 1]) { rail([0, FIRST, s * (HALF - 0.05)], [up[0], up[1], s * (HALF - 0.05)], fine ? 6 : 2, seg); if (fine) { rail([DEEP, treadAt(1), s * 8], [up[0] - 0.6, treadAt(ROWS - 1) - 0.3, s * 8], 5); g.set(CONCRETE); for (let k = 1; k < 4; k++) box(g, [front - k * 0.28, front], [0, FIRST - k * 0.225], [s * 8 - 0.6, s * 8 + 0.6]); g.set(ZINC); } }
  const z = [-cabin, cabin], x0 = 5.75, y0 = 3.75;
  g.casts(true).shade(0.75).set(PANEL); box(g, [x0, back], [y0, 6.35], z); box(g, [x0 - 0.35, back], [6.35, 6.45], [-cabin - 0.2, cabin + 0.2]);
  g.casts(false).set(fine > 1 ? WINDOW : GLASS); face(g, [[x0 - 0.05, 5, -cabin + 0.15], [x0 - 0.05, 5, cabin - 0.15], [x0 - 0.05, 6.1, cabin - 0.15], [x0 - 0.05, 6.1, -cabin + 0.15]]); // so far out that the two do not fight for their place when seen across the lot
  for (const s of [-1, 1]) { const at = s * (cabin + 0.05), a = [x0 + 0.2, 5, at], b = [x0 + 1.1, 5, at], c = [x0 + 1.1, 6.1, at], d = [x0 + 0.2, 6.1, at]; if (s > 0) face(g, [a, b, c, d]); else face(g, [b, a, d, c]); }
  g.set(DARK); for (const k of [-1, 0, 1]) beam(g, [x0 - 0.06, 5, k * 1.4], [x0 - 0.06, 6.1, k * 1.4], 0.06);
  box(g, [x0 - 0.22, x0], [4.9, 4.96], [-cabin + 0.1, cabin - 0.1]);

  // the board on the roof
  const size = 0.72, long = widths(name).reduce((sum, w) => sum + w + 0.3, -0.3) * size;
  g.shade(1).set(PANEL).casts(true); box(g, [-1.2, -1.14], [8.25, 9.45], [-long / 2 - 0.5, long / 2 + 0.5]);
  g.casts(false).set(ZINC); for (const s of [-1, 0, 1]) beam(g, [-0.2, roofAt(0), s * long * 0.45], [-1.1, 9.3, s * long * 0.45], 0.05);
  let at = -long / 2;
  g.set(DARK);
  [...name].forEach((char) => {
    for (const line of strokes(char)) for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]].map(([u, v]) => [-1.26, 8.5 + v * size, at + u * size]), [, y, z] = mul(norm(sub(b, a)), 0.055); // half as wide, and as much past both ends
      face(g, [[a[0], a[1] - y - z, a[2] - z + y], [a[0], b[1] + y - z, b[2] + z + y], [a[0], b[1] + y + z, b[2] + z - y], [a[0], a[1] - y + z, a[2] - z - y]]);
    }
    at += (widths(char)[0] + 0.3) * size;
  });
}

/** Flags of one plain colour, on poles, all in the same wind; turn: of this side of the lot. */
function addFlags(g, rand, turn, z) {
  for (let i = 0; i < 3; i++) g.in(Tr(0.4, 0, z + i * 1.7), () => {
    g.set(PANEL); g.tube([[0, -0.6, 0], [0, 9.2, 0]], [0.055, 0.03], { seg: 6, caps: false });
    const wave = rand() * 6, swing = rand() * 0.3, cloth = (u, v) => [u * 2.3, 9 - v * 1.4 - u * u * 0.45, (0.05 + 0.1 * u) * sin(u * 7 + wave + v * 0.8) * u];
    g.set(CLOTHS[(i * 2 + (z > 0)) % 6]).in(Ry(0.5 + swing - turn), () => { for (const flip of [true, false]) g.surf(10, 3, cloth, { flip, uv: (u, v) => [u * (0.4 + 0.6 * u), (u * 7 + wave + v * 0.8) / 40] }); });
  });
}

/** In each side's own space the lot ends at x = LOT and z runs along it. */
export function addStands(g, { fine }) {
  const rand = rng(31), names = ['STAND A', null, null, 'STAND B'], seats = [RED, null, null, BLUE];
  STANDS.forEach((stand, k) => g.in(Ry(k * PI / 2), () => {
    addFence(g, rand, fine, k);
    for (const z of [-1, -1 / 3, 1 / 3]) g.in(mm(Tr(LOT + 3, 0, z * (LOT + 3)), Ry(z === -1 ? -PI / 4 : -PI / 2)), () => addMast(g, rand, fine, stand !== null && z > -1)); // the one in the corner looks across the lot
    if (stand === null) return;
    g.in(Tr(LOT + 5, 0, stand), () => { addStand(g, rand, fine, names[k], seats[k]); if (fine) addFlags(g, rand, k * PI / 2, k ? -HALF - 7 : HALF + 3.6); });
  }));
}
