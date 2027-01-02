// The ramps and pads one can ride on. Their faces are exactly what physics uses; what carries them is only looks: cast concrete, or a frame with plywood on it.
import { Ry, TAU, Tr, add, blend, cross, mix, mm, mul, norm, steps, sub } from './builder.js';
import { strokes } from './livery.js';
import { SURFACE } from './look.js';
import { rng } from './noise.js';
import { BASE, EDGE, SPAN } from './photo/stone-look.js';
import { createClouds } from './textures.js';
import { FEATURES } from './world.js';

const { sin, cos, abs, sign, PI, min, max, sqrt, ceil, round, exp } = Math;
const YELLOW = 0xf0b41c, BLACK = 0x17181a, WHITE = 0xd6d2c6, RED = 0xa8402f, RUBBER = 0x2a2724, DIRT = 0x2b2621, DARK = 0x2a251f, ZINC = 0xa9adad, STEEL = 0xc6c1b8, TIMBER = 0xa8977b, CAST = 0xd8d2c6;

// What one rides on: its surface, its colours new and old, dirty and where the tyres go; and how a colour of the map's own ages into the last three.
const DECKS = {
  slab: { tint: [0xe2dfd8, 0xc8c4bb, 0x858075, 0x55514b], ages: [0x8f887c, 0xa8a296, 0x4a4641] },
  wood: { tint: [0xcdb088, 0xab9c84, 0x8b7e6a, 0x534c43], ages: [0x8b7e6a, 0x8b7e6a, 0x534c43] },
  film: { tint: [0x5f5145, 0x74685c, 0x8c8378, 0xa8a094], ages: [0x8c8378, 0x8c8378, 0xa8a094] },
};
/** What a ramp is built of, from its look in the map. body: what carries the deck, cast concrete, a frame of steel or timber, a frame behind painted boards, or the steel edge of a pad. */
function built({ look: { deck: { surface, color }, body, ...look } }) {
  const { tint, ages: [old, dirty, tyre] } = DECKS[surface];
  return { ...look, deck: surface, tint: color === null ? tint : [color, blend(color, old, 0.25), dirty, tyre], body: body ?? (surface === 'slab' ? 'cast' : 'steel') };
}
/** Whether the flat top of ramp i lies in that of an earlier one, which has it already: as in a funbox, two that cross. */
const crossed = (i) => {
  const { x, z, sin: s, cos: c, width, prims: [, top] } = FEATURES[i];
  return !!top && top.ty === 0 && FEATURES.slice(0, i).some((f) => f.prims[1]?.ty === 0 && abs(f.prims[1].y0 - top.y0) < 1e-6 && [[top.u0, 1], [top.u0, -1], [top.u1, 1], [top.u1, -1]].every(([u, k]) => {
    const dx = x + s * u + c * k * width / 2 - f.x, dz = z + c * u - s * k * width / 2 - f.z, ahead = dx * f.sin + dz * f.cos;
    return ahead > f.prims[1].u0 - 1e-6 && ahead < f.prims[1].u1 + 1e-6 && abs(dx * f.cos - dz * f.sin) < f.width / 2 + 1e-6;
  }));
};

const PS = [], NS = [], CS = [], IS = [], TS = [], OPEN = 0xff << 24; // for pour(): points, normals, colours, indices and uvs, used again and again; and the whole sky above
const NONE = [], UP = [0, 1, 0], DOWN = [0, -1, 0];
const ORIGIN = [0, 0], flat = (ps) => ps.map(() => ORIGIN); // only surfaces with art or holes read the UVs
const long = (p) => (p.R ? p.R * p.angle : p.l);
/** Where one is after s metres along a face: forward, up, and the normal there, as physics has them. */
function at(p, s) {
  if (!p.R) return [mix(p.u0, p.u1, s / p.l), mix(p.y0, p.y1, s / p.l), -p.ty, p.tu];
  const a = s / p.R;
  return [p.R * sin(a), p.R * (1 - cos(a)), -sin(a), cos(a)];
}

/** One ramp in its own space: x forward, y up, z across. v, across: how the detail's tiles lie on it, as every sheet of plywood is one: V after s metres on a face, and where one begins across. */
function addRamp(g, { prims, width, length }, kind, fine, rand, tile, v, across) {
  const half = width / 2, { body, tint, told } = kind, wooden = kind.deck !== 'slab', { data: clouds } = createClouds(), here = rand() * 256;
  const paint = told ? BASE.indexOf(kind.deck) / 4 + 0.02 : 0; // what the paint on the deck lies on
  let surface = 0;
  const use = (name) => { surface = SURFACE[name]; return g; };
  const send = (ps, ns, color, open, is, ts) => g.shade(open).set({ surface, color }).emit(ps, ns, ts || flat(ps), is, null, null, told && !!ts);
  const quad = (ps, n, color, open = 1, ts) => send(ps, [n, n, n, n], color, open, [0, 1, 2, 0, 2, 3], ts);
  /** A band between two lines of points. a, b: the normal, colour and share of the sky along each, and the UVs if it has any. */
  const band = (as, bs, a, b = a) => { const n = as.length; send(as, as.map(() => a[0]), a[1], a[2], NONE, a[3]); send(bs, bs.map(() => b[0]), b[1], b[2], as.slice(1).flatMap((_, i) => [i - n, i + 1 - n, i + 1, i - n, i + 1, i]), b[3]); };
  const span = (p, s0, s1) => steps(s0, s1, p.R ? ceil((s1 - s0) / sqrt(p.R * (fine ? 0.016 : 0.032))) : fine ? ceil((s1 - s0) / 1.6) : 1); // bends 2 mm at most between two points, or 4
  /** Rubber, for stone-look.js: most of it up the middle and near the lip. */
  const rub = (p, s, z) => min(0.03 + (0.25 + 0.5 * exp(-(((long(p) - s) / 1.3) ** 2)) + 0.3 * exp(-((s / 1.1) ** 2))) * exp(-((z / (0.3 * width)) ** 2)), 1), edge = (z) => 0.48 * max(0, 1 - (half - abs(z)) / EDGE);
  /** A part of a face, its corners at ss along it and zs across. */
  const block = (p, ss, zs, color, gap) => {
    const w = zs.length; let n = 0, m = 0;
    ss.forEach((s, i) => {
      const [u, y, nx, ny] = at(p, s);
      zs.forEach((z, j) => {
        const k = n++, o = k * 3;
        PS[o] = u; PS[o + 1] = y; PS[o + 2] = z;
        NS[o] = nx; NS[o + 1] = ny; NS[o + 2] = fine && body === 'cast' && abs(z) > half - 1e-6 ? sign(z) * 0.6 : 0; // cast edges look rounded; they are not
        CS[k] = color(s, z) | OPEN;
        if (told) { TS[k * 2] = gap ? 0 : edge(z); TS[k * 2 + 1] = rub(p, s, z); }
        if (i && j) { IS[m] = IS[m + 3] = k - w - 1; IS[m + 1] = k - w; IS[m + 2] = IS[m + 4] = k; IS[m + 5] = k - 1; m += 6; }
      });
    });
    g.set({ surface, color: 0 }).pour(PS, NS, CS, n, IS, m, told && TS);
  };

  // where the tyres go: bands along the ramp that come and go, most of them near its middle
  const tracks = Array.from({ length: fine ? min(1.5 + width * 0.4, 5) | 0 : 0 }, () => ({ z: (rand() + rand() + rand() - 1.5) * 0.5 * width, w: 0.05 + 0.08 * rand(), k: 0.3 + 0.55 * rand(), a: 6 * rand(), f: 0.6 + 1.2 * rand() })).filter((t) => abs(t.z) < half - 0.2);
  const lines = [...(fine && body === 'cast' ? [0.04 - half, half - 0.04] : NONE), ...(told ? [EDGE - half, half - EDGE] : NONE), ...tracks.flatMap(({ z, w }) => [z - w, z, z + w]), ...(fine ? steps(-half, half, max(2, round(width / 1.5))).slice(1, -1) : width > 2 ? [-0.3, 0, 0.3].map((k) => k * width) : NONE)].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > 0.015);
  const wear = (s, z) => { if (told) return 0; let most = max(0, 0.3 - 1.8 * (z / width) ** 2); for (const t of tracks) { const near = 1 - abs(z - t.z) / t.w; if (near > 0) most = max(most, t.k * near * (0.6 + 0.4 * sin(s * t.f + t.a))); } return most; };
  const stain = (s, z) => (told ? 0 : fine ? (clouds[(s * 12 + here & 255) << 8 | z * 29 + here & 255] / 130 - 0.65) * (wooden ? 1 : 0.5) : 0.25);

  const outline = prims.flatMap((p, i) => (p.R ? span(p, 0, long(p)) : [0, p.l]).slice(i ? 1 : 0).map((s) => at(p, s))), top = outline.at(-1)[1];
  const height = (u) => { const i = max(1, outline.findIndex((o) => o[0] >= u - 1e-9)), [a, b] = [outline[i - 1], outline[i]]; return mix(a[1], b[1], (u - a[0]) / (b[0] - a[0])); };

  // the faces one rides on: a steel plate at the foot, sheets or slabs, stripes and a steel lip
  const rim = body === 'pad' ? 0.06 : 0, ends = [-half, ...(fine ? lines : NONE), half], plate = rim ? 0 : 0.28; // pads have their long edges in steel
  g.casts(true);
  prims.forEach((p, i) => {
    if (kind.crossed && i === 1) return; // the other half of the funbox has this one already
    const L = long(p), last = i === prims.length - 1, s0 = i ? 0 : plate, s1 = L - (p.R ? 0.4 : !last ? 0 : top > 0.01 ? 0.06 : plate), steel = (s, z) => blend(STEEL, RUBBER, wear(s, z) + 0.6 * stain(s, z));
    use('plate');
    if (s0) block(p, span(p, 0, s0), ends, steel);
    if (s1 < L) block(p, [p.R ? L - 0.06 : s1, L], ends, steel);
    if (rim) for (const k of [-half, half - rim]) block(p, span(p, 0, L), [k, k + rim], () => blend(STEEL, 0xf4f4f2, rand())); // scraped bright here and there

    const cuts = [s0], sides = [rim - half];
    if (fine && wooden) {
      for (let k = ceil(v(p, s0) / tile); k * tile < v(p, s1); k++) { let a = s0, b = s1; for (let n = 0; n < 20; n++) { const m = (a + b) / 2; if (v(p, m) < k * tile) a = m; else b = m; } if (min(a - s0, s1 - a) > 0.02) cuts.push(a); }
      for (let z = across + ceil((-half - across) / tile) * tile; z < half - 0.02; z += tile) if (z > 0.02 - half) sides.push(z);
    } else if (fine) {
      cuts.push(...steps(s0, s1, max(1, round((s1 - s0) / 3.2))).slice(1, -1)); sides.push(...steps(-half, half, max(1, round(width / 3))).slice(1, -1));
    }
    cuts.push(s1); sides.push(half - rim);
    use(kind.deck);
    const gap = wooden ? 0 : 0.006; // slabs have open joints
    for (let a = 1; a < cuts.length; a++) for (let b = 1; b < sides.length; b++) {
      const ss = span(p, cuts[a - 1] + (a > 1 && gap), cuts[a] - (a < cuts.length - 1 && gap)), z0 = sides[b - 1] + (b > 1 && gap), z1 = sides[b] - (b < sides.length - 1 && gap), own = blend(tint[0], tint[1], told && (wooden ? 0.5 : 0.2 * rand()) || (rand() < 0.12 ? 0 : 0.3 + 0.7 * rand()));
      block(p, ss, [z0, ...lines.filter((z) => z > z0 + 0.01 && z < z1 - 0.01), z1], (s, z) => blend(blend(own, tint[2], stain(s, z)), tint[3], wear(s, z)));
      if (gap && b > 1) block(p, ss, [z0 - 2 * gap, z0], () => DARK, true);
      if (gap && a > 1 && b === 1) block(p, [cuts[a - 1] - gap, ss[0]], [rim - half, half - rim], () => DARK, true);
    }
    if (!p.R) return;
    const n = round(width / 0.4), rows = fine ? 2 : 1, z = (k, t) => min(max(-half + (k + 0.6 * t) * width / n, -half), half); // warning stripes just below the lip, worn where the wheels leave it
    use(told ? 'mark' : 'line');
    for (let k = -1; k < n; k++) for (let j = 0; j < rows; j++) {
      [[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]].forEach(([m, t], i) => {
        const s = mix(s1, L - 0.06, t / rows), q = z(m, t / rows), [u, y, nx, ny] = at(p, s);
        PS.splice(i * 3, 3, u, y, q); NS.splice(i * 3, 3, nx, ny, 0); CS[i] = blend(k & 1 ? BLACK : YELLOW, tint[3], 1.4 * wear(s, q)) | OPEN;
        TS[i * 2] = paint + (t > 1 ? 0.2 : 0); TS[i * 2 + 1] = rub(p, s, q);
      });
      g.set({ surface, color: 0 }).pour(PS, NS, CS, 4, [0, 1, 2, 0, 2, 3], 6, told && TS);
    }
    const [u, y, nx, ny] = at(p, L), r = 0.03, q = r - 0.003, x = last ? -r : q * (1 - ny) / -nx, h = last ? (nx * r - q) / ny : -q; // the tube under it, 3 mm proud of the face and of the deck behind it
    use('plate'); g.casts(false).shade(1).set({ surface, color: ZINC }).tube([[u + x, y + h, -half], [u + x, y + h, half]], r, { seg: fine ? 8 : 5 }).casts(true);
  });

  // What carries it, on two sides and, where the ramp ends in the air, at the back. at: a point h metres along the wall, y up and `deep` into the ramp; edge: points enough to follow its upper edge.
  const deep = !fine ? 0.05 : body === 'boards' ? 0.03 : 0.18;
  const side = { at: (h, y, d) => [h, y, half - d], out: [0, 0, 1], from: 0, to: length, height, edge: outline.map((o) => o[0]) }, back = { at: (h, y, d) => [length - d, y, h], out: [1, 0, 0], from: -half, to: half, height: () => top, edge: [-half, half] };
  const each = (fn) => { g.both(() => fn(side)); if (top > 0.01) fn(back); };
  /** A strip along a wall, from a to b metres below its upper edge. */
  const rail = (w, a, b, d, color, open) => band(w.edge.map((h) => w.at(h, max(w.height(h) - a, 0), d)), w.edge.map((h) => w.at(h, max(w.height(h) - b, 0), d)), [w.out, color, open]);
  /** A bar in a wall between two of its points, `thick` metres into the ramp. */
  const bar = (w, a, b, wide, thick, d, color, open) => {
    const p = w.at(...a, d), q = w.at(...b, d), s = mul(norm(cross(sub(q, p), w.out)), wide / 2), into = mul(w.out, -thick);
    quad([sub(p, s), sub(q, s), add(q, s), add(p, s)], w.out, color, open);
    if (fine && thick) for (const k of [1, -1]) { const e = mul(s, k), c = add(p, e), f = add(q, e); quad([c, f, add(f, into), add(c, into)], norm(e), color, open * 0.7); }
  };
  /** Where a wall is at least y high, from and to. */
  const reach = (w, y) => { const hs = w.edge.flatMap((h, i) => { const a = w.edge[i - 1], ya = w.height(a ?? h), yb = w.height(h); return [...(i && (ya - y) * (yb - y) < 0 ? [mix(a, h, (y - ya) / (yb - ya))] : NONE), ...(yb >= y ? [h] : NONE)]; }); return hs.length > 1 && [hs[0], hs.at(-1)]; };
  /** Painted strokes. place: [point, normal] of what is a metres to the right and b up. */
  const write = (text, size, color, place) => [...text].forEach((char, i) => {
    for (const line of strokes(char)) for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]].map(([x, y]) => [(x - 0.31 + (i - (text.length - 1) / 2) * 0.86) * size, y * size]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = ceil(l / 0.25), tx = (b[0] - a[0]) / l * 0.07 * size, ty = (b[1] - a[1]) / l * 0.07 * size;
      for (let j = 0; j < n; j++) {
        const [c, d] = [j / n, (j + 1) / n].map((t) => [mix(a[0] - tx, b[0] + tx, t), mix(a[1] - ty, b[1] + ty, t)]), four = [[c[0] - ty, c[1] + tx], [c[0] + ty, c[1] - tx], [d[0] + ty, d[1] - tx], [d[0] - ty, d[1] + tx]].map((q) => place(...q));
        send(four.map((q) => q[0]), four.map((q) => q[1]), color, 1, [0, 1, 2, 0, 2, 3], told && [0, 1, 2, 3].map(() => [paint, 0.25]));
      }
    }
  });

  each((w) => { // dirt gathers along the walls
    use('scuff'); g.casts(false);
    const hs = steps(w.from, w.to, fine ? ceil((w.to - w.from) / 1.5) : 1);
    band(hs.map((h) => w.at(h, 0.004, 0.02)), hs.map((h) => w.at(h, 0.004, -0.05 - 0.13 * rand())), [UP, DIRT, 0.7], [UP, 0x5e5a54, 1]);
    g.casts(true);
  });
  if (body === 'cast' || body === 'pad') each((w) => {
    const low = rim ? 0 : 0.16, hs = fine ? w.edge.flatMap((h, i) => (i ? steps(w.edge[i - 1], h, ceil((h - w.edge[i - 1]) / 1.4)).slice(1) : [h])) : w.edge;
    const line = (y) => hs.map((h) => w.at(h, min(y, w.height(h)), 0)), onWall = (y) => told && low && hs.map((h) => [(h - w.from + 0.05) / SPAN, max(w.height(h) - y, 0) / SPAN]);
    use(rim ? 'plate' : 'concrete');
    if (low) band(line(0), line(low), [w.out, told ? 0xeeeff0 : 0x8f887a, 0.45, onWall(0)], [w.out, told ? 0xeeeff0 : CAST, 0.9, onWall(low)]);
    band(line(low), line(9), [w.out, low ? told ? 0xeeeff0 : CAST : ZINC, low ? 0.9 : 0.6, onWall(low)], [w.out, low ? told ? 0xeeeff0 : CAST : ZINC, low ? 0.9 : 0.6, onWall(99)]);
    if (low && fine && !told) { // chips off the edges
      use('mark'); g.casts(false);
      for (let k = 0; k < (w.to - w.from) / 1.2; k++) { const h = mix(w.from, w.to, 0.05 + 0.9 * rand()), a = 0.02 + 0.06 * rand(), d = 0.01 + 0.04 * rand(), below = rand() < 0.4, p = (x, y) => w.at(h + x, below ? y : w.height(h + x) - y, 0); if (w.height(h) > 0.2) quad([p(-a, 0), p(-a * 0.3, d), p(a * 0.6, d * 0.7), p(a, 0)], w.out, 0x8c8578, 1); }
      g.casts(true);
    }
  });
  else each((w) => {
    const steel = body !== 'timber', color = steel ? ZINC : TIMBER, wide = steel ? 0.05 : 0.09, beam = steel ? 0.1 : 0.15;
    // the dark inside, so that nobody looks through: each wall of it runs on to the corner
    const hs = w === back ? [0.03 - half, half - 0.03] : [...w.edge.filter((h) => top < 0.01 || h < length - 0.03), ...(top > 0.01 ? [length - 0.03] : NONE)], roof = (h) => (w === back ? height(length - deep) : height(h));
    use('wood'); band(hs.map((h) => w.at(h, 0, deep)), hs.map((h) => w.at(h, max(roof(h) - 0.008, 0), deep)), [w.out, DARK, 0.5], [w.out, DARK, 0.1]);
    g.casts(false);
    if (deep > 0.1) band(w.edge.map((h) => w.at(h, max(w.height(h) - 0.03, 0), 0)), w.edge.map((h) => w.at(h, max(roof(h) - 0.03, 0), deep)), [DOWN, DARK, 0.3]);
    rail(w, 0, 0.036, 0, blend(tint[0], 0x8a7355, 0.6), 0.9); // the edges of two sheets, one on the other
    if (body === 'boards') {
      if (told) use('mark');
      const tall = fine ? 0.19 : 0.45, piece = 1.7;
      for (let y = 0.012; ; y += tall) {
        const a = reach(w, y + 0.04), y1 = min(y + tall - 0.014, top > 0.01 ? w.height(w.to) - 0.04 : 9), b = a && y1 > y + 0.03 && reach(w, y1 + 0.0399);
        if (!b) break;
        for (let k = ceil((w.to - w.from) / piece); k > 0; k--) { // laid from the high end, in two colours, some of them new and bare
          const h1 = w.to - (k - 1) * piece, old = rand(), p = max(a[0], h1 - piece), q = min(a[1], h1), upper = (h) => [h, min(y1, w.height(h) - 0.04)];
          if (q <= p) continue;
          const ps = [[p, y], [q, y], upper(q), ...[b[1], b[0]].filter((h) => h > p && h < q).map(upper), upper(p)].map((c) => w.at(...c, 0.004));
          send(ps, ps.map(() => w.out), blend(kind.boards[k & 1], 0x8f8471, told ? old * 0.15 : old < 0.08 ? 1 : old * 0.5), min(1, 0.6 + y), ps.slice(2).flatMap((_, i) => [0, i + 1, i + 2]), told && ps.map(() => [BASE.indexOf('wood') / 4 + 0.02, old < 0.08 ? 1 : 0.5 * old]));
        }
      }
    } else {
      use(steel ? 'plate' : 'wood');
      rail(w, 0.036, beam, 0.012, color, 0.8);
      const [h0, h1] = reach(w, 0.26) || [0, 0], n = ceil((h1 - h0) / 1.3), feet = reach(w, 0.08), posts = steps(h0 + wide, h1 - wide / 2 - 0.02, n), under = (h, edge = w.height) => min(edge(h - wide / 2), edge(h + wide / 2)) - beam, axle = kind.wheels && w !== back ? min((reach(w, 0.75) || [0])[0] + 0.55, length - 0.4) : -9; // some came on wheels of their own
      if (n) bar(w, [feet[0], 0.035], [feet[1], 0.035], 0.07, 0.08, 0.006, color, 0.6);
      if (n) posts.forEach((h, i) => {
        const before = posts[i - 1];
        bar(w, [h, 0.07], [h, under(h)], wide, wide, 0.02, color, 0.75);
        if (!i) return;
        if (min(w.height(h), w.height(before)) > 0.4 && !(axle > before && axle < h)) bar(w, [before, i & 1 ? 0.09 : under(before)], [h, i & 1 ? under(h) : 0.09], wide * 0.8, 0, 0.03, color, 0.75);
        if (!fine) return;
        for (const k of [0.3, 0.75]) { const q = mix(before, h, k); bar(w, [q, 0], [q, under(q, roof)], wide, 0, deep - 0.004, 0x5a5147, 0.2); } // the next row of posts, in the dark
        const spot = mix(before, h, 0.25 + 0.5 * rand()), what = rand(); // what keeps it from walking away: sandbags and lumps of concrete
        if (w.height(spot) < 0.45 || abs(spot - axle) < 0.6) return;
        if (what < 0.25) for (const y of what < 0.08 ? [0.15, 0.29] : [0.15]) g.in(mm(Tr(...w.at(spot + 0.4 * (y - 0.15), y, 0.1)), Ry(w === back ? PI / 2 : 0)), () => { use('mark'); g.shade(0.6).set({ surface, color: [0x8f866c, 0x77786a, 0xa39d8d][rand() * 3 | 0] }).surf(7, 4, (a, b) => { const r = sqrt(sin(b * PI)), c = cos(b * PI); return [0.25 * sign(c) * sqrt(abs(c)), 0.085 * r * sin(a * TAU), 0.095 * r * cos(a * TAU)]; }, { solid: true }); });
        else if (what < 0.4) { use('barrier'); bar(w, [spot - 0.2, 0.2], [spot + 0.2, 0.2], 0.25, 0.16, 0.024, CAST, 0.6); }
        use(steel ? 'plate' : 'wood');
      });
      if (axle > 0 && fine) g.in(Tr(axle, 0.3, half - 0.09), () => { use('rubber'); g.shade(0.6).set({ surface, color: 0x242427 }).lathe([[0.15, -0.07], [0.27, -0.075], [0.3, -0.045], [0.3, 0.045], [0.27, 0.075], [0.15, 0.06]], 16); use('plate'); g.set({ surface, color: 0x8d8c86 }).lathe([[0.15, 0.04], [0.11, 0.01], [0.05, 0.03], [0, 0.03]], 16); });
      if (kind.wheels && w === back) { use('plate'); for (const k of [-1, 1]) bar(w, [k * 0.45, 0.1], [k * 0.03, 1], 0.07, 0.05, 0, 0x8a3b2c, 0.8); bar(w, [0, 0.93], [0, 1.12], 0.09, 0.06, 0, BLACK, 0.8); } // the drawbar, folded up
    }
    g.casts(true);
  });

  g.casts(false);
  if (kind.number) { use(told ? 'mark' : 'line'); const foot = sqrt(0.12 * prims[0].R), high = fine ? 0.003 : 0.0045; write(kind.number, 0.8, WHITE, (a, b) => { const [u, y, nx, ny] = at(prims[0], foot + b); return [[u + nx * high, y + ny * high, a], [nx, ny, 0]]; }); } // above the straight pieces a bend is made of, below the rubber of lines.js
  if (kind.ruler) for (const k of [-1, 1]) { // how high it is, every half metre
    use('mark');
    const high = max(...outline.map((o) => o[1])), from = round(10 * outline.find((o) => o[1] === high)[0] + 6.5) / 10, place = (a, b) => [[from + k * a, b, k * half], [0, 0, k]];
    for (let y = 0.5; y < high - 0.05; y += 0.5) quad([[0, y - 0.02], [0, y + 0.02], [y % 1 ? 0.16 : 0.3, y + 0.02], [y % 1 ? 0.16 : 0.3, y - 0.02]].map((q) => place(...q)[0]), [0, 0, k], 0x5c564e);
    for (let y = 1; y < high - 0.2; y++) write(String(y), 0.24, 0x5c564e, (a, b) => place(a + 0.48, y - 0.12 + b));
  }
  if (!prims[0].R && top > 0.01) { // the edge a jump may fall short of
    const n = round(width / 0.5), z = (k, t) => min(max(-half + (k + 0.6 * t) * width / n, -half), half);
    use('mark');
    for (let k = -1; k < n; k++) quad([[k, 0], [k + 1, 0], [k + 1, 1], [k, 1]].map(([m, t]) => back.at(z(m, t), top - 0.3 + 0.26 * t, 0)), back.out, blend(k & 1 ? RED : WHITE, 0x8f8471, told ? 0 : 0.4 * rand()), 1, told && [0, 0, 1, 1].map((t) => [(body === 'cast' ? 0 : 0.25) + 0.02 + 0.2 * t, 0.15]));
  }
}

export function addRamps(g, { fine }) {
  const rand = rng(17);
  FEATURES.forEach((f, i) => {
    const kind = { ...built(f), crossed: crossed(i), told: fine > 1 };
    const m = mm(Tr(f.x, 0, f.z), Ry(f.yaw - PI / 2)), wide = abs(m[8]) > 0.5 ? 0 : 2, ahead = 2 - wide, place = [f.x, 0, f.z], way = sign(m[ahead]); // the world's axes that run across the ramp and along it
    const tile = kind.deck === 'film' ? 1.5 : 1.25; // a sheet begins in the middle of a tile
    // the shader lays the detail with U level and V up the slope; on the flat V runs along the world's z
    const v = (p, s) => { const [u, y, nx] = at(p, s); return (nx > 0.03 || (nx > -0.03 && way < 0) ? u - y : u + y) + place[ahead] * way + tile / 2; };
    g.in(m, () => addRamp(g, f, kind, fine > 0, rand, tile, v, tile / 2 - place[wide] * sign(m[8 + wide])));
  });
}
