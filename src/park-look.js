// The look of the stunt park. Its faces are where park.js has them; decks, coping, ribs, posts and the rock of the void are only looks.
import { Tr, aim, blend, mix, steps } from './builder.js';
import { SURFACE, mat } from './look.js';
import { DECK, HOLES, PARK, POOL, POSTS, VOID, along, outline, poolFloor, poolFoot } from './park.js';
import { cloud } from './textures.js';
import { contact } from './world.js';

const { sin, cos, abs, min, max, ceil, sqrt, hypot, acos, exp, PI, round } = Math;
const CAST = 0xd3cec3, DIRTY = 0x8a8479, RUBBER = 0x4b4742, ZINC = 0xa9adad, YELLOW = 0xe0a81c, BLACK = 0x1b1c1e, TILE = 0x3e7c8c, PLY = 0xc3a67c, PLASTER = 0xeef6f6;
const PAINT = { loop: 0xb5452a, corkscrew: 0x2f6292, board: 0xd9a01f };

/** How a colour ages from place to place. The same for all that touches, so that no joint shows. */
const worn = (color, x, y, much = 0.5) => blend(color, DIRTY, much * (0.6 * cloud(x, y, 9) + 0.6 * cloud(x + 31, y + 17, 34) - 0.25));

export function addPark(g, { fine }) {
  const ps = [], ns = [], cs = [], is = [];
  /** A grid of points: rows and columns, at(row, column) gives [place, normal, colour, share of the sky]. closed: the last column is the first again. */
  function sheet(surface, rows, columns, at, closed = false) {
    const wide = columns + (closed ? 0 : 1); let n = 0, m = 0;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < wide; j++, n++) {
      const [p, q, color, open = 1] = at(i, j);
      for (let k = 0; k < 3; k++) { ps[n * 3 + k] = p[k]; ns[n * 3 + k] = q[k]; }
      cs[n] = color | round(255 * min(max(open, 0), 1)) << 24;
      if (!i || (!closed && !j)) continue;
      const back = j ? n - 1 : n + wide - 1;
      is[m++] = back - wide; is[m++] = n - wide; is[m++] = n; is[m++] = back - wide; is[m++] = n; is[m++] = back;
    }
    g.set({ surface: SURFACE[surface], color: 0 }).pour(ps, ns, cs, n, is, m); // which side is out follows from the normals
  }
  const tube = (points, r, surface, color, seg = fine ? 8 : 5) => g.set(mat(surface, color)).tube(points, r, { seg, n: 1 });

  // ---- a piece: s metres along its profile, v across from its middle, h above its face ----
  const rows = (p) => p.prims.flatMap((part, i) => steps(0, part.l, part.R ? ceil(part.l / sqrt(part.R * (fine ? 0.032 : 0.07))) : ceil(part.l / 2)).slice(i ? 1 : 0).map((s) => ({ part, s, all: part.s0 + s })));
  /** The same with two rows close together at each of `cuts`, metres along it, so that a colour ends there sharply. */
  const cutRows = (p, cuts) => { const part = p.prims.at(-1), more = cuts.flatMap((c) => [c - 0.004, c + 0.004]); return [...rows(p).filter((r) => more.every((c) => abs(c - r.all) > 0.03)), ...more.map((all) => ({ part, s: all - part.s0, all }))].sort((a, b) => a.all - b.all); };
  const half = (p) => p.width / 2 * (p.slope ? hypot(1, p.slope) : 1);
  function at(p, { part, s, all }, v, h = 0) {
    const o = along(part, s), u = o.u + o.nu * h, y = o.y + o.ny * h, { nu, ny } = o;
    if (p.out) { const a = p.yaw + v / p.r, r = p.r + p.out * u; return [[p.x + r * sin(a), y, p.z + r * cos(a)], [nu * p.out * sin(a), ny, nu * p.out * cos(a)]]; }
    const w = v + p.slope * all;
    return [[p.x + p.sin * u + p.cos * w, y, p.z + p.cos * u - p.sin * w], [nu * p.sin, ny, nu * p.cos]];
  }
  const LOW = 0.006; // a shell that touches the ground lies this much above it, or the two would flicker; the marks of skids.js have to lie above it
  const raised = (p) => { if (p[1] < LOW) p[1] = LOW; return p; };
  /** The side one rides on. vs: the lines across; color(s, v, x, y, z), open(s, v): how much of the sky it sees. */
  const face = (p, surface, vs, color, open = () => 1, ss = rows(p)) => sheet(surface, ss.length - 1, vs.length - 1, (i, j) => { const [q, n] = at(p, ss[i], vs[j]); return [p.thin ? raised(q) : q, n, color(ss[i].all, vs[j], ...q), open(ss[i].all, vs[j])]; });
  /** What a shell shows from behind and at its edges. */
  function shell(p, surface, color, edge) {
    const ss = rows(p), w = half(p), across = [p.cos, 0, -p.sin];
    sheet(surface, ss.length - 1, 1, // casts a shadow, as the face does: the sun shines on one or the other
      (i, j) => { const [q, n] = at(p, ss[i], j ? w : -w, -p.thin); return [q, n.map((x) => -x), worn(color, q[0] + q[1], q[2]), 0.45 + 0.3 * max(0, -n[1])]; });
    g.casts(false);
    for (const k of [-1, 1]) sheet(surface, ss.length - 1, 1, (i, j) => { const q = at(p, ss[i], k * w, j ? -p.thin : 0)[0]; return [j ? q : raised(q), across.map((x) => x * k), edge, 0.8]; });
    for (const [row, k] of [[ss[0], -1], [ss.at(-1), 1]]) sheet(surface, 1, 1, (i, j) => { const [q, n] = at(p, row, j ? w : -w, i ? -p.thin : 0), way = [n[1] * p.sin * k, 0, n[1] * p.cos * k]; way[1] = -k * (n[0] * p.sin + n[2] * p.cos); return [i ? q : raised(q), way, edge, 0.8]; });
    g.casts(true);
  }
  /** Bars across the back of a shell, and one along each edge. */
  function ribs(p, color, apart) {
    const ss = rows(p), w = half(p), long = p.long, back = -p.thin - 0.05, near = (all) => ss.reduce((a, b) => (abs(b.all - all) < abs(a.all - all) ? b : a));
    g.casts(false).shade(0.6);
    for (let s = apart / 2; s < long; s += apart) { const row = near(s), a = at(p, row, -w, back)[0], b = at(p, row, w, back)[0]; if (max(a[1], b[1]) > 0.05 || p.name === 'board') tube([a, b], 0.045, 'plate', ZINC, fine ? 6 : 4); }
    g.shade(0.8);
    for (const k of [-1, 1]) { const points = ss.filter((_, i) => i % (fine ? 2 : 1) === 0 || i === ss.length - 1).map((row) => at(p, row, k * (w - 0.08), back - 0.08)[0]); g.casts(true); tube(points, 0.07, 'container', color, fine ? 8 : 5); }
    g.shade(1);
  }
  const board = (p, color, stripe) => { // sheets of plywood on ribs, with a painted edge
    const w = half(p), rim = min(0.25, w * 0.12), n = fine ? ceil(w) : 2, inner = steps(rim - w, w - rim, 2 * n), tyre = (v) => 0.62 * exp(-((v / 0.55) ** 2));
    face(p, 'film', inner, (s, v, x, y, z) => blend(worn(blend(PLY, 0x7a5f45, ((s / 2.5 | 0) * 7 % 5) / 9), s * 0.7 + p.z, v + p.x, 0.6), RUBBER, tyre(v) * (0.5 + cloud(s, v, 40))), (s) => 1 - 0.18 * (1 - cos(2 * PI * s / p.long)));
    for (const k of [-1, 1]) face(p, 'line', k > 0 ? [w - rim, w] : [-w, rim - w], (s, v) => blend(stripe && (s / 0.8 | 0) % 2 ? BLACK : YELLOW, DIRTY, 0.3 * cloud(s, v, 60)), () => 0.9);
    shell(p, 'wood', 0x9a8466, blend(color, BLACK, 0.15));
    ribs(p, color, 1.1);
  };
  const block = (x, z, w, d, h) => { g.set(mat('concrete', CAST)).in(Tr(x, h / 2, z), () => g.box(w, h, d, 0.02, 0.03)); };

  g.casts(true).shade(1);
  for (const p of PARK) {
    if (p.name === 'bowl') continue; // in one piece, below
    if (p.name === 'pipe') {
      const w = half(p), out = (v) => 0.45 + 0.5 * exp((abs(v) - w) / 3.5);
      face(p, 'slab', steps(-w, w, fine ? 14 : 7), (s, v, x, y, z) => blend(worn(CAST, z, s, 0.8), RUBBER, 0.55 * exp(-(((s / p.long - 0.5) / 0.36) ** 8)) * cloud(v * 0.3, s, 60) * (1 - abs(s / p.long - 0.5) * 0.5) * 0.6 + (abs(v % 4) < 0.02 ? 0.2 : 0)), (s, v) => out(v));
      shell(p, 'concrete', CAST, CAST);
      for (let v = -w + 0.2; v <= w; v += (p.width - 0.4) / 8) { const r = p.prims[0].R + p.thin; g.set(mat('concrete', 0xbdb7ab)).in(aim([p.x, r - p.thin, p.z - v], [0, 0, 1]), () => g.lathe([[r - 0.02, -0.18], [r + 0.13, -0.15], [r + 0.13, 0.15], [r - 0.02, 0.18]], fine ? 36 : 16)); }
      const { R } = p.prims[0], under = steps(3.5, 1.2, 6).map((o) => [o, R - sqrt((R + p.thin + 0.01) ** 2 - o * o)]); // cradles
      g.set(mat('concrete', CAST));
      for (const k of [-1, 1]) for (let v = -w + 3.7; v < w; v += 6.9) g.in(Tr(p.x, 0, p.z - v), () => g.ext([[1.2, 0], [3.5, 0], ...under].map(([x, y]) => [k * x, y]), 0.9));
    } else if (p.name === 'bank') {
      const w = half(p), n = ceil(p.width / (p.r ? 0.75 : fine ? 1.6 : 3.2)), { long } = p, lip = 0.45, ss = cutRows(p, [long - lip]);
      face(p, 'slab', steps(-w, w, n), (s, v, x, y, z) => { const c = worn(CAST, x + y, z, 0.8); return s > long - lip ? blend(c, PAINT.loop, 0.8) : blend(c, RUBBER, 0.5 * exp(-(((s - 2.6) / 1.5) ** 2)) * cloud(x, z, 12)); }, () => 1, ss);
      const [low, high] = [0, p.y1], back = { part: ss.at(-1).part, s: ss.at(-1).s, all: long };
      sheet('concrete', 3, n, (i, j) => { const [q, m] = at(p, back, mix(-w, w, j / n)), l = hypot(m[0], m[2]); q[1] = mix(high, low, i / 3); return [q, [-m[0] / l, 0, -m[2] / l], worn(CAST, q[0] + q[2], q[1], 1), 0.9 - 0.4 * (i === 3)]; }); // its back is a wall
      if (!p.r) { // the end one rides past
        const k = p.x > -77 ? -1 : 1, v = k * w;
        for (const e of [-1, 1]) sheet('concrete', ss.length - 1, 1, (i, j) => { const q = at(p, ss[i], e * v)[0]; if (j) q[1] = 0; return [q, [p.cos * e * k, 0, -p.sin * e * k], worn(CAST, q[0], q[1] + 7, 1), 0.85]; });
      }
      g.casts(false); tube(steps(-w, w, p.r ? n : 1).map((v) => at(p, back, v, -0.045)[0]), 0.05, 'plate', ZINC); g.casts(true);
    } else if (p.name === 'wall') { // the ramp is smooth; the wall it leans on was cast in panels, and has a line every 2 m to show how high one got
      const w = half(p), n = fine ? 22 : 4, [, up] = p.prims, foot = up.s0, high = foot + up.l, front = { ...p, prims: p.prims.slice(0, 2), long: high };
      const marks = [6, 8, 10].map((y) => foot + (y - up.y0) / up.ty), ss = cutRows(front, marks.flatMap((m) => [m - 0.07, m + 0.07])), grey = (x, y) => worn(CAST, x, y, 0.9);
      face(front, 'slab', steps(-w, w, n), (s, v, _, y) => (marks.some((m) => abs(s - m) < 0.071) ? blend(grey(v, y), PAINT.loop, 0.8) : blend(grey(v, y), RUBBER, 0.55 * exp(-(((s - 3.4) / 2.6) ** 2)) * cloud(v, y, 12))), () => 1, ss);
      face({ ...p, prims: p.prims.slice(2) }, 'concrete', [-w, w], () => CAST);
      sheet('concrete', 3, n, (i, j) => { const v = mix(-w, w, j / n), y = mix(p.y1, 0, i / 3); return [[p.x + p.sin * p.u1 + p.cos * v, y, p.z + p.cos * p.u1 - p.sin * v], [p.sin, 0, p.cos], grey(v, y), 0.9 - 0.4 * (i === 3)]; });
      const all = rows(p);
      for (const e of [-1, 1]) sheet('concrete', all.length - 1, 1, (i, j) => { const q = at(p, all[i], e * w)[0]; if (j) q[1] = 0; return [q, [e * p.cos, 0, -e * p.sin], grey(q[0] + q[2], q[1]), 0.85]; });
      g.casts(false);
      const joint = (s0, s1, v0, v1) => sheet('concrete', 1, 1, (i, j) => [...at(p, { part: up, s: i ? s1 : s0 }, j ? v1 : v0, 0.004), 0x6b665d]);
      for (let s = 0; s < up.l; s += 1.4) joint(s, s + 0.02, -w, w);
      for (let v = 2.75 - w; v < w - 1; v += 2.75) joint(0, up.l, v, v + 0.02);
      g.casts(true);
    } else board(p, PAINT[p.name], p.name === 'board');
  }

  // ---- what carries them ----
  const steel = (a, b, r, color) => tube([a, b], r, 'container', color);
  for (const [x, z, high] of POSTS) { steel([x, 0.4, z], [x, high, z], 0.17, PAINT.loop); block(x, z, 0.62, 0.62, 0.45); }
  const [a, b, c, d] = POSTS, loop = PARK.find((p) => p.name === 'loop'), ring = loop.prims[1], cy = ring.cy, near = loop.z + ring.cu + ring.R, far = loop.z + ring.cu - ring.R;
  for (const [p, q, z] of [[a, b, near], [c, d, far]]) {
    for (const y of [1.6, cy]) steel([p[0], y, p[1]], [q[0], y, q[1]], 0.07, PAINT.loop);
    steel([p[0], 1.6, p[1]], [q[0], cy, q[1]], 0.045, ZINC); steel([q[0], 1.6, q[1]], [p[0], cy, p[1]], 0.045, ZINC);
    for (const o of [p, q]) steel([o[0], cy, o[1]], [o[0], cy, z], 0.09, PAINT.loop);
  }
  const cork = PARK.find((p) => p.name === 'corkscrew'), R = cork.prims[0].R, hoop = R + cork.thin + 0.2, from = acos(R / hoop), turns = fine ? 36 : 16;
  for (const x of [7, 14.5, 22, 29.5, 37].map((k) => cork.x + k)) {
    tube(steps(from, 2 * PI - from, turns).map((t) => [x, R - hoop * cos(t), cork.z - hoop * sin(t)]), 0.1, 'container', PAINT.corkscrew, fine ? 6 : 4);
    for (const k of [-1, 1]) block(x, cork.z + k * (hoop * sin(from) + 0.25), 0.7, 0.9, 0.25); // FEET of park.js
  }
  for (const p of PARK) if (p.name === 'board') { // held from below, by the wall of the void
    const ss = rows(p), w = half(p) - 0.35, tip = ss[round(ss.length * 0.7)], root = ss[0];
    for (const k of [-1, 1]) {
      const under = at(p, tip, k * w, -0.25)[0], mid = at(p, ss[round(ss.length * 0.35)], k * w, -0.25)[0], [x, , z] = at(p, root, k * w)[0];
      steel(under, [x + 0.3, -6.5, z], 0.11, PAINT.board); steel(mid, [x + 0.3, -3.6, z], 0.09, PAINT.board);
    }
  }

  // ---- the bowl: rings from its deck over the lip and down to the floor ----
  const [bowl, pool] = HOLES, wall = PARK[0].prims[0], foot = PARK[0].u1, lip = outline(bowl), many = lip.length;
  const down = [{ grow: DECK.bowl, y: 0, nu: 0, ny: 1, s: wall.l + 1 }, { grow: 0.02, y: 0, nu: 0, ny: 1, s: wall.l + 0.1 }], curve = cutRows(PARK[0], [wall.l - 0.75, wall.l - 0.1]).reverse().map(({ s }) => { const o = along(wall, s); return { grow: o.u - foot, y: o.y, nu: o.nu, ny: o.ny, s }; });
  const inner = outline(bowl, -foot), middle = (z) => [77, min(max(z, bowl.z0 + 14), bowl.z1 - 14)], floor = fine ? 5 : 3;
  const concrete = (x, z, y, s) => (s < wall.l - 0.1 && s > wall.l - 0.75 && s ? blend(TILE, DIRTY, 0.35 * cloud(x + y, z, 60)) : blend(worn(CAST, x, z, 0.9), RUBBER, 0.5 * exp(-(((s - 3) / 1.3) ** 2)) * cloud(x, z, 14)));
  const rings = (list) => list.map((o) => ({ ...o, ring: outline(bowl, o.grow) }));
  const skin = (list) => { const r = rings(list); sheet('slab', r.length - 1, many, (i, j) => { const { y, nu, ny, s, ring: q } = r[i], [x, z, ox, oz] = q[j]; return [[x, y, z], [nu * ox, ny, nu * oz], concrete(x, z, y, s), 1 + y * 0.09]; }, true); };
  g.casts(true); skin(curve); g.casts(false); skin(down);
  sheet('slab', floor, many, (i, j) => { const [x, z] = inner[j], [mx, mz] = middle(z), px = mix(x, mx, i / floor), pz = mix(z, mz, i / floor); return [[px, bowl.floor, pz], [0, 1, 0], concrete(px, pz, 0, 0), 0.72 + 0.12 * i / floor]; }, true);
  tube([...lip, lip[0]].map(([x, z, ox, oz]) => [x + 0.04 * ox, -0.045, z + 0.04 * oz]), 0.055, 'plate', ZINC, fine ? 6 : 4); // coping, a finger's breadth proud: the tyres do not feel it

  // ---- the skate pool: its deck, a band of tiles below the coping, and plaster ----
  const rim = outline(pool), round_ = rim.length, bends = fine ? 14 : 10, near_ = {};
  const plaster = (x, z, y, s) => (s > 0.08 && s < 0.42 ? blend((x * 6.7 | 0) + (z * 6.7 | 0) & 1 ? 0x58a9bd : 0x2c7c98, DIRTY, 0.25 * cloud(x + y, z, 60)) : blend(worn(PLASTER, x, z, 0.3), RUBBER, 0.6 * exp(-(((s - 2.2) / 1.1) ** 2)) * cloud(x, z, 14)));
  const cut = [0.004, 0.076, 0.084, 0.416, 0.424];
  /** The place s metres down the wall from a point of its edge, or a share t of the way from the tiles to the floor. */
  const down_ = ([x, z, ox, oz], i) => {
    let d = 0, y = 0, s = 0;
    for (let k = 0; k < 6; k++) { // the depth is that of the place itself
      const { depth } = poolFloor(x - ox * d), rise = POOL.R - depth, steep = acos(rise / POOL.R), last = cut.at(-1);
      s = i < cut.length ? cut[i] : mix(last, POOL.R * steep, (i - cut.length + 1) / bends);
      const a = steep - s / POOL.R;
      d = poolFoot(depth) - POOL.R * sin(a); y = rise - POOL.R * cos(a);
    }
    return [x - ox * d, y, z - oz * d, s];
  };
  g.casts(true);
  sheet('slab', cut.length - 1 + bends, round_, (i, j) => { const [x, y, z, s] = down_(rim[j], i), n = contact(x + rim[j][2] * -1e-6, y, z + rim[j][3] * -1e-6, near_); return [[x, y, z], [n.x, n.y, n.z], plaster(x, z, y, s), 1 + y * 0.34 / POOL.deep]; }, true);
  const bed = rim.map((p) => down_(p, cut.length - 1 + bends)), across = fine ? 6 : 2, spine = (x) => min(max(x, -137), -118);
  sheet('slab', across, round_, (i, j) => { const x = mix(bed[j][0], spine(bed[j][0]), i / across), z = mix(bed[j][2], 54, i / across), { depth, slope } = poolFloor(x), l = hypot(1, slope); return [[x, -depth, z], [slope / l, 1 / l, 0], plaster(x, z, 0, 9), 0.66 + 0.14 * i / across]; }, true);
  g.casts(false);
  const decks = [DECK.pool, 0.3, 0.02].map((grow) => outline(pool, grow));
  sheet('slab', 2, round_, (i, j) => { const [x, z] = decks[i][j]; return [[x, 0, z], [0, 1, 0], worn(i ? 0xcfd2cc : CAST, x, z, 0.8)]; }, true);
  tube([...rim, rim[0]].map(([x, z, ox, oz]) => [x + 0.04 * ox, -0.04, z + 0.04 * oz]), 0.05, 'concrete', 0xc9ccc4, fine ? 8 : 4); // coping
  g.set(mat('plate', 0x4a4d4e)).in(aim([-137, 0.004 - POOL.deep, 54], [0, 1, 0]), () => g.lathe([[0.16, 0], [0, 0]], fine ? 16 : 8)); // the drain

  // Only what faces the sun throws a shadow, and no wall of a pit on the sun's side does. A curtain in the ground behind the edges throws it: nobody sees it.
  g.casts(true);
  for (const pit of HOLES) { const edge = outline(pit, 0.02); sheet('concrete', 1, edge.length, (i, j) => { const [x, z, ox, oz] = edge[j]; return [[x, i ? pit.floor : 0, z], [ox, 0, oz], BLACK]; }, true); }
  g.casts(false);

  // ---- the void: a kerb, the layers of the road, then rock, into the dark ----
  const depths = [0, 0.3, 0.31, 0.8, 0.82, ...steps(2, VOID.depth, fine ? 16 : 6)];
  for (const pit of HOLES) if (pit.cliff) {
    const step = fine ? 1 : 2.4, edge = outline(pit, 0, step), n = edge.length, kerb = outline(pit, DECK.void, step);
    g.casts(false);
    for (let k = 0; k < n; k++) sheet('slab', 1, 1, (i, j) => { const [x, z] = (i ? edge : kerb)[(k + j) % n]; return [[x, 0, z], [0, 1, 0], worn(k & 1 ? BLACK : YELLOW, x, z, 0.5), 1]; });
    g.casts(true);
    const rock = (i, j) => { // hollowed out below the road: never in front of the wall the tyres feel
      const y = depths[i], [x, z, ox, oz] = edge[j], k = y < 0.82 ? 0 : min(1, y / 3) * (0.15 + 0.55 * cloud(x + z + 11, y * 0.8, 21) + 0.2 * cloud(x - z, y, 60));
      return [x + ox * k, -y, z + oz * k];
    };
    const tones = [0x6d6a64, 0x4a4845, 0x3f3e3c, 0x8a7c66, 0x7d6e58];
    sheet('concrete', depths.length - 1, n, (i, j) => {
      const p = rock(i, j), e = rock(max(i - 1, 0), j), f = rock(min(i + 1, depths.length - 1), j), l = rock(i, (j + n - 1) % n), r = rock(i, (j + 1) % n), y = depths[i];
      const u = [f[0] - e[0], f[1] - e[1], f[2] - e[2]], v = [r[0] - l[0], r[1] - l[1], r[2] - l[2]], out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], big = hypot(...out) || 1, way = out[0] * edge[j][2] + out[2] * edge[j][3] > 0 ? -1 : 1;
      const layers = blend(0x86745c, 0x5e554b, cloud(p[0] * 0.2 + p[2] * 0.2, y * 1.7, 30) * 1.4 - 0.2), dark = min(1, y / 26) ** 0.7;
      return [p, out.map((o) => o / big * way), blend(tones[i] ?? layers, 0x08090b, dark), 0.95 * exp(-y / 14)];
    }, true);
    const { x0, x1, z0, z1, floor: low } = pit;
    g.casts(false); sheet('concrete', 1, 1, (i, j) => [[i ? x1 + 1 : x0 - 1, low, j ? z1 + 0.6 : z0 - 0.6], [0, 1, 0], 0x060608, 0]);
  }
  g.casts(false);
}
