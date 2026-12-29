// The playground's fixed shapes: ground, painted lines, ramps, and the warehouses and light masts around the lot.
import { Tr, Rx, Ry, mm } from './builder.js';
import { mat } from './look.js';
import { createClouds, rng } from './textures.js';
import { LOT, FEATURES, SKIDPAD } from './world.js';

const { sin, cos, PI, min, max, abs, round, atan2 } = Math;
const UP = [0, 1, 0], WHITE = 0xe4e4de, YELLOW = 0xf0b41c, ORANGE = 0xe85a1e;
const CONCRETE = mat('concrete', 0xfffbf2), FACADE = mat('facade', 0xfffbf2), STEEL = mat('steel', 0xc2c8cd), WALL = mat('wall', 0x8d9297);
const flat = (points) => points.map(() => [0, 0]); // only art surfaces read the UVs
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];

// Grid lines of the ground in metres, the same along x and z, so nothing can crack: 3.75 m apart on the lot, wide outside.
const FAR = [97.5, 120, 150, 195, 255, 360];
const GRID = [...FAR.map((v) => -v).reverse(), ...Array.from({ length: 45 }, (_, i) => (i - 22) * 3.75), ...FAR];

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
  const strip = (x, z, w, l, color, y = 0.006) => {
    const ps = [[x - w / 2, y, z + l / 2], [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2], [x - w / 2, y, z - l / 2]];
    g.set(mat('line', color)).emit(ps, ps.map(() => UP), flat(ps), [0, 1, 2, 0, 2, 3]);
  };
  for (let k = -LOT + 10; k < LOT; k += 10) {
    if (k !== 0) strip(k, 0, 0.1, 2 * LOT - 2, WHITE, 0.004);
    strip(0, k, 2 * LOT - 2, 0.1, WHITE, 0.004);
  }
  strip(0, -8, 0.18, 112, YELLOW); // runway centre line, from the start box to the quarter-pipe
  for (const s of [-1, 1]) {
    strip(s * (LOT - 1.6), 0, 0.16, 2 * LOT - 3.2, YELLOW, 0.005);
    strip(0, s * (LOT - 1.6), 2 * LOT - 3.2, 0.16, YELLOW, 0.005);
    strip(s * 1.2, -66, 0.12, 4, WHITE); // start box
    strip(0, -66 + s * 2, 2.52, 0.12, WHITE);
  }
  g.set(mat('line', ORANGE));
  for (const r of SKIDPAD.radii) g.in(mm(Tr(SKIDPAD.x, 0.006, SKIDPAD.z), Rx(-PI / 2)), () => g.lathe([[r + 0.07, 0], [r - 0.07, 0]], 96));
  for (const f of FEATURES) { // run-up lane before each ramp
    if (f.type === 'pad') continue;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) strip(f.x + s * f.width / 2, f.z - 1.5 - i * 2, 0.12, 1.1, YELLOW);
  }
  const pad = FEATURES.find((f) => f.type === 'pad');
  for (let u = 5; u < pad.length - 1; u += 5) strip(pad.x, pad.z + u, pad.width, 0.12, u % 10 ? WHITE : ORANGE, 0.104);
  for (const s of [-1, 1]) strip(pad.x + s * (pad.width / 2 - 0.12), pad.z + pad.length / 2, 0.1, pad.length - 1.6, WHITE, 0.104);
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

/** Warehouses and light masts outside the lot, for scale and a sense of speed. */
function addBackdrop(g) {
  const rand = rng(19);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * PI + 0.2, d = 135 + rand() * 45, w = 34 + rand() * 26, h = 8 + rand() * 10, depth = 24;
    g.in(mm(Tr(sin(a) * d, 0, cos(a) * d), Ry(round(a / (PI / 2)) * (PI / 2))), () => {
      g.set(FACADE).vext(rect(w, depth), 0, h);
      g.set(WALL).vext(rect(w + 0.6, depth + 0.6), h - 0.35, h + 0.35);
      for (const k of [-1, 0, 1]) g.in(Tr(k * w * 0.28, 0), () => g.vext(rect(4.4, depth + 0.3), 0, 4.6)); // doors, front and back
    });
  }
  g.set(STEEL);
  for (const [x, z] of [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]]) g.in(mm(Tr(x * (LOT + 2.5), 0, z * (LOT + 2.5)), Ry(atan2(-x, -z))), () => {
    g.tube([[0, 0, 0], [0, 13, 0]], [0.16, 0.09], { seg: 10, caps: false });
    g.in(mm(Tr(0, 13, 0.2), Rx(0.5)), () => g.vext(rect(2.6, 0.35), -0.25, 0.25));
  });
}

export function addPlayground(g) {
  g.bone(0).casts(false);
  addGround(g);
  addLines(g);
  addBackdrop(g);
  for (const f of FEATURES) g.in(mm(Tr(f.x, 0, f.z), Ry(f.yaw - PI / 2)), () => addRamp(g, f));
}
