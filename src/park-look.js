// The look of the stunt park. Its faces are where park.js has them; decks, coping, ribs, posts and the rock of the void are only looks.
import { Ry, Tr, aim, blend, mix, mm, steps } from './builder.js';
import { SURFACE, mat } from './look.js';
import { MAP } from './map.js';
import { DECK, HOLES, PARK, POOL_R, POSTS, along, frame, outline, poolFloor, poolFoot } from './park.js';
import { letters } from './rider-skin.js';
import { BASE, EDGE, SPAN } from './photo/stone-look.js';
import { cloud } from './textures.js';
import { contact } from './world.js';

const { sin, cos, abs, min, max, ceil, sqrt, hypot, acos, exp, PI, round } = Math;
const OLD = 0xd3cec3, DIRTY = 0x8a8479, RUBBER = 0x4b4742, ZINC = 0xa9adad, YELLOW = 0xe0a81c, BLACK = 0x1b1c1e, TILE = 0x3e7c8c, PLY = 0xc3a67c, PLASTER = 0xeef6f6, RED = 0xb5452a;

/** How a colour ages from place to place. The same for all that touches, so that no joint shows. */
const aged = (color, x, y, much = 0.5) => blend(color, DIRTY, much * (0.6 * cloud(x, y, 9) + 0.6 * cloud(x + 31, y + 17, 34) - 0.25));

export function addPark(g, { fine }) {
  const ps = [], ns = [], cs = [], is = [], ts = [], told = fine > 1, worn = told ? (color) => color : aged; // stone-look.js ages it instead
  const CAST = told ? 0xeeeff0 : OLD, LINE = told ? 0xa53a2a : RED;
  /** A grid of points: rows and columns, at(row, column) gives [place, normal, colour, share of the sky, UVs for stone-look.js]. closed: the last column is the first again. */
  function sheet(surface, rows, columns, at, closed = false) {
    const wide = columns + (closed ? 0 : 1); let n = 0, m = 0;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < wide; j++, n++) {
      const [p, q, color, open = 1, uv] = at(i, j);
      ts[n * 2] = uv ? uv[0] : 0; ts[n * 2 + 1] = uv ? uv[1] : 0;
      for (let k = 0; k < 3; k++) { ps[n * 3 + k] = p[k]; ns[n * 3 + k] = q[k]; }
      cs[n] = color | round(255 * min(max(open, 0), 1)) << 24;
      if (!i || (!closed && !j)) continue;
      const back = j ? n - 1 : n + wide - 1;
      is[m++] = back - wide; is[m++] = n - wide; is[m++] = n; is[m++] = back - wide; is[m++] = n; is[m++] = back;
    }
    g.set({ surface: SURFACE[surface], color: 0 }).pour(ps, ns, cs, n, is, m, told && ts); // which side is out follows from the normals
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
  /** The side one rides on. vs: the lines across; color(s, v, x, y, z), open(s, v): how much of the sky it sees; tell(s, v): its UVs. */
  const face = (p, surface, vs, color, open = () => 1, ss = rows(p), tell) => sheet(surface, ss.length - 1, vs.length - 1, (i, j) => { const [q, n] = at(p, ss[i], vs[j]); return [p.thin ? raised(q) : q, n, color(ss[i].all, vs[j], ...q), open(ss[i].all, vs[j]), tell?.(ss[i].all, vs[j])]; });
  /** UVs: how near v is to an edge `half` metres from the middle, and the rubber there; metres along a wall and below its upper edge, and whether tyres reach it. */
  const near = (v, half, rub) => [0.48 * max(0, 1 - (half - abs(v)) / EDGE), min(max(rub, 0), 1)], onWall = (along, below, ridden = 0) => [(along + 0.05) / SPAN, max(below, 0) / SPAN + ridden / 2];
  /** The lines across, and for stone-look.js two more close to the edges. */
  const lines = (half, n) => { const all = steps(-half, half, n); return told ? [-half, EDGE - half, ...all.slice(1, -1).filter((v) => abs(v) < half - EDGE - 0.05), half - EDGE, half] : all; };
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
  const board = (p) => { // sheets of plywood on ribs, with a painted edge
    const w = half(p), rim = min(0.25, w * 0.12), n = fine ? ceil(w) : 2, inner = steps(rim - w, w - rim, 2 * n), tyre = (v) => 0.62 * exp(-((v / 0.55) ** 2));
    if (told) face(p, 'film', inner, () => 0xb89c74, (s) => 1 - 0.18 * (1 - cos(2 * PI * s / p.long)), undefined, (s, v) => [0.5 + s / SPAN, 0.5 + v / 32]);
    else face(p, 'film', inner, (s, v, x, y, z) => blend(worn(blend(PLY, 0x7a5f45, ((s / 2.5 | 0) * 7 % 5) / 9), s * 0.7 + p.z, v + p.x, 0.6), RUBBER, tyre(v) * (0.5 + cloud(s, v, 40))), (s) => 1 - 0.18 * (1 - cos(2 * PI * s / p.long)));
    for (const k of [-1, 1]) face(p, told ? 'mark' : 'line', k > 0 ? [w - rim, w] : [-w, rim - w], (s, v) => blend(p.stripes && (s / 0.8 | 0) % 2 ? BLACK : YELLOW, DIRTY, told ? 0 : 0.3 * cloud(s, v, 60)), () => 0.9, undefined, (s, v) => [BASE.indexOf('wood') / 4 + 0.02 + (abs(v) > w - 0.01 ? 0.21 : 0), 0.1]);
    shell(p, 'wood', 0x9a8466, blend(p.color, BLACK, 0.15));
    ribs(p, p.color, 1.1);
  };
  const block = (x, z, w, d, h, yaw = 0) => { g.set(mat('concrete', CAST)).in(mm(Tr(x, h / 2, z), Ry(yaw)), () => g.box(w, h, d, 0.02, 0.03)); };

  g.casts(true).shade(1);
  for (const p of PARK) {
    if (p.name === 'bowl') continue; // in one piece, below
    if (p.name === 'pipe') {
      const w = half(p), out = (v) => 0.45 + 0.5 * exp((abs(v) - w) / 3.5);
      if (told) face(p, 'slab', lines(w, ceil(w)), () => CAST, (s, v) => out(v), undefined, (s, v) => near(v, w, 0.85 * exp(-(((s / p.long - 0.5) / 0.3) ** 8))));
      else face(p, 'slab', steps(-w, w, ceil(w / (fine ? 1 : 2))), (s, v, x, y, z) => blend(worn(CAST, z, s, 0.8), RUBBER, 0.55 * exp(-(((s / p.long - 0.5) / 0.36) ** 8)) * cloud(v * 0.3, s, 60) * (1 - abs(s / p.long - 0.5) * 0.5) * 0.6 + (abs(v % 4) < 0.02 ? 0.2 : 0)), (s, v) => out(v));
      shell(p, 'concrete', CAST, CAST);
      for (let v = -w + 0.2, n = round((p.width - 0.4) / 3.45); v < w; v += (p.width - 0.4) / n) { const r = p.prims[0].R + p.thin; g.set(mat('concrete', 0xbdb7ab)).in(aim([p.x + p.cos * v, r - p.thin, p.z - p.sin * v], [-p.cos, 0, p.sin]), () => g.lathe([[r - 0.02, -0.18], [r + 0.13, -0.15], [r + 0.13, 0.15], [r - 0.02, 0.18]], fine ? 36 : 16)); }
      const { R } = p.prims[0], under = steps(3.5, 1.2, 6).map((o) => [o, R - sqrt((R + p.thin + 0.01) ** 2 - o * o)]); // cradles
      g.set(mat('concrete', CAST));
      for (const k of [-1, 1]) for (const v of p.cradles) g.in(mm(Tr(p.x - p.cos * v, 0, p.z + p.sin * v), Ry(p.yaw - PI / 2)), () => g.ext([[1.2, 0], [3.5, 0], ...under].map(([x, y]) => [k * x, y]), 0.9));
    } else if (p.name === 'bank') {
      const w = half(p), n = ceil(p.width / (p.r ? 0.75 : fine ? 1.6 : 3.2)), { long } = p, lip = 0.45, ss = cutRows(p, [long - lip]);
      if (told) {
        face(p, 'slab', lines(w, n), () => CAST, () => 1, ss.filter(({ all }) => all < long - lip), (s, v) => near(v, p.r && p.width > 2 * PI * p.r ? 99 : w, 0.7 * exp(-(((s - 2.8) / 1.7) ** 2))));
        face(p, 'mark', steps(-w, w, n), () => LINE, () => 1, ss.filter(({ all }) => all > long - lip - 0.01), (s) => [0.02 + 0.21 * (s === long), 0.3]);
      } else face(p, 'slab', steps(-w, w, n), (s, v, x, y, z) => { const c = worn(CAST, x + y, z, 0.8); return s > long - lip ? blend(c, LINE, 0.8) : blend(c, RUBBER, 0.5 * exp(-(((s - 2.6) / 1.5) ** 2)) * cloud(x, z, 12)); }, () => 1, ss);
      const [low, high] = [0, p.y1], back = { part: ss.at(-1).part, s: ss.at(-1).s, all: long };
      sheet('concrete', 3, n, (i, j) => { const [q, m] = at(p, back, mix(-w, w, j / n)), l = hypot(m[0], m[2]); q[1] = mix(high, low, i / 3); return [q, [-m[0] / l, 0, -m[2] / l], worn(CAST, q[0] + q[2], q[1], 1), 0.9 - 0.4 * (i === 3), onWall(p.width * j / n * (p.r ? (p.r + p.out * p.u1) / p.r : 1), high - q[1])]; }); // its back is a wall
      for (const e of p.r && p.width > 2 * PI * p.r ? [] : [-1, 1]) { // the ends one rides past
        const turn = p.yaw + (p.r ? e * w / p.r : 0), way = [cos(turn) * e, 0, -sin(turn) * e];
        sheet('concrete', ss.length - 1, 1, (i, j) => { const q = at(p, ss[i], e * w)[0], below = j * q[1]; if (j) q[1] = 0; return [q, way, worn(CAST, q[0], q[1] + 7, 1), 0.85, onWall(p.u1 - along(ss[i].part, ss[i].s).u, below)]; });
      }
      g.casts(false); tube(steps(-w, w, p.r ? n : 1).map((v) => at(p, back, v, -0.045)[0]), 0.05, 'plate', ZINC); g.casts(true);
    } else if (p.name === 'wall') { // the ramp is smooth; the wall it leans on was cast in panels, and has lines and numbers to show how high one got
      const w = half(p), n = ceil(p.width / (fine ? 1.6 : 5.5)), [, up] = p.prims, foot = up.s0, high = foot + up.l, front = { ...p, prims: p.prims.slice(0, 2), long: high };
      const grey = (x, y) => worn(CAST, x, y, 0.9);
      if (told) { // the bend is smoothed by hand, what stands on it cast
        face({ ...p, prims: p.prims.slice(0, 1) }, 'slab', lines(w, n), () => CAST, () => 1, undefined, (s, v) => near(v, w, 0.75 * exp(-(((s - 4.4) / 3) ** 2))));
        face({ ...p, prims: [up] }, 'concrete', steps(-w, w, n), () => CAST, () => 1, undefined, (s, v) => onWall(v + w, high - s, 1));
      } else face(front, 'slab', steps(-w, w, n), (s, v, _, y) => blend(grey(v, y), RUBBER, 0.55 * exp(-(((s - 3.4) / 2.6) ** 2)) * cloud(v, y, 12)));
      face({ ...p, prims: p.prims.slice(2) }, 'concrete', [-w, w], () => CAST);
      sheet('concrete', 3, n, (i, j) => { const v = mix(-w, w, j / n), y = mix(p.y1, 0, i / 3); return [[p.x + p.sin * p.u1 + p.cos * v, y, p.z + p.cos * p.u1 - p.sin * v], [p.sin, 0, p.cos], grey(v, y), 0.9 - 0.4 * (i === 3), onWall(v + w, p.y1 - y)]; });
      const all = rows(p);
      for (const e of [-1, 1]) sheet('concrete', all.length - 1, 1, (i, j) => { const q = at(p, all[i], e * w), y = j ? 0 : q[0][1]; q[0][1] = y; return [q[0], [e * p.cos, 0, -e * p.sin], grey(q[0][0] + q[0][2], y), 0.85, onWall(p.u1 - along(all[i].part, all[i].s).u, p.y1 - y)]; });
      g.casts(false);
      const joint = (s0, s1, v0, v1) => sheet('concrete', 1, 1, (i, j) => [...at(p, { part: up, s: i ? s1 : s0, all: 0 }, j ? v1 : v0, 0.004), 0x6b665d]);
      for (let s = 0; s < up.l && !told; s += 1.4) joint(s, s + 0.02, -w, w);
      for (let v = 2.75 - w; v < w - 1 && !told; v += 2.75) joint(0, up.l, v, v + 0.02);
      for (const y of [6, 8, ...Array.from({ length: 12 }, (_, i) => 10 + 5 * i)]) if (y < p.y1 - 0.3) { // the paint is thick, or it would flicker from the other end of the lot
        if (told) g.set(mat('mark', LINE));
        const paint = (s, v, thick = told ? 0.003 : 0.015) => at(p, { part: up, s: (y - up.y0) / up.ty + s, all: 0 }, v, thick);
        sheet(told ? 'mark' : 'concrete', 1, n, (i, j) => { const v = mix(-w, w, j / n); return [...paint(i ? 0.07 : -0.07, v), told ? LINE : blend(grey(v, y), LINE, 0.8), 1, [0.02, 0.1]]; });
        if (y % 10 === 0 && y < p.y1 - 4) for (const k of [-1, 1]) { g.set(mat(told ? 'mark' : 'concrete', LINE)); letters(g, `${y}`, 3, 0.45, (a, b) => paint(0.5 + b, k * min(w - 2.5, 9) - a, told ? 0.004 : 0.035), 2); }
      }
      g.casts(true);
    } else board(p);
  }

  // ---- what carries them ----
  const steel = (a, b, r, color) => tube([a, b], r, 'container', color);
  for (const { 0: x, 1: z, 2: high, color } of POSTS) { steel([x, 0.4, z], [x, high, z], 0.17, color); block(x, z, 0.62, 0.62, 0.45); }
  for (const { x, z, yaw, size: [w, l], height } of MAP.objects.filter((o) => o.type === 'block')) block(x, z, w, l, height, yaw);
  for (const p of PARK) if (p.name === 'loop') {
    const [a, b, c, d] = p.posts, { cu, cy, R } = p.prims[1], place = frame(p), to = ([u, v], y) => { const [x, z] = place(u, v); return [x, y, z]; };
    for (const [o, q, u] of [[a, b, cu + R], [c, d, cu - R]]) {
      for (const y of [1.6, cy]) steel(to(o, y), to(q, y), 0.07, p.color);
      steel(to(o, 1.6), to(q, cy), 0.045, ZINC); steel(to(q, 1.6), to(o, cy), 0.045, ZINC);
      for (const e of [o, q]) steel(to(e, cy), to([u, e[1]], cy), 0.09, p.color);
    }
  }
  for (const p of PARK) if (p.name === 'corkscrew') {
    const { R } = p.prims[0], { hoop } = p, from = acos(R / hoop), turns = fine ? 36 : 16, place = frame({ ...p, yaw: p.yaw - PI / 2 });
    for (const k of p.hoops) {
      tube(steps(from, 2 * PI - from, turns).map((t) => { const [x, z] = place(k, hoop * sin(t)); return [x, R - hoop * cos(t), z]; }), 0.1, 'container', p.color, fine ? 6 : 4);
      for (const e of [1, -1]) block(...place(k, e * (hoop * sin(from) + 0.25)), 0.7, 0.9, 0.25, p.yaw - PI);
    }
  }
  for (const p of PARK) if (p.name === 'board') { // held from below, by the wall of the void
    const ss = rows(p), w = half(p) - 0.35, tip = ss[round(ss.length * 0.7)], root = ss[0];
    for (const k of [-1, 1]) {
      const under = at(p, tip, k * w, -0.25)[0], mid = at(p, ss[round(ss.length * 0.35)], k * w, -0.25)[0], [x, , z] = at(p, root, k * w)[0];
      steel(under, [x - 0.3 * p.sin, -6.5, z - 0.3 * p.cos], 0.11, p.color); steel(mid, [x - 0.3 * p.sin, -3.6, z - 0.3 * p.cos], 0.09, p.color);
    }
  }

  /** The nearest place to (x, z) on the line along the middle of the floor. */
  const middle = (h, x, z) => { const a = min(max((x - h.x) * h.sin + (z - h.z) * h.cos, h.spine[0]), h.spine[1]); return [h.x + h.sin * a, h.z + h.cos * a]; };

  /** UVs of a band of tiles along a ring of points: metres to the first of them, the shorter way round. */
  const ringed = (ring) => { let all = 0; const s = ring.map((p, i) => (all += i && hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]))); return s.map((m) => 0.5 + min(m, all - m) / SPAN); };
  /** The same for what the tyres reach, `below` metres from the lip. */
  const sunk = (all, below) => [all, 0.5 + max(0, below) / 32];

  // ---- bowls: rings from the deck over the lip and down to the floor ----
  for (const bowl of HOLES) if (bowl.name === 'bowl') {
    const wall = bowl.wall.prims[0], foot = bowl.wall.u1, lip = outline(bowl), many = lip.length;
    const down = [{ grow: DECK.bowl, y: 0, nu: 0, ny: 1, s: wall.l + 1 }, ...(told ? [{ grow: 0.15, y: 0, nu: 0, ny: 1, s: wall.l + 0.2 }] : []), { grow: 0.02, y: 0, nu: 0, ny: 1, s: wall.l + 0.1 }], curve = cutRows(bowl.wall, [wall.l - 0.75, wall.l - 0.1]).reverse().map(({ s }) => { const o = along(wall, s); return { grow: o.u - foot, y: o.y, nu: o.nu, ny: o.ny, s }; });
    const inner = outline(bowl, -foot), floor = fine ? 5 : 3, tiles = ringed(lip);
    const tell = (j, s) => (s < wall.l - 0.1 && s > wall.l - 0.75 ? [tiles[j], 0.49 * (wall.l - 0.1 - s) / 0.65] : s > wall.l ? [s < wall.l + 0.15 ? 0.44 : 0, 0] : sunk(tiles[j], wall.l - s));
    const concrete = (x, z, y, s) => (s < wall.l - 0.1 && s > wall.l - 0.75 && s ? blend(TILE, DIRTY, told ? 0 : 0.35 * cloud(x + y, z, 60)) : blend(worn(CAST, x, z, 0.9), RUBBER, told ? 0 : 0.5 * exp(-(((s - 3) / 1.3) ** 2)) * cloud(x, z, 14)));
    const skin = (list) => { const r = list.map((o) => ({ ...o, ring: outline(bowl, o.grow) })); sheet('slab', r.length - 1, many, (i, j) => { const { y, nu, ny, s, ring: q } = r[i], [x, z, ox, oz] = q[j]; return [[x, y, z], [nu * ox, ny, nu * oz], concrete(x, z, y, s), 1 + y * 0.09, tell(j, s)]; }, true); };
    g.casts(true); skin(curve); g.casts(false); skin(down);
    sheet('slab', floor, many, (i, j) => { const [x, z] = inner[j], [mx, mz] = middle(bowl, x, z), px = mix(x, mx, i / floor), pz = mix(z, mz, i / floor); return [[px, bowl.floor, pz], [0, 1, 0], concrete(px, pz, 0, 0), 0.72 + 0.12 * i / floor, sunk(tiles[j], wall.l + hypot(px - x, pz - z))]; }, true);
    tube([...lip, lip[0]].map(([x, z, ox, oz]) => [x + 0.04 * ox, -0.045, z + 0.04 * oz]), 0.055, 'plate', ZINC, fine ? 6 : 4); // coping, a finger's breadth proud: the tyres do not feel it
  }

  // ---- skate pools: the deck, a band of tiles below the coping, and plaster ----
  const plaster = (x, z, y, s) => (s > 0.08 && s < 0.42 ? blend(told ? 0x4493a8 : (x * 6.7 | 0) + (z * 6.7 | 0) & 1 ? 0x58a9bd : 0x2c7c98, DIRTY, told ? 0 : 0.25 * cloud(x + y, z, 60)) : blend(worn(PLASTER, x, z, 0.3), RUBBER, told ? 0 : 0.6 * exp(-(((s - 2.2) / 1.1) ** 2)) * cloud(x, z, 14)));
  for (const pool of HOLES) if (pool.name === 'pool') {
    const rim = outline(pool), many = rim.length, tiles = ringed(rim), bends = fine ? 14 : 10, near = {}, cut = [0.004, 0.076, 0.084, 0.416, 0.424];
    /** The place s metres down the wall from a point of its edge, or a share t of the way from the tiles to the floor. */
    const down = ([x, z, ox, oz], i) => {
      let d = 0, y = 0, s = 0;
      for (let k = 0; k < 6; k++) { // the depth is that of the place itself
        const { depth } = poolFloor(pool, x - ox * d, z - oz * d), rise = POOL_R - depth, steep = acos(rise / POOL_R), last = cut.at(-1);
        s = i < cut.length ? cut[i] : mix(last, POOL_R * steep, (i - cut.length + 1) / bends);
        const a = steep - s / POOL_R;
        d = poolFoot(depth) - POOL_R * sin(a); y = rise - POOL_R * cos(a);
      }
      return [x - ox * d, y, z - oz * d, s];
    };
    g.casts(true);
    sheet('slab', cut.length - 1 + bends, many, (i, j) => { const [x, y, z, s] = down(rim[j], i), n = contact(x + rim[j][2] * -1e-6, y, z + rim[j][3] * -1e-6, near); return [[x, y, z], [n.x, n.y, n.z], plaster(x, z, y, s), 1 + y * 0.34 / pool.deep, s > 0.08 && s < 0.42 ? [tiles[j], 0.49 * (s - 0.08) / 0.34] : sunk(tiles[j], s)]; }, true);
    const bed = rim.map((p) => down(p, cut.length - 1 + bends)), across = fine ? 6 : 2;
    sheet('slab', across, many, (i, j) => { const [bx, , bz, s] = bed[j], [mx, mz] = middle(pool, bx, bz), x = mix(bx, mx, i / across), z = mix(bz, mz, i / across), { depth, slope } = poolFloor(pool, x, z), l = hypot(1, slope); return [[x, -depth, z], [slope / l * pool.sin, 1 / l, slope / l * pool.cos], plaster(x, z, 0, 9), 0.66 + 0.14 * i / across, sunk(tiles[j], s + hypot(x - bx, z - bz))]; }, true);
    g.casts(false);
    const decks = [DECK.pool, 0.3, 0.02].map((grow) => outline(pool, grow));
    sheet('slab', 2, many, (i, j) => { const [x, z] = decks[i][j]; return [[x, 0, z], [0, 1, 0], worn(i ? 0xcfd2cc : CAST, x, z, 0.8)]; }, true);
    tube([...rim, rim[0]].map(([x, z, ox, oz]) => [x + 0.04 * ox, -0.04, z + 0.04 * oz]), 0.05, 'concrete', 0xc9ccc4, fine ? 8 : 4); // coping
    g.set(mat('plate', 0x4a4d4e)).in(aim([pool.x, 0.004 - pool.deep, pool.z], [0, 1, 0]), () => g.lathe([[0.16, 0], [0, 0]], fine ? 16 : 8)); // the drain
  }

  // Only what faces the sun throws a shadow, and no wall of a pit on the sun's side does. A curtain in the ground behind the edges throws it: nobody sees it.
  g.casts(true);
  for (const pit of HOLES) { const edge = outline(pit, 0.02); sheet('concrete', 1, edge.length, (i, j) => { const [x, z, ox, oz] = edge[j]; return [[x, i ? pit.floor : 0, z], [ox, 0, oz], BLACK]; }, true); }
  g.casts(false);

  // ---- pits: a kerb, the layers of the road, then rock, into the dark ----
  for (const pit of HOLES) if (pit.cliff) {
    const depths = [0, 0.3, 0.31, 0.8, 0.82, ...steps(2, -pit.floor, fine ? 16 : 6)], step = fine ? 1 : 2.4, edge = outline(pit, 0, step), n = edge.length, kerb = outline(pit, DECK.void, step);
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
