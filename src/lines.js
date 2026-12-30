// Everything painted on the ground or rubbed onto it: old bays and lanes, the start box, the wheelie strip, the track with its kerbs, and the marks of tyres.
import { Ry, Tr, curve, mm } from './builder.js';
import { program, VERTEX_SIZE } from './gl.js';
import { strokes } from './livery.js';
import { mat } from './look.js';
import { Strips } from './marks.js';
import { rng } from './noise.js';
import { surfaceShaders } from './shaders.js';
import { LANES } from './park.js';
import { CONTAINER, CONTAINERS, CORE, FEATURES, LOT, SKIDPADS, STRIP, TRACK, createCones, heightAt } from './world.js';

const { PI, abs, ceil, cos, hypot, max, min, sin, sqrt } = Math;
const [WHITE, GREY, YELLOW, ORANGE, RED, BLACK] = [0xc9c6bc, 0xa9a599, 0xc79a3a, 0xb8562c, 0x9c3527, 0x1c1c1d].map((color) => mat('line', color)); // paint that has been outside for years: white is 0.57 here
const RUBBER = mat('scuff', 0x1f1e1e);
const LOW = 0.005; // metres above what a mark lies on
const TAXI = [[-40, -78], [-35, -56], [-12, -45], [14, -31], [36, -4], [50, 24], [58, 50], [78, 62]];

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
    for (const [x, z] of points) if (heightAt(x, z)) end(); else run.push([x, z, left + between(-0.15, 0.15), LOW, width / 2]);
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
  /** An arrow on the lane, its tip at (x, z). */
  const arrow = (x, z, yaw, left) => g.in(mm(Tr(x, 0, z), Ry(yaw)), () => {
    line([0, -4], [0, -1.2], 0.15, WHITE, left);
    g.strip(WHITE, [[0, -1.35, left, LOW, 0.4], [0, 0, left, LOW, 0.02]], rand());
  });
  const box = (w, l, width, color, left) => { for (const s of [-1, 1]) { line([s * w / 2, -l / 2], [s * w / 2, l / 2], width, color, left); line([-w / 2, s * l / 2], [w / 2, s * l / 2], width, color, left); } };

  // ---- the middle: a lorry park once, then a place to train ----
  for (let i = 0; i < 25; i++) line([-76, -68 + i * 3.6], [-63, -72 + i * 3.6], 0.12, WHITE, between(0.2, 0.7)); // bays for lorries
  line([-62.7, -72.5], [-62.7, 14], 0.12, WHITE, 0.45);
  for (let i = 0; i < 8; i++) line([-33 + i * 3.2, 12], [-28 + i * 3.2, 25], 0.12, WHITE, between(0.2, 0.75));
  for (let i = 0; i < 25; i++) line([-74 + i * 2.5, 63], [-74 + i * 2.5, 73], 0.1, i % 3 ? WHITE : GREY, between(0.2, 0.75)); // and a double row for cars
  line([-74.5, 68], [-13.5, 68], 0.1, WHITE, 0.5);
  along(Array.from({ length: 61 }, (_, i) => curve(TAXI, i / 60)), 0.15, YELLOW, 0.42); // where aeroplanes were led to their stands, longer ago still
  for (const [x0, x1, z] of [[14, 76, -30], [-56, -14, -50], [14, 76, 20]]) { line([x0, z], [x1, z], 0.1, WHITE, 0.6); line([x0, z + 0.01], [x1, z - 0.01], 0.15, BLACK, 0.62); } // painted over when nobody needed them any more
  for (let x = -56; x < 76; x += 10) for (let z = -70; z < 60; z += 10) if (abs(x) > 12 && rand() < 0.8 && !heightAt(x, z) && hypot(x + 50, z - 40) > 15) { // crosses to set cones by, 10 m apart
    const at = [x + between(-0.08, 0.08), z + between(-0.08, 0.08)], left = between(0.35, 0.9), r = between(0.3, 0.42);
    line([at[0] - r, at[1]], [at[0] + r, at[1]], 0.1, WHITE, left); line([at[0], at[1] - r], [at[0], at[1] + r], 0.1, WHITE, left);
  }

  line([0, -64], [0, 48], 0.18, YELLOW, 0.72); // runway centre line, from the start box to the quarter-pipe
  for (const s of [-1, 1]) {
    for (const edge of [CORE - 1.6, LOT - 1.6]) { line([s * edge, -edge], [s * edge, edge], 0.16, YELLOW, edge > CORE ? 0.6 : 0.5); line([-edge, s * edge], [edge, s * edge], 0.16, YELLOW, edge > CORE ? 0.6 : 0.5); }
    renewed([s * 1.2, -68], [s * 1.2, -64], 0.12, WHITE, 0.8); // start box
    renewed([-1.26, -66 + s * 2], [1.26, -66 + s * 2], 0.12, WHITE, 0.8);
    for (let z = -60; z < 48; z += 10) { line([s * 5, z], [s * 5, z + 3], 0.12, WHITE, between(0.45, 0.8)); line([s * 5, z], [s * 6.3, z], 0.12, WHITE, between(0.5, 0.85)); } // the lane, marked every 10 m
  }
  for (let z = -40; z < 48; z += 20) line([-5, z], [5, z], 0.12, WHITE, between(0.4, 0.7));
  for (let k = 1; k < 6; k++) word(String(k * 20), 7.4, -60 + k * 20, 0.9, WHITE, 0.65);
  for (const [x, z] of [[2.6, -44], [2.6, 6], [24, -26], [-56, -46], [-56, -10]]) arrow(x, z, 0, between(0.45, 0.75));

  for (const [x, from, to] of [[-49, -70, 16], [36, -56, 12], [48, -56, 12]]) for (let z = from; z < to; z += 7) line([x, z], [x, z + 2.5], 0.12, WHITE, between(0.35, 0.8)); // the lorries' lane, and the two beside the slalom

  // ---- round it: a road, the parking bays along the south edge, and the container yard ----
  for (let side = 0; side < 4; side++) g.in(Ry(side * PI / 2), () => {
    for (let u = -72; u < 72; u += 9) line([86, u], [86, u + 3], 0.12, WHITE, between(0.25, 0.8));
    line([89.4, -80], [89.4, 80], 0.12, WHITE, 0.4);
    arrow(84.2, 50, 0, 0.55); arrow(87.8, -50, PI, 0.55);
    for (let i = 0; i < 7; i++) line([83.3 + i * 0.9, 20], [83.3 + i * 0.9, 23], 0.45, WHITE, between(0.35, 0.75)); // a crossing
  });
  for (const x of [-52, 2, 56]) arrow(x, -LOT + 14, PI / 2, 0.5);
  for (const { x, z, y, yaw, length } of CONTAINERS) if (!y) g.in(mm(Tr(x, 0, z), Ry(yaw)), () => box(CONTAINER.width + 0.7, length + 0.7, 0.1, YELLOW, 0.45));
  word('STOP', 122.5, 80, 1.5, WHITE, 0.6);
  g.in(Tr(122.5, 0, 88.5), () => { box(6, 8, 0.14, YELLOW, 0.65); for (let k = -5; k < 7; k += 2) { const from = max(-3, -4 - k), to = min(3, 4 - k); line([from, from + k], [to, to + k], 0.12, YELLOW, 0.55); } }); // to be kept clear

  for (const { pos: { x, z } } of createCones()) line([x, z - 0.17], [x, z + 0.17], 0.34, WHITE, 0.45); // where the cones belong
  for (let z = -LOT + 7, x = -78; x <= 78; x += 3) (rand() < 0.2 ? renewed : line)([x, z - 2.75], [x, z + 2.75], 0.12, WHITE, between(0.3, 0.8)); // parking bays along the south edge
  for (const { x, z, radii } of SKIDPADS) for (const r of radii) { const n = ceil(sqrt(r) * (fine ? 30 : 15)); along(Array.from({ length: n + 1 }, (_, i) => [x + r * sin(i / n * 2 * PI), z + r * cos(i / n * 2 * PI)]), 0.14, ORANGE, 0.66); }

  for (const f of FEATURES) g.in(mm(Tr(f.x, 0, f.z), Ry(f.yaw)), () => { // in front of each ramp lies its run-up lane, on each pad a scale, and one down the slope for stoppies
    if (f.type === 'slope') {
      const { u0, u1, y0 } = f.prims.at(-1), half = f.width / 2 - 0.6, high = (u) => y0 * (u1 - u) / (u1 - u0) + 4 * LOW; // strips lie level: this keeps their upper edge out of the slope
      word('STOPPIE', 0, -9, 1, WHITE, 0.75);
      for (let u = 0; u < u1 - u0; u += 5) { line([-half, u0 + u], [half, u0 + u], 0.14, u % 10 ? WHITE : ORANGE, 0.75, high(u0 + u)); if (u && u % 10 === 0) word(String(u), 0, u0 + u - 1.4, 1.4, WHITE, 0.8, high); }
    }
    if (f.type === 'pad') {
      for (let u = 5; u < f.length - 1; u += 5) line([-f.width / 2, u], [f.width / 2, u], 0.12, u % 10 ? WHITE : ORANGE, 0.7, 0.105);
      for (const s of [-1, 1]) line([s * (f.width / 2 - 0.12), 0.8], [s * (f.width / 2 - 0.12), f.length - 0.8], 0.1, WHITE, 0.6, 0.105);
    } else if (f.type !== 'landing') for (const s of [-1, 1]) for (let i = 0; i < 6; i++) line([s * f.width / 2, -2.05 - i * 2], [s * f.width / 2, -0.95 - i * 2], 0.12, YELLOW, between(0.4, 0.85));
  });

  g.in(mm(Tr(STRIP.x, 0, STRIP.z), Ry(PI / 2)), () => { // the wheelie strip, and the box to stop in on the front wheel
    const { width, length, box: stop } = STRIP, half = width / 2, across = (u, w, thick, color, left) => line([-w / 2, u], [w / 2, u], thick, color, left);
    for (const s of [-1, 1]) renewed([s * half, 0], [s * half, length], 0.14, WHITE, 0.78);
    for (let u = 0; u <= length; u += 5) if (u % 25) across(u, 1.2, 0.12, WHITE, 0.7); else across(u, width, 0.25, ORANGE, 0.75);
    for (let u = 25; u <= length; u += 25) word(String(u), 0, u - 2.6, 2.4, WHITE, 0.8);
    for (let i = 1; i < 7; i++) across(length + 6 + stop * i / 7, width, 0.12, WHITE, 0.6);
    for (const u of [0, stop]) across(length + 6 + u, width, 0.3, YELLOW, 0.75);
    for (const s of [-1, 1]) line([s * half, length + 6], [s * half, length + 6 + stop], 0.3, YELLOW, 0.75);
  });

  // ---- the track ----
  const { line: lap, width } = TRACK, half = width / 2, beside = (p, out) => [p.x - p.tz * out, p.z + p.tx * out]; // out > 0: to the right
  lap.forEach((p, i) => {
    const q = lap[(i + 1) % lap.length], bend = max(abs(p.bend), abs(q.bend));
    if (bend > 0.028) for (const s of [-1, 1]) { const left = between(0.6, 0.95); g.strip(i % 2 ? RED : WHITE, [[...beside(p, s * (half + 0.525)), left, LOW, 0.425], [...beside(q, s * (half + 0.525)), left, LOW, 0.425]], rand()); } // kerbs
  });
  for (const s of [-1, 1]) along([...lap, lap[0]].map((p) => beside(p, s * half)), 0.16, WHITE, 0.75);
  const grid = lap[0]; // the start is on the long straight, which runs along +z
  for (let i = 0; i < 32; i++) { const x = grid.x - half + 0.25 + (i % 16) * 0.5, z = -60 + (i >> 4) * 0.5; g.strip((i + (i >> 4)) % 2 ? BLACK : WHITE, [[x, z - 0.25, 0.75, LOW, 0.25], [x, z + 0.25, 0.75, LOW, 0.25]], 0.3); }
  for (let i = 0; i < 8; i++) { const x = grid.x + (i % 2 ? -1.8 : 1.8), z = -63 - i * 3.5; line([x - 0.86, z], [x + 0.86, z], 0.12, WHITE, 0.7); for (const s of [-1, 1]) line([x + s * 0.8, z - 1.05], [x + s * 0.8, z], 0.12, WHITE, 0.7); }
  for (const [x, z, yaw, wide, text] of LANES) g.in(mm(Tr(x, 0, z), Ry(yaw)), () => { // where one rides into the stunt park
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) line([s * wide / 2, -2.3 - i * 2], [s * wide / 2, -1.2 - i * 2], 0.14, YELLOW, between(0.55, 0.9));
    word(text, 0, -9, 1.5, WHITE, 0.75);
  });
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

  for (const { x, z, radii: [a, b] } of SKIDPADS) {
    for (let k = 0; k < (fine ? 15 : 7); k++) { // drifts between the circles, some with both wheels
      const r = between(a + 0.8, b - 0.8), at = between(0, 2 * PI), cx = x + between(-0.8, 0.8), cz = z + between(-0.8, 0.8), turn = side();
      slide(cx + r * sin(at), cz + r * cos(at), at + turn * PI / 2, r * between(0.6, 3.6), between(0.35, 0.95), { bend: turn / r, half: between(0.05, 0.085), pair: rand() < 0.35 && between(0.12, 0.3) });
    }
    for (let k = 0; k < 4; k++) spin(x + between(-3, 3), z + between(-3, 3), between(1.3, 2.4), between(0.9, 2.6), between(0.5, 1));
  }
  for (const [x, z, n] of [[34, -56, 4], [-48, -60, 2], [62, 34, 3], [112, 82, 3], [-60, 96, 2], [70, 100, 3]]) for (let k = 0; k < n; k++) spin(x + between(-2, 2), z + between(-2, 2), between(1.1, 2.6), between(0.8, 2.2), between(0.4, 0.95));

  for (const f of FEATURES) if (f.type !== 'landing' && f.type !== 'pad') for (let k = 0; k < 4; k++) { // brakes before a ramp; too late, or for fun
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
    for (let k = 0; k < (lip.R ? 5 : f.type === 'landing' ? 6 : 0); k++) {
      const v = between(-0.36, 0.36) * f.width;
      if (lip.R) on(between(0, 0.5), 0.995, v, between(0.25, 0.7)); else { const u = between(0.45, 0.98) * lip.u1; on(u, u - between(0.8, 2.6), v, between(0.5, 0.95)); }
    }
  });

  const { width, length } = STRIP;
  for (let k = 0; k < 12; k++) slide(STRIP.x + length + between(-6, 12), STRIP.z + between(-0.42, 0.42) * width, PI / 2 + between(-0.02, 0.02), between(2, 9), between(0.4, 1), { stop: true });
}

/** The marks as an effect of scene.js: drawn over the solid world and under everything that flies. */
export function createLines(gl, quality) {
  const g = Strips();
  addLines(g, quality);
  const { vertices, indices } = g.mesh(), marks = program(gl, ...surfaceShaders(quality, { mark: true })), vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  [[3, gl.FLOAT, 0], [4, gl.BYTE, 12], [2, gl.UNSIGNED_SHORT, 16], [4, gl.UNSIGNED_BYTE, 20]].forEach(([size, type, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, true, VERTEX_SIZE, offset); });
  gl.enableVertexAttribArray(4);
  gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, VERTEX_SIZE, 24);
  gl.bindVertexArray(null);
  return { update() {}, draw() {
    marks.use();
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
  } };
}
