// Everything painted on the ground or rubbed onto it: the paint of the map, what belongs to its strips, tracks, circles, ramps and lanes, and the marks of tyres.
import { Ry, Tr, curve, mm } from './builder.js';
import { program, VERTEX_SIZE } from './gl.js';
import { strokes } from './livery.js';
import { mat } from './look.js';
import { LOT, MAP, PAINTS } from './map.js';
import { Strips } from './marks.js';
import { rng } from './noise.js';
import { surfaceShaders } from './shaders.js';
import { LANES, frame } from './park.js';
import { COVERED } from './terrain.js';
import { CIRCLES, CONTAINER, CONTAINERS, FEATURES, STRIPS, TRACKS, bare, kerbs } from './world.js';

const { PI, abs, ceil, cos, floor, hypot, max, min, round, sin, sqrt } = Math, paints = {}, paint = (color) => paints[color] ??= mat('line', color); // each colour one object
const [WHITE, GREY, YELLOW, ORANGE, RED, BLACK] = ['white', 'grey', 'yellow', 'orange', 'red', 'black'].map((name) => paint(PAINTS[name]));
const RUBBER = mat('scuff', 0x1f1e1e);
const LOW = 0.005; // metres above what a mark lies on

/** All that is painted, then the rubber over it. g: Strips of marks.js. quality.fine: how closely curves are followed and how much detail the ends and the wear get. */
export function addLines(g, quality) {
  const rand = rng(45), between = (a, b) => a + (b - a) * rand(), { fine } = quality;
  /** Paint from a to b, both [x, z]. left: how much of it is still there; it differs from place to place, and the ends go first. */
  function line(a, b, width, color, left = 0.8, y = LOW) {
    const long = hypot(b[0] - a[0], b[1] - a[1]), n = ceil(long / (fine ? 5 : 12)), end = min(0.05, long / 4) / long, some = () => max(0.05, min(1, left + between(-0.13, 0.13)));
    const at = (t, much) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, much, y, width / 2], inner = Array.from({ length: n - 1 }, (_, i) => at((i + 1) / n, some()));
    g.strip(color, fine ? [at(0, left - 0.35), at(end, some()), ...inner, at(1 - end, some()), at(1, left - 0.35)] : [at(0, some()), ...inner, at(1, some())], rand());
  }
  /** The same line twice: what is left of the old one, and a newer one laid over it by eye. */
  function renewed(a, b, width, color, left, y) {
    const off = () => between(0.03, 0.09) * (rand() < 0.5 ? -1 : 1), dx = off(), dz = off();
    line([a[0] + dx, a[1] + dz], [b[0] + dx / 2, b[1] + dz / 2], width, color === WHITE ? GREY : color, left * 0.5, y);
    line(a, b, width, color, left, y);
  }
  /** Paint along points [x, z], but for where a ramp stands on it. */
  function along(points, width, color, left) {
    let run = [];
    const end = () => { if (run.length > 1) g.strip(color, run, rand()); run = []; };
    for (const [x, z] of points) if (!bare(x, z)) end(); else run.push([x, z, left + between(-0.15, 0.15), LOW, width / 2]);
    end();
  }
  /** Letters to be read by a rider coming along +z, their middle at (x, z). high: how high the ground is at a z. */
  const word = (text, x, z, size, color, left, high = () => LOW) => [...text].forEach((char, i) => {
    const half = 0.075 * size, seed = rand(), place = ([u, v]) => [x + (text.length / 2 - i) * 0.86 * size - 0.12 * size - u * size, z + (v - 0.5) * size];
    for (const stroke of strokes(char)) for (let k = 1; k < stroke.length; k++) {
      const a = place(stroke[k - 1]), b = place(stroke[k]), l = 2 * hypot(b[0] - a[0], b[1] - a[1]) / half, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; // a little longer at both ends: that fills the corners
      g.strip(color, [[a[0] - dx, a[1] - dz, left, high(a[1]), half], [b[0] + dx, b[1] + dz, left, high(b[1]), half]], seed);
    }
  });
  /** An arrow, its tip at the middle. */
  const arrow = (color, left) => {
    line([0, -4], [0, -1.2], 0.15, color, left);
    g.strip(color, [[0, -1.35, left, LOW, 0.4], [0, 0, left, LOW, 0.02]], rand());
  };
  const box = (w, l, width, color, left) => { for (const s of [-1, 1]) { line([s * w / 2, -l / 2], [s * w / 2, l / 2], width, color, left); line([-w / 2, s * l / 2], [w / 2, s * l / 2], width, color, left); } };

  const there = ({ x, z, yaw }, fn) => g.in(mm(Tr(x, 0, z), Ry(yaw)), fn), left = (fresh) => (fresh.length ? between(...fresh) : fresh);

  // ---- the paint of the map, in its order ----
  const draw = {
    line({ from, to, width, color, fresh, renewed: share }) { (share && (share === 1 || rand() < share) ? renewed : line)(from, to, width, paint(color), left(fresh)); },
    curve({ points, width, color, fresh }) { // points about 3 m apart
      const n = round(points.reduce((sum, [x, z], i) => sum + (i && hypot(x - points[i - 1][0], z - points[i - 1][1])), 0) / 3.25);
      along(Array.from({ length: n + 1 }, (_, i) => curve(points, i / n)), width, paint(color), left(fresh));
    },
    word(o) { there(o, () => word(o.text, 0, 0, o.size, paint(o.color), left(o.fresh))); },
    arrow(o) { there(o, () => arrow(paint(o.color), left(o.fresh))); },
    box(o) { there(o, () => box(...o.size, o.width, paint(o.color), left(o.fresh))); },
    crosses(o) { // to set cones by; none on a ramp or in the drift circles
      const at = frame(o), [wide, long] = o.count;
      for (let i = 0; i < wide; i++) for (let k = 0; k < long; k++) {
        const [x, z] = at(k * o.step, i * o.step);
        if ((o.share < 1 && rand() >= o.share) || !bare(x, z) || CIRCLES.some((c) => hypot(x - c.x, z - c.z) <= c.radii[1] + 1)) continue;
        const u = between(-0.08, 0.08), v = between(-0.08, 0.08), much = left(o.fresh), r = between(0.3, 0.42);
        there({ x, z, yaw: o.yaw }, () => { line([u - r, v], [u + r, v], 0.1, WHITE, much); line([u, v - r], [u, v + r], 0.1, WHITE, much); });
      }
    },
    doughnuts() {}, // rubber, below
  };
  for (const o of MAP.paint) draw[o.type](o);

  // ---- what belongs to the things of the map ----
  for (const { x, z, y, yaw, length } of CONTAINERS) if (!y) there({ x, z, yaw }, () => box(CONTAINER.width + 0.7, length + 0.7, 0.1, YELLOW, 0.45));
  for (const [x, z] of MAP.cones) line([x, z - 0.17], [x, z + 0.17], 0.34, WHITE, 0.45); // where the cones belong
  for (const { x, z, radii } of CIRCLES) for (const r of radii) { const n = ceil(sqrt(r) * (fine ? 30 : 15)); along(Array.from({ length: n + 1 }, (_, i) => [x + r * sin(i / n * 2 * PI), z + r * cos(i / n * 2 * PI)]), 0.14, ORANGE, 0.66); }

  for (const f of FEATURES) there(f, () => { // in front of each ramp its run-up lane, or a scale along it, or one down its far side for stoppies
    if (f.marks === 'stoppie') {
      const { u0, u1, y0 } = f.prims.at(-1), half = f.width / 2 - 0.6, high = (u) => y0 * (u1 - u) / (u1 - u0) + 4 * LOW; // strips lie level: this keeps their upper edge out of the slope
      word('STOPPIE', 0, -9, 1, WHITE, 0.75);
      for (let u = 0; u < u1 - u0; u += 5) { line([-half, u0 + u], [half, u0 + u], 0.14, u % 10 ? WHITE : ORANGE, 0.75, high(u0 + u)); if (u && u % 10 === 0) word(String(u), 0, u0 + u - 1.4, 1.4, WHITE, 0.8, high); }
    }
    if (f.marks === 'scale') for (const { u0, u1, y0, ty } of f.prims) { // where it is flat
      if (ty !== 0) continue;
      for (let u = 5; u < u1; u += 5) if (u > u0) line([-f.width / 2, u], [f.width / 2, u], 0.12, u % 10 ? WHITE : ORANGE, 0.7, y0 + LOW);
      for (const s of [-1, 1]) line([s * (f.width / 2 - 0.12), u0], [s * (f.width / 2 - 0.12), u1], 0.1, WHITE, 0.6, y0 + LOW);
    } else if (f.marks !== 'landing') for (const s of [-1, 1]) for (let i = 0; i < 6; i++) line([s * f.width / 2, -2.05 - i * 2], [s * f.width / 2, -0.95 - i * 2], 0.12, YELLOW, between(0.4, 0.85));
  });

  for (const o of STRIPS) there(o, () => { // a wheelie strip, and the box to stop in on the front wheel
    const { width, length, box: stop } = o, half = width / 2, across = (u, w, thick, color, left) => line([-w / 2, u], [w / 2, u], thick, color, left);
    for (const s of [-1, 1]) renewed([s * half, 0], [s * half, length], 0.14, WHITE, 0.78);
    for (let u = 0; u <= length; u += 5) if (u % 25) across(u, 1.2, 0.12, WHITE, 0.7); else across(u, width, 0.25, ORANGE, 0.75);
    for (let u = 25; u <= length; u += 25) word(String(u), 0, u - 2.6, 2.4, WHITE, 0.8);
    for (let i = 1; i < 7; i++) across(length + 6 + stop * i / 7, width, 0.12, WHITE, 0.6);
    for (const u of [0, stop]) across(length + 6 + u, width, 0.3, YELLOW, 0.75);
    for (const s of [-1, 1]) line([s * half, length + 6], [s * half, length + 6 + stop], 0.3, YELLOW, 0.75);
  });

  for (const track of TRACKS) {
    const { line: lap, width } = track, half = width / 2, beside = (p, out) => [p.x - p.tz * out, p.z + p.tx * out]; // out > 0: to the right
    for (const { red, ends } of kerbs(track)) { const left = between(0.6, 0.95); g.strip(red ? RED : WHITE, ends.map((at) => [...at, left, LOW, 0.425]), rand()); }
    const start = max(0, lap.findIndex((p, i) => !p.dirt && lap.at(i - 1).dirt)), tar = [[]]; // the stretches of asphalt; with no dirt it is one, all the way round
    for (let i = 0; i <= lap.length; i++) { const p = lap[(start + i) % lap.length]; if (!p.dirt) tar.at(-1).push(p); else if (tar.at(-1).length) tar.push([]); }
    for (const s of [-1, 1]) for (const run of tar) along(run.map((p) => beside(p, s * half)), 0.16, WHITE, 0.75);
  }
  for (const o of MAP.objects) if (o.type === 'grid') there(o, () => { // a chequered line, and behind it eight places in two rows
    const n = 2 * round(o.width), out = o.width / 2 - 2.2;
    for (let i = 0; i < 2 * n; i++) { const row = i < n ? 0 : 1, x = 0.25 - n / 4 + (i % n) * 0.5, z = row * 0.5; g.strip((i + row) % 2 ? BLACK : WHITE, [[x, z - 0.25, 0.75, LOW, 0.25], [x, z + 0.25, 0.75, LOW, 0.25]], 0.3); }
    for (let i = 0; i < 8; i++) { const x = i % 2 ? -out : out, z = -3 - i * 3.5; line([x - 0.86, z], [x + 0.86, z], 0.12, WHITE, 0.7); for (const s of [-1, 1]) line([x + s * 0.8, z - 1.05], [x + s * 0.8, z], 0.12, WHITE, 0.7); }
  });
  for (const o of LANES) there(o, () => { // where one rides into the stunt park
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) line([s * o.width / 2, -2.3 - i * 2], [s * o.width / 2, -1.2 - i * 2], 0.14, YELLOW, between(0.55, 0.9));
    word(o.text, 0, -9, 1.5, WHITE, 0.75);
  });
  if (fine > 1 && !COVERED) for (let k = 0; k < 50; k++) { // covers of drains and cables; MARKED in photo/asphalt.js draws them, each with its middle on a whole metre
    const x = round(between(-LOT, LOT) * 0.94), z = round(between(-LOT, LOT) * 0.94);
    if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => bare(x + a * 0.6, z + b * 0.6))) g.strip(RUBBER, [[x, z - 0.32, 1, LOW, 0.32], [x, z + 0.32, 1, LOW, 0.32]], rand());
  }
  addRubber(g, quality);
}

/** What tyres left, one tyre wide. The broad dark bands of many laps are in detail/lot.js, the odd arc in detail/cracks.js. */
function addRubber(g, { fine }) {
  const rand = rng(46), between = (a, b) => a + (b - a) * rand(), side = () => (rand() < 0.5 ? -1 : 1);
  /** Points [x, z], faint at the start and, unless the wheel stopped there, at the end. dark: 0..1; half: half the width of the mark. */
  const rub = (points, dark, half = between(0.045, 0.07), stop = false) => {
    const last = points.length - 1;
    g.strip(RUBBER, points.map(([x, z, y = LOW], i) => [x, z, dark * min(1, 3 * i / last, stop ? 1 : 2.5 * (1 - i / last)) * between(0.8, 1.1), y, half]), rand());
  };
  /** A wheel that slides on from (x, z) for `long` metres, turning by `bend` (1/m) and wandering a little. */
  const slide = (x, z, yaw, long, dark, { bend = 0, half, stop, pair } = {}) => {
    const step = min(fine ? 1.2 : 2, (fine ? 0.35 : 0.5) / sqrt(abs(bend) + 1e-4), long / 3), n = ceil(long / step), one = [], two = [];
    for (let i = 0; i <= n; i++) {
      one.push([x, z]);
      if (pair) two.push([x + cos(yaw) * pair, z - sin(yaw) * pair]); // the other wheel of a car, or the rear one stepping out
      yaw += bend * step + between(-0.012, 0.012); x += sin(yaw) * step; z += cos(yaw) * step;
    }
    rub(one, dark, half, stop);
    if (pair) rub(two, dark * between(0.6, 1), half, stop);
  };
  const spin = (x, z, r, turns, dark) => slide(x + r, z, 0, turns * 2 * PI * r, dark, { bend: -1 / r, half: between(0.06, 0.1) }); // a doughnut

  for (const { x, z, radii: [a, b] } of CIRCLES) {
    for (let k = 0; k < (fine ? 15 : 7); k++) { // drifts between the circles, some with both wheels
      const r = between(a + 0.8, b - 0.8), at = between(0, 2 * PI), cx = x + between(-0.8, 0.8), cz = z + between(-0.8, 0.8), turn = side();
      slide(cx + r * sin(at), cz + r * cos(at), at + turn * PI / 2, r * between(0.6, 3.6), between(0.35, 0.95), { bend: turn / r, half: between(0.05, 0.085), pair: rand() < 0.35 && between(0.12, 0.3) });
    }
    for (let k = 0; k < 4; k++) spin(x + between(-3, 3), z + between(-3, 3), between(1.3, 2.4), between(0.9, 2.6), between(0.5, 1));
  }
  for (const { type, x, z, count } of MAP.paint) if (type === 'doughnuts') for (let k = 0; k < count; k++) spin(x + between(-2, 2), z + between(-2, 2), between(1.1, 2.6), between(0.8, 2.2), between(0.4, 0.95));

  for (const f of FEATURES) if (f.marks !== 'landing' && f.marks !== 'scale') for (let k = 0; k < 4; k++) { // brakes before a ramp; too late, or for fun
    const back = between(4, 15), v = between(-0.4, 0.4) * f.width;
    slide(f.x - f.sin * back + f.cos * v, f.z - f.cos * back - f.sin * v, f.yaw, between(1.5, back - 1), between(0.3, 0.8), { stop: rand() < 0.6, bend: between(-0.02, 0.02) });
  }
  for (const f of FEATURES) g.in(mm(Tr(f.x, 0, f.z), Ry(f.yaw)), () => { // on the ramps themselves
    const [lip] = f.prims, on = (from, to, v, dark) => {
      const n = lip.R ? 9 : 2;
      rub(Array.from({ length: n + 1 }, (_, i) => {
        const u = from + (to - from) * i / n;
        if (!lip.R) return [v, u, lip.y0 + (lip.y1 - lip.y0) * u / lip.u1 + LOW * 1.2];
        const a = lip.angle * u, q = lip.R - LOW;
        return [v, q * sin(a), lip.R - q * cos(a)];
      }), dark);
    };
    for (let k = 0; k < (lip.R ? 5 : f.marks === 'landing' ? 6 : 0); k++) {
      const v = between(-0.36, 0.36) * f.width;
      if (lip.R) on(between(0, 0.5), 0.995, v, between(0.25, 0.7)); else { const u = between(0.45, 0.98) * lip.u1; on(u, u - between(0.8, 2.6), v, between(0.5, 0.95)); }
    }
  });

  for (const o of STRIPS) for (let k = 0; k < 12; k++) slide(...frame(o)(o.length + between(-6, 12), between(0.42, -0.42) * o.width), o.yaw + between(-0.02, 0.02), between(2, 9), between(0.4, 1), { stop: true });
  if (fine < 2) return;

  // What thirty years have left: faint arcs all over the lot, and on a track the lines of everybody who was there, darkest where they brake.
  if (!COVERED) for (let k = 0; k < 260; k++) {
    const x = between(-LOT, LOT) * 0.95, z = between(-LOT, LOT) * 0.95, car = rand() < 0.4;
    if (bare(x, z)) slide(x, z, between(0, 2 * PI), between(3, 20), between(0.2, 0.75) * between(0.5, 1), { bend: side() * between(0, 0.16) * rand(), half: car ? between(0.07, 0.1) : undefined, pair: car && between(1.35, 1.55), stop: rand() < 0.3 });
  }
  for (const { line: lap, width } of TRACKS) {
    const at = (i) => lap[i % lap.length], mean = (i, n) => { let sum = 0; for (let k = -n; k <= n; k++) sum += at(i + k + lap.length).bend; return sum / (2 * n + 1); };
    for (let k = 0; k < 150; k++) {
      const from = floor(between(0, lap.length)), brakes = abs(mean(from + 7, 3)) > 0.03 && abs(mean(from, 3)) < 0.02, long = floor(brakes ? between(4, 9) : between(5, 26)), off = between(-1.4, 1.4) * rand(), dark = brakes ? between(0.6, 1) : between(0.25, 0.7), half = between(0.045, 0.1), run = [];
      for (let i = from; i < from + long && !at(i).dirt; i++) { // wide into a corner, close to the inside, wide out of it, as in detail/lot.js
        const p = at(i), out = max(0.4 - width / 2, min(width / 2 - 0.4, max(-2.7, min(2.7, (mean(i, 8) - mean(i, 3)) * 60)) + off));
        run.push([p.x - p.tz * out, p.z + p.tx * out]);
      }
      if (run.length > 2) rub(run, dark, half, brakes && rand() < 0.3);
    }
  }
}

/** The marks as an effect of scene.js: drawn over the solid world and under everything that flies. */
export function createLines(gl, quality) {
  const g = Strips();
  addLines(g, quality);
  const { vertices, indices } = g.mesh(), plain = program(gl, ...surfaceShaders(quality, { mark: true, plain: true })), marks = program(gl, ...surfaceShaders(quality, { mark: true }), { late: true }), vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  [[3, gl.FLOAT, 0], [4, gl.BYTE, 12], [2, gl.UNSIGNED_SHORT, 16], [4, gl.UNSIGNED_BYTE, 20]].forEach(([size, type, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, true, VERTEX_SIZE, offset); });
  gl.enableVertexAttribArray(4);
  gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, VERTEX_SIZE, 24);
  gl.bindVertexArray(null);
  return { triangles: indices.length / 3, update() {}, draw() {
    (marks.done ? marks : plain).use();
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
  } };
}
