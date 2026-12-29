// The playground's fixed shapes: ground, painted lines, ramps, and what stands around the lot: grandstands, fence, trees, light masts and warehouses.
import { Tr, Rx, Ry, Rz, mm } from './builder.js';
import { mat } from './look.js';
import { createClouds, rng } from './textures.js';
import { strokes } from './livery.js';
import { LOT, CORE, FEATURES, SKIDPADS, STRIP, TRACK } from './world.js';

const { sin, cos, PI, min, max, abs, round, hypot } = Math;
const UP = [0, 1, 0], WHITE = 0xe4e4de, YELLOW = 0xf0b41c, ORANGE = 0xe85a1e, RED = 0xc4281c;
const CONCRETE = mat('concrete', 0xfffbf2), FACADE = mat('facade', 0xfffbf2), STEEL = mat('steel', 0xc2c8cd), WALL = mat('wall', 0x8d9297);
const flat = (points) => points.map(() => [0, 0]); // only art surfaces read the UVs
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];

// Grid lines of the ground in metres, the same along x and z, so nothing can crack: 5 m apart on the lot, wide outside.
const FAR = [180, 210, 255, 330, 450, 780]; // to where the haze has swallowed it
const GRID = [...FAR.map((v) => -v).reverse(), ...Array.from({ length: 67 }, (_, i) => (i - 33) * 5), ...FAR];

function addGround(g) {
  const { size, data } = createClouds(), n = GRID.length, is = [];
  const stain = (x, z, k) => data[((z * k) & (size - 1)) * size + ((x * k) & (size - 1))] / 255 - 0.5;
  const byte = (v, tint) => round(255 * tint * (1.055 * min(1, v) ** (1 / 2.4) - 0.055)); // linear to sRGB
  for (const z of GRID) for (const x of GRID) { // broad stains hide the texture's repeat
    const out = max(abs(x), abs(z)) > LOT + 1, k = out ? 0.5 : 1; // wider stains outside, where the grid is too coarse for the small ones
    const v = (out ? 0.95 : 0.74) + stain(x, z, 1.6 * k) * 0.34 + stain(x, z, 5 * k) * 0.16;
    g.set(mat('asphalt', (byte(v, 1) << 16) | (byte(v, 0.995) << 8) | byte(v * 1.01, 0.975))).emit([[x, 0, z]], [UP], [[0, 0]], []);
  }
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) {
    const i = (r - n) * n + c; // counted back from the next vertex
    is.push(i - 1, i, i - n, i - 1, i - n, i - n - 1);
  }
  g.emit([], [], [], is);
}

/** All painted markings, a few millimetres above the ground. */
function addLines(g) {
  const quad = (ps, color) => g.set(mat('line', color)).emit(ps, ps.map(() => UP), flat(ps), [0, 1, 2, 0, 2, 3]);
  const strip = (x, z, w, l, color, y = 0.006) => quad([[x - w / 2, y, z + l / 2], [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2], [x - w / 2, y, z - l / 2]], color);
  /** A number to be read by a rider coming along +z, its middle at (0, z). */
  const digits = (text, z, size, color) => [...text].forEach((char, i) => {
    for (const line of strokes(char)) for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1], line[k]].map(([u, v]) => [(text.length / 2 - i) * 0.86 * size - 0.12 * size - u * size, z + (v - 0.5) * size]), l = hypot(b[0] - a[0], b[1] - a[1]);
      const tx = (b[0] - a[0]) / l * 0.075 * size, tz = (b[1] - a[1]) / l * 0.075 * size; // half the stroke's width, and as much past both ends
      quad([[b[0] + tx - tz, 0.006, b[1] + tz + tx], [b[0] + tx + tz, 0.006, b[1] + tz - tx], [a[0] - tx + tz, 0.006, a[1] - tz - tx], [a[0] - tx - tz, 0.006, a[1] - tz + tx]], color);
    }
  });
  for (let k = -CORE + 10; k < CORE; k += 10) {
    if (k !== 0) strip(k, 0, 0.1, 2 * CORE - 2, WHITE, 0.004);
    strip(0, k, 2 * CORE - 2, 0.1, WHITE, 0.004);
  }
  strip(0, -8, 0.18, 112, YELLOW); // runway centre line, from the start box to the quarter-pipe
  for (const s of [-1, 1]) {
    for (const edge of [CORE - 1.6, LOT - 1.6]) { strip(s * edge, 0, 0.16, 2 * edge, YELLOW, 0.005); strip(0, s * edge, 2 * edge, 0.16, YELLOW, 0.005); }
    strip(s * 1.2, -66, 0.12, 4, WHITE); // start box
    strip(0, -66 + s * 2, 2.52, 0.12, WHITE);
  }
  for (let x = -78; x <= 78; x += 3) strip(x, -LOT + 7, 0.12, 5.5, WHITE); // parking bays along the south edge
  g.set(mat('line', ORANGE));
  for (const { x, z, radii } of SKIDPADS) for (const r of radii) g.in(mm(Tr(x, 0.006, z), Rx(-PI / 2)), () => g.lathe([[r + 0.07, 0], [r - 0.07, 0]], 96));
  for (const f of FEATURES) g.in(mm(Tr(f.x, 0, f.z), Ry(f.yaw)), () => { // in front of each ramp lies its run-up lane, on each pad a scale
    if (f.type === 'pad') {
      for (let u = 5; u < f.length - 1; u += 5) strip(0, u, f.width, 0.12, u % 10 ? WHITE : ORANGE, 0.104);
      for (const s of [-1, 1]) strip(s * (f.width / 2 - 0.12), f.length / 2, 0.1, f.length - 1.6, WHITE, 0.104);
    } else if (f.type !== 'landing') for (const s of [-1, 1]) for (let i = 0; i < 6; i++) strip(s * f.width / 2, -1.5 - i * 2, 0.12, 1.1, YELLOW);
  });

  g.in(mm(Tr(STRIP.x, 0, STRIP.z), Ry(PI / 2)), () => { // the wheelie strip, and the box to stop in on the front wheel
    const { width, length, box } = STRIP;
    for (const s of [-1, 1]) strip(s * width / 2, length / 2, 0.14, length, WHITE);
    for (let u = 0; u <= length; u += 5) strip(0, u, u % 25 ? 1.2 : width, u % 25 ? 0.12 : 0.25, u % 25 ? WHITE : ORANGE, 0.007);
    for (let u = 25; u <= length; u += 25) digits(String(u), u - 2.6, 2.4, WHITE);
    for (const s of [-1, 1]) strip(s * width / 2, length + 6 + box / 2, 0.3, box, YELLOW);
    for (let i = 0; i <= 7; i++) strip(0, length + 6 + box * i / 7, width, i % 7 ? 0.12 : 0.3, i % 7 ? WHITE : YELLOW);
  });

  const { line, width } = TRACK, beside = (p, out, y) => [p.x - p.tz * out, y, p.z + p.tx * out], half = width / 2; // out > 0: to the right
  line.forEach((p, i) => {
    const q = line[(i + 1) % line.length], bend = max(abs(p.bend), abs(q.bend)), band = (from, to, color, y) => quad([beside(q, to, y), beside(q, from, y), beside(p, from, y), beside(p, to, y)], color);
    for (const s of [-1, 1]) {
      const [a, b] = [s * half - 0.08, s * half + 0.08]; band(a, b, WHITE, 0.006);
      if (bend > 0.028) band(min(s * (half + 0.1), s * (half + 0.95)), max(s * (half + 0.1), s * (half + 0.95)), i % 2 ? RED : WHITE, 0.007); // kerbs
    }
  });
  const grid = line[0]; // the start is on the long straight, which runs along +z
  for (let i = 0; i < 32; i++) strip(grid.x - half + 0.25 + (i % 16) * 0.5, -60 + (i >> 4) * 0.5, 0.5, 0.5, (i + (i >> 4)) % 2 ? 0x17181a : WHITE, 0.007);
  for (let i = 0; i < 8; i++) { const x = grid.x + (i % 2 ? -1.8 : 1.8), z = -63 - i * 3.5; strip(x, z, 1.6, 0.12, WHITE); for (const s of [-1, 1]) strip(x + s * 0.8, z - 0.5, 0.12, 1.1, WHITE); }
}

/** One ramp in its own space: x forward, y up, z across. */
function addRamp(g, { prims, width, length }) {
  const half = width / 2, outline = [[0, 0]];
  g.set(CONCRETE).casts(true);
  for (const p of prims) { // the rideable faces, with the normals physics uses
    const n = p.R ? 28 : 1, l = Math.hypot(p.u1 - p.u0, p.y1 - p.y0), ps = [], ns = [], is = [];
    for (let i = 0; i <= n; i++) {
      const a = p.angle * i / n, u = p.R ? p.R * sin(a) : i ? p.u1 : p.u0, y = p.R ? p.R * (1 - cos(a)) : i ? p.y1 : p.y0;
      const normal = p.R ? [-sin(a), cos(a), 0] : [(p.y0 - p.y1) / l, (p.u1 - p.u0) / l, 0];
      ps.push([u, y, half], [u, y, -half]); ns.push(normal, normal);
      if (i) { outline.push([u, y]); is.push(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i - 1); }
    }
    g.emit(ps, ns, flat(ps), is);
  }
  const lip = prims[0], top = outline.at(-1)[1];
  if (top > 0) { // the kicker ends in the air: close its back
    g.emit([[length, 0, half], [length, 0, -half], [length, top, -half], [length, top, half]], Array(4).fill([1, 0, 0]), Array(4).fill([0, 0]), [0, 1, 2, 0, 2, 3]);
    outline.push([length, 0]);
  }
  g.ext(outline, width, 0, [], () => true); // the two sides
  if (!lip.R) return;
  // steel edge on the lip, and warning stripes just below it
  g.set(STEEL).tube([[lip.u1 - 0.012, lip.y1 - 0.026, -half], [lip.u1 - 0.012, lip.y1 - 0.026, half]], 0.03, { seg: 14 });
  g.casts(false);
  const n = round(width / 0.4), a1 = lip.angle - 0.06 / lip.R, a0 = a1 - 0.3 / lip.R;
  const at = (a, k) => [(lip.R - 0.004) * sin(a), lip.R - (lip.R - 0.004) * cos(a), min(k / n, 1) * width - half];
  for (let i = 0; i < n; i++) {
    const ps = [at(a0, i), at(a0, i + 1), at(a1, i + 1.6), at(a1, i + 0.6)];
    g.set(mat('line', i % 2 ? 0x17181a : YELLOW)).emit(ps, [a0, a0, a1, a1].map((a) => [-sin(a), cos(a), 0]), flat(ps), [0, 1, 2, 0, 2, 3]);
  }
}

/** Rows of seats under a roof, `length` metres along z, climbing towards +x. */
function addStand(g, length) {
  const rows = 9, deep = 0.85, high = 0.45, steps = [[0, 0]];
  for (let i = 0; i < rows; i++) steps.push([i * deep, 0.9 + i * high], [(i + 1) * deep, 0.9 + i * high]);
  steps.push([rows * deep, 0]);
  g.set(CONCRETE).ext(steps.reverse(), length);
  for (let i = 0; i < rows; i++) for (const s of [-1, 0, 1]) g.set(mat('wall', i % 3 === 1 ? 0xd9d9d4 : 0x9e2f24)).in(Tr((i + 0.62) * deep, 0.9 + i * high, s * length / 3), () => g.vext(rect(0.38, length / 3 - 1.4), 0, 0.42));
  g.set(STEEL);
  for (let i = 0; i <= 5; i++) g.in(Tr(rows * deep - 0.2, 0, (i / 5 - 0.5) * (length - 1)), () => g.vext(rect(0.25, 0.25), 0, 8.4));
  g.set(WALL).in(mm(Tr(rows * deep / 2, 8.2, 0), Rz(0.09)), () => g.vext(rect(rows * deep + 2.5, length + 1), 0, 0.25));
}

function addTree(g, rand) {
  const size = 0.75 + rand() * 0.7, trunk = 1.5 * size, green = [0x3d5230, 0x4a5c33, 0x35492e, 0x566339][(rand() * 4) | 0];
  g.set(mat('wall', 0x4d4034)).tube([[0, 0, 0], [0, trunk + size, 0]], [0.16 * size, 0.09 * size], { seg: 5, caps: false, n: 1 });
  g.set(mat('wall', green));
  const turn = rand() * 6;
  for (const [k, up, r] of [[0, 1.3, 1.35], [1, 1.5, 1.2], [2, 1.7, 1.25], [-1, 2.8, 1.15]]) { // three round heads about the trunk and one on top
    g.in(mm(Tr(k < 0 ? 0 : sin(turn + k * 2.1) * 0.85 * size, trunk + up * size, k < 0 ? 0 : cos(turn + k * 2.1) * 0.85 * size), Rx(-PI / 2), Rz(rand() * 6)), () => g.lathe([[0, -0.9 * r * size], [0.75 * r * size, -0.6 * r * size], [r * size, 0], [0.7 * r * size, 0.68 * r * size], [0, 0.95 * r * size]], 7));
  }
}

/** Everything outside the lot, for scale and a sense of speed. None of it can be reached. */
function addBackdrop(g) {
  const rand = rng(19), sides = [0, 1, 2, 3].map((k) => Ry(k * PI / 2)); // in each side's own space the lot ends at x = LOT and z runs along it
  sides.forEach((side, k) => g.in(side, () => {
    for (let i = 0; i < 5; i++) { // warehouses
      const w = 34 + rand() * 24, h = 8 + rand() * 11;
      g.in(mm(Tr(LOT + 48 + rand() * 45, 0, (i - 2) * 82 + rand() * 20 - 10), Ry(PI / 2)), () => {
        g.set(FACADE).vext(rect(w, 24), 0, h);
        g.set(WALL).vext(rect(w + 0.6, 24.6), h - 0.35, h + 0.35);
        for (const d of [-1, 0, 1]) g.in(Tr(d * w * 0.28, 0), () => g.vext(rect(4.4, 24.3), 0, 4.6)); // doors, front and back
      });
    }
    g.set(STEEL); // the fence behind the barriers
    for (let z = -LOT; z < LOT; z += 5) g.in(Tr(LOT + 1.3, 0, z), () => g.vext(rect(0.07, 0.07), 0, 2.3));
    for (const y of [0.9, 1.6, 2.25]) g.in(Tr(LOT + 1.3, y, 0), () => g.vext(rect(0.045, 2 * LOT + 2.6), 0, 0.045));
    for (const z of [-1, -1 / 3, 1 / 3]) g.in(mm(Tr(LOT + 3, 0, z * (LOT + 3)), Ry(-PI / 2)), () => { // light masts
      g.tube([[0, 0, 0], [0, 15, 0]], [0.17, 0.1], { seg: 8, caps: false });
      g.in(mm(Tr(0, 15, 0.2), Rx(0.5)), () => g.vext(rect(3, 0.35), -0.3, 0.3));
    });
    const stand = [-75, null, null, -30][k]; // beside the start of the track, and beside the wheelie strip
    if (stand !== null) g.in(Tr(LOT + 5, 0, stand), () => addStand(g, 48));
    for (let i = 0; i < 26; i++) {
      const z = (i / 25 - 0.5) * 2 * (LOT + 10) + rand() * 9, x = LOT + 9 + rand() * 24;
      if (stand === null || abs(z - stand) > 30) g.in(Tr(x, 0, z), () => addTree(g, rand));
    }
  }));
}

export function addPlayground(g) {
  g.bone(0).casts(false);
  addGround(g);
  addLines(g);
  addBackdrop(g);
  for (const f of FEATURES) g.in(mm(Tr(f.x, 0, f.z), Ry(f.yaw - PI / 2)), () => addRamp(g, f));
}
