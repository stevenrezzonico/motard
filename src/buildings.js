// The industrial estate round the lot, out of reach: halls of sheet, precast concrete and brick, what hangs on their walls and stands on their roofs, and the tall things behind them.
// It is seen from 40 to 350 m, where the depth buffer is good for a few centimetres only: so nothing lies flat on a wall. A wall is a grid instead, with windows and doors set into its holes.
import { Rx, Ry, Tr, circle, dim, mm } from './builder.js';
import { strokes, widths } from './livery.js';
import { SUN, SURFACE } from './look.js';
import { rng } from './noise.js';
import { LOT } from './world.js';

const { PI, abs, ceil, cos, exp, floor, max, min, round, sin } = Math, OUT = [0, 0, 1], UP = [0, 1, 0], NO_UV = [[0, 0], [0, 0], [0, 0], [0, 0]], SAME = [OUT, OUT, OUT, OUT], NONE = [], SQUARE = [0, 1, 2, 0, 2, 3], LAST_FOUR = [-3, -2, -1, -3, -1, 0], LIT = [1, 1, 1];
const SHADOW = [0.45, 0.52, 0.63]; // what the sky alone leaves of a sunlit colour, for the shadows painted under roofs: the sun never moves
const STOREY = 3.5, DOCK = 1.15, DARK = 0x1b1d1f;

/** What walls are made of. wide, high: one panel; vary: how much panels differ; trim: gutters, flashing, frames and doors. */
const SKINS = {
  white: { surface: 'cladding', color: 0xdcdcd4, wide: 6, high: 40, vary: 0.04, trim: 0x44607c, foot: 0.9 },
  cream: { surface: 'cladding', color: 0xd3c7a6, wide: 5, high: 40, vary: 0.05, trim: 0x6a4a35, foot: 0.6 },
  blue: { surface: 'cladding', color: 0x7f95a6, wide: 6, high: 40, vary: 0.05, trim: 0xc9ccc9, foot: 0.9 },
  green: { surface: 'cladding', color: 0x8fa08c, wide: 5, high: 40, vary: 0.06, trim: 0x3f5548, foot: 0.6 },
  red: { surface: 'cladding', color: 0xa35c4b, wide: 5, high: 40, vary: 0.06, trim: 0xb9b6ac, foot: 0.6 },
  grey: { surface: 'cladding', color: 0xa9adae, wide: 6, high: 40, vary: 0.04, trim: 0x7e2f28, foot: 0.9 },
  concrete: { surface: 'facade', color: 0xd8d6ce, wide: 3, high: STOREY, vary: 0.05, joint: 1, trim: 0x3c4a54, foot: 0 },
  gravel: { surface: 'facade', color: 0xc3b8a7, wide: 6, high: 1.8, vary: 0.05, joint: 1, trim: 0x57493c, foot: 0 },
  brick: { surface: 'facade', color: 0xb27058, wide: 4, high: 40, vary: 0.05, trim: 0xb8bbae, foot: 0.7 },
  plaster: { surface: 'facade', color: 0xd8d0ba, wide: 60, high: 60, vary: 0, trim: 0x6d7377, foot: 0.7 },
};

/**
 * Per side of the lot: [middle along the side, metres behind the edge, width, depth, height, skin, lower openings, upper ones, roof].
 * One letter per bay. Below: D dock, R roller door, d door, w windows. Above: h a band of windows under the roof, o windows on every storey.
 * Roof: g gable, s saw teeth, r railing, l ladder, c a stripe in the colour of the trim.
 */
const ESTATE = [
  [
    [-159, 56, 35, 24, 11.6, 'white', '.R.d.', 'hhh..', 'c'],
    [-100, 112, 34, 20, 20, 'grey', '......', '......', 'rl'],
    [-81, 65, 58, 30, 11.5, 'concrete', '.DDDD.R.dw', '......hhoo', 'r'],
    [0, 41, 47, 28, 16.5, 'blue', 'dDDDD.R.', 'hhhhhhhh', 'cl'],
    [74, 62, 48, 26, 9.4, 'cream', '.R..R.d.', '.hhhhhh.', 'g'],
    [126, 104, 30, 20, 15.5, 'concrete', '.....', 'hhhhh', 'r'],
    [171, 68, 36, 20, 14.3, 'gravel', 'wwdwww', 'oooooo', 'r'],
  ],
  [
    [-171, 39, 45, 26, 10.1, 'green', '.R.R.d.', 'hhhhhhh', ''],
    [-120, 96, 26, 20, 17, 'white', '....', 'hhhh', 'cr'],
    [-74, 43, 49, 26, 11.2, 'concrete', '.DDDR.dw', '.hhhhhoo', 'l'],
    [-1, 78, 40, 24, 18.6, 'white', '.DDD.R', 'h....h', 'c'],
    [89, 77, 38, 24, 9, 'red', '.R.R.d', 'hhhhhh', 'g'],
    [173, 78, 34, 18, 14.3, 'concrete', 'wdwwww', 'oooooo', 'r'],
  ],
  [
    [-168, 45, 46, 24, 12.3, 'gravel', '.R.DD.dw', 'hhhhhhoo', 'r'],
    [-82, 53, 54, 28, 8.7, 'grey', 'd.R..R..R', '.hhhhhhh.', 'g'],
    [-6, 59, 47, 26, 17.2, 'concrete', '.DDDD.R.', 'hhhhhhhh', 'l'],
    [40, 108, 30, 20, 12, 'red', '.....', 'hhhhh', ''],
    [87, 63, 36, 18, 14.3, 'plaster', 'wwwdww', 'oooooo', 'r'],
    [163, 51, 55, 26, 8, 'blue', '.R.R.R.d.', '.........', 'c'],
  ],
  [
    [-170, 72, 37, 24, 11.9, 'cream', '.R.D.d', 'hhhhhh', 'c'],
    [-86, 37, 48, 26, 7, 'brick', 'wwRwwdww', '........', 's'],
    [2, 41, 50, 28, 17, 'gravel', '.DDDD.R.d', 'hhhhhhhhh', 'rl'],
    [45, 112, 32, 20, 21, 'grey', '.....', '.....', 'c'],
    [77, 62, 50, 26, 12.7, 'white', 'dDDD.R..', '.hhhhhh.', 'c'],
    [173, 74, 37, 22, 8.1, 'concrete', '.R.wd.', '......', ''],
  ],
];

/** What yard-look.js gets of a wall: [its height in 64 m, its kind in 16ths]. Panes have the kind HALL where one high room lies behind them, and nothing where there are storeys. */
const SHEET = 1, BRICK = 2, CONCRETE = 3, HALL = 6, tag = (kind, h) => Array(4).fill([h / 64, (kind + 0.5) / 16]);
const WORDS = ['HALL 1', 'GOODS IN', 'COLD STORE', 'WORKSHOP', 'HALL 7', 'TIMBER', 'DEPOT', 'PAINT SHOP', 'HALL 4', 'STEEL', 'PALLETS', 'SPARES'];

/** Every place once, from 0 to `end`. */
const sorted = (list, end) => list.filter((v) => v >= 0 && v <= end).sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 0.01);

export function addBuildings(g, quality) {
  const rich = quality.fine > 1;
  let rand, fine, tags = {}, named = 0, angle = 0; // angle: the way the wall being built faces, 0 is +z
  const pick = (from, to) => from + rand() * (to - from);
  const place = (x, y, z, turn, fn) => { angle += turn; g.in(mm(Tr(x, y, z), Ry(turn)), fn); angle -= turn; };
  const facing = () => SUN.x * sin(angle) + SUN.z * cos(angle);
  /** How far the shadow of something reaches down a wall it stands `far` out of, 0 where the sun does not get; and how far to the right. */
  const drop = (far) => (facing() > 0.05 ? far * SUN.y / facing() : 0), aside = (far) => far * (SUN.z * sin(angle) - SUN.x * cos(angle)) / facing();

  const look = {}, use = (surface, color) => { look.surface = SURFACE[surface]; look.color = color; look.uv = !!tags[surface]; return g.set(look); }; // tags: of the building at hand, per surface
  // Everything is made of flat pieces. In a wall's own space x runs to the right, y up and z towards the eye.
  const piece = (surface, color, points, normal = OUT) => { use(surface, color).emit(points, [normal, normal, normal, normal], tags[surface] ?? NO_UV, SQUARE); return g; };
  const front = (surface, color, x0, x1, y0, y1, z, normal) => piece(surface, color, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], normal);
  /** A block without a back, and without an underside if that lies too low to be seen. */
  const block = (surface, color, x0, x1, y0, y1, z0, z1) => {
    front(surface, color, x0, x1, y0, y1, z1);
    piece(surface, color, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
    piece(surface, color, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    piece(surface, color, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], UP);
    if (y0 > 2) piece(surface, color, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  };
  /** The sides and the top of a hole, `deep` metres into the wall. */
  const reveal = (color, x0, x1, y0, y1, deep) => {
    g.shade(0.6);
    piece('facade', color, [[x0, y0, 0], [x0, y0, -deep], [x0, y1, -deep], [x0, y1, 0]], [1, 0, 0]);
    piece('facade', color, [[x1, y0, -deep], [x1, y0, 0], [x1, y1, 0], [x1, y1, -deep]], [-1, 0, 0]);
    piece('facade', color, [[x0, y1, 0], [x0, y1, -deep], [x1, y1, -deep], [x1, y1, 0]], [0, -1, 0]);
    g.shade(1);
  };

  /** The same for who looks closely: a frame in front of the panes, a sill, some panes tilted open. What lies behind them is the work of yard-look.js. */
  function window(color, x0, x1, y0, y1, trim, rows, n, w, h) {
    const { glass } = tags, bar = dim(trim, 1.15);
    if (h > 1.3 && h < 2) tags.glass = undefined; // an office
    reveal(dim(color, 0.8), x0, x1, y0, y1, 0.34);
    for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
      const a = x0 + i * w, b = a + w, c = y0 + k * h, d = c + h, lean = [pick(-0.015, 0.015), pick(-0.015, 0.015), 1], open = rand() < 0.05 ? 0.3 : 0;
      if (open) { front('wall', 0x0b0c0d, a, b, c, d, -0.34); front('wall', bar, a, b, c, c + 0.07, open - 0.1); lean[1] = -open; }
      piece('glass', 0x59636b, [[a, c, open - 0.24], [b, c, open - 0.24], [b, d, -0.24], [a, d, -0.24]], lean);
    }
    for (let i = 0; i <= n; i++) { const x = min(max(x0 + i * w, x0 + 0.04), x1 - 0.04), t = i % 2 && n > 3 ? 0.025 : 0.05; front('wall', bar, x - t, x + t, y0, y1, -0.14); }
    for (let k = 0; k <= rows; k++) { const y = min(max(y0 + k * h, y0 + 0.05), y1 - 0.05); front('wall', bar, x0, x1, y - 0.05, y + 0.05, -0.13); }
    if (drop(0.34)) front('wall', dim(bar, ...SHADOW), x0, x1, y1 - 0.1, y1, -0.11);
    block('wall', dim(trim, 0.9), x0 - 0.08, x1 + 0.08, y0 - 0.09, y0, -0.1, 0.14);
    tags.glass = glass;
  }
  /** Panes in front of a sheet of frame. Each hangs a little askew, so each mirrors another bit of sky; behind some there are blinds. */
  function glaze(color, x0, x1, y0, y1, trim, rows = 1) {
    if (!fine) return front('glass', 0x59636b, x0, x1, y0, y1, 0);
    const n = max(1, round((x1 - x0) / 1.25)), w = (x1 - x0) / n, h = (y1 - y0) / rows, shut = rand() < 0.3 ? rand() : 0;
    if (rich) return window(color, x0, x1, y0, y1, trim, rows, n, w, h);
    reveal(dim(color, 0.8), x0, x1, y0, y1, 0.3);
    front('wall', trim, x0, x1, y0, y1, -0.3);
    for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
      const a = x0 + i * w + 0.05, b = a + w - 0.1, c = y0 + k * h + 0.05, d = c + h - 0.1, lean = [pick(-0.02, 0.02), pick(-0.02, 0.02), 1], blind = rand() < shut ? d - (d - c) * pick(0.2, 1) : d;
      front('glass', dim(0x59636b, pick(0.8, 1.15)), a, b, c, blind, -0.17, lean);
      if (blind < d) front('wall', dim(0x8f8d82, pick(0.75, 1)), a, b, blind, d, -0.17, lean);
    }
  }
  /** A door of level panels, some with a row of panes; some stand half open. */
  function roller(color, x0, x1, y0, y1, trim) {
    const deep = rich ? 0.45 : fine ? 0.3 : 0, n = fine ? round((y1 - y0) / 0.6) : 1, h = (y1 - y0) / n, open = rand() < 0.2 ? floor(n * pick(0.3, 0.8)) : 0, panes = rand() < 0.5 ? open + 2 : -1, own = rand() < 0.4 ? trim : dim(0xc4c6c2, pick(0.7, 1));
    if (deep) reveal(dim(color, 0.8), x0, x1, y0, y1, deep);
    for (let i = 0; i < n; i++) {
      const y = y0 + i * h, top = i === n - 1 && drop(deep) ? 0.65 : 1;
      if (i < open) front('wall', 0x0b0c0d, x0, x1, y, y + h, -deep);
      else for (const [part, a, b] of fine ? [[0.82, 0, 0.12], [1, 0.12, 1]] : [[1, 0, 1]]) front('wall', dim(own, part * top), x0, x1, y + a * h, y + b * h, -deep);
      if (i === panes && i < n - 1) for (let x = x0 + 0.4; x < x1 - 0.8; x += 0.95) front('glass', 0x59636b, x, x + 0.7, y + 0.16, y + h - 0.08, 0.13 - deep);
    }
  }
  /** A door at a lorry's height, in a frame of black rubber, over bumpers and a yellow-black edge. */
  function dock(color, x0, x1, y0, y1, trim) {
    roller(color, x0, x1, y0, y1, trim);
    g.casts(rich);
    for (const [a, b, c, d] of [[x0 - 0.45, x0, y0, y1 + 0.5], [x1, x1 + 0.45, y0, y1 + 0.5], [x0, x1, y1, y1 + 0.5]]) block('wall', DARK, a, b, c, d, 0, 0.6);
    g.casts(false);
    if (rich) { // its number, a lamp, bumpers
      const m = (x0 + x1) / 2;
      front('wall', 0xe2e0d6, m - 0.45, m + 0.45, y1 + 0.75, y1 + 1.5, 0.08); word(`${1 + (rand() * 9 | 0)}`, m, y1 + 0.88, 0.5, DARK, 0.14);
      lamp(x1 + 0.7, y1 + 0.9);
      for (const x of [x0 + 0.3, x1 - 0.3]) block('wall', DARK, x - 0.14, x + 0.14, y0 - 0.75, y0 - 0.25, 0, 0.25);
    }
    if (fine) for (let i = 0; i < 8; i++) front('wall', i & 1 ? DARK : 0xd9a520, x0 + (x1 - x0) * i / 8, x0 + (x1 - x0) * (i + 1) / 8, y0 - 0.25, y0, 0.14);
    if (rand() < 0.3) place((x0 + x1) / 2, 0, 0.7, 0, trailer);
  }
  const lamp = (x, y) => { block('wall', 0x6d7274, x - 0.05, x + 0.05, y, y + 0.08, 0, 0.5); block('wall', 0xb9bdbb, x - 0.16, x + 0.16, y - 0.06, y + 0.08, 0.45, 0.85); };
  /** Letters `size` high with their middle at x, standing out to z. */
  function word(text, x, y, size, color, z = 0.16) {
    const wide = widths(text), half = size * 0.075;
    x -= wide.reduce((sum, w) => sum + w + 0.3, -0.3) * size / 2;
    for (let c = 0; c < text.length; c++) {
      for (const line of strokes(text[c])) for (let k = 1; k < line.length; k++) {
        const [a, b, c, d] = [...line[k - 1], ...line[k]], l = Math.hypot(c - a, d - b) || 1, u = (c - a) / l * half, v = (d - b) / l * half, p = x + a * size, q = y + b * size, r = x + c * size, s = y + d * size;
        piece('wall', color, [[p - u + v, q - v - u, z], [r + u + v, s + v - u, z], [r + u - v, s + v + u, z], [p - u - v, q - v + u, z]]);
      }
      x += (wide[c] + 0.3) * size;
    }
  }
  /** What hangs on a wall `w` wide and `h` high and stands at its foot, where a bay of `low` has no opening. high: there is room above them, without storeys of windows. */
  function clutter(w, h, low, trim, high) {
    const n = low.length, b = w / n, grey = dim(0xa9aeac, pick(0.8, 1.05));
    if (high) { // a tray for cables from end to end, and one down from it
      const y = 5.72, x = b * (floor(rand() * (n - 1)) + 1) - 0.5;
      g.casts(true); block('wall', dim(grey, 0.85), 0.4, w - 0.4, y, y + 0.13, 0.04, 0.26); g.casts(false);
      block('wall', dim(grey, 0.85), x, x + 0.16, 0.3, y, 0, 0.1);
      word(WORDS[named++ % WORDS.length], w * pick(0.3, 0.7), 6.2, h > 13 ? 1.5 : 0.8, 0x2b3134, 0.24);
    }
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * b, one = rand();
      if (low[i] === 'R' || low[i] === 'd') lamp(x + (low[i] === 'R' ? 2.4 : 1), low[i] === 'R' ? 4.5 : 3.1);
      if (low[i] === 'R') for (const s of [-2.3, 2.3]) use('wall', 0xb98f22).in(Tr(x + s, 0, 1), () => g.tube([[0, 0, 0], [0, 1.1, 0]], 0.1, { seg: 6 }));
      if (low[i] === 'w' && high && one < 0.4) cooler(x, 2.85);
      if (low[i] !== '.') continue;
      g.casts(true);
      if (one < 0.5) cooler(x, pick(2.6, 3.6));
      else if (one < 0.7) for (let k = 0, x1 = x - b * 0.2; k < 3; k++) { const top = floor(pick(2, 9)) * 0.145 + 0.1; for (let y = 0.1; y < top; y += 0.145) block('wall', dim(0x9b8466, pick(0.6, 1)), x1 + k * 1.35, x1 + k * 1.35 + 1.2, y, y + 0.09, 1, 1.8); } // pallets
      g.casts(false);
      if (one > 0.6 && high) { const y = pick(6.9, h - 3.6); if (h > 12) { block('wall', grey, x - 0.8, x + 0.8, y, y + 1, 0, 0.14); for (let k = 0; k < 5; k++) front('wall', 0x3a3e40, x - 0.7, x + 0.7, y + 0.1 + k * 0.17, y + 0.2 + k * 0.17, 0.2); } } // louvres
    }
  }
  const cooler = (x, y) => { block('wall', dim(0xc8c9c2, pick(0.75, 1)), x - 0.48, x + 0.48, y, y + 0.72, 0.1, 0.5); use('wall', 0x26292a).in(Tr(x - 0.1, y + 0.36, 0.52), () => g.lathe([[0.27, 0], [0.25, 0.04], [0, 0.03]], 8)); };
  function trailer() {
    g.casts(true); block('wall', dim([0xd8d9d6, 0xc3c8cb, 0x5d7488, 0xcdcfca][floor(rand() * 4)], pick(0.85, 1)), -1.27, 1.27, DOCK, 3.95, 0, 13.4); g.casts(false);
    block('wall', DARK, -1.1, 1.1, 0.75, DOCK, 0.3, 13);
    if (fine) for (const z of [2.4, 3.7, 5]) place(0, 0.5, z, PI / 2, () => use('wall', DARK).ext(circle(0, 0, 0.5, 9), 2.4));
    if (fine) block('wall', DARK, -0.9, 0.9, 0, 0.8, 10.4, 10.6);
    if (rich) for (const [y, t, c] of [[DOCK, 0.16, 0x8f9496], [3.83, 0.12, 0xb9bdbb]]) block('wall', c, -1.3, 1.3, y, y + t, -0.02, 13.43);
  }
  function door(color, x0, x1, y0, y1, trim) {
    const deep = fine ? 0.14 : 0;
    if (deep) reveal(dim(color, 0.8), x0, x1, y0, y1, deep);
    const lit = y1 + 0.3 - drop(1.2), leaf = dim(trim, 0.8);
    if (lit < y1) front('wall', dim(leaf, ...SHADOW), x0, x1, lit, y1, -deep);
    front('wall', leaf, x0, x1, y0, min(lit, y1), -deep);
    block('wall', dim(trim, 0.9), x0 - 0.6, x1 + 0.6, y1 + 0.3, y1 + 0.45, 0, 1.2);
    if (!fine) return;
    block('concrete', 0xd0cbc0, x0 - 0.4, x1 + 0.4, 0, y0, 0, 1.1);
    block('wall', 0xe4e2d8, x0 + 0.3, x1 - 0.3, y1 + 0.9, y1 + 1.12, 0, 0.25);
  }

  // A wall is a grid, cut along every edge and wherever dirt begins or ends. Per crossing of its lines: how clean it is there, and of which kind the cell above and to the right of it is:
  // a tone from 0 to 40 or 50 for a joint, + 100 in the plinth or + 200 in the stripe, + 400 in the shade; -1 for a hole and for what is built already.
  // One grid serves all walls, and what works on it stands out here: functions made anew for each wall would never get compiled.
  let xs, ys, nx, ny;
  const clean = new Float32Array(1 << 13), kind = new Int16Array(1 << 13), NEAR = 0.005;
  /** Makes the cells of a rectangle this kind, or without one puts them in the shade. */
  function mark([x0, x1, y0, y1], as) {
    for (let j = 0; ys[j] < y1 - NEAR; j++) if (ys[j] > y0 - NEAR) for (let i = 0; xs[i] < x1 - NEAR; i++) if (xs[i] > x0 - NEAR) { const c = j * nx + i; kind[c] = as ?? kind[c] % 400 + 400; }
  }
  /** What runs off a sill, most of it at the ends. */
  function drips([x0, x1, y0]) {
    for (let j = 0; ys[j] < y0 + NEAR; j++) if (ys[j] > y0 - 1.4) for (let i = 0; i < nx && xs[i] < x1 + NEAR; i++) if (xs[i] > x0 - NEAR) clean[j * nx + i] -= (xs[i] < x0 + NEAR || xs[i] > x1 - NEAR ? 0.18 : 0.06) * (1 - (y0 - ys[j]) / 1.4);
  }
  /** Do the crossings from a to b, counted from `first` in steps of `step` and lying at `where`, blend evenly enough to be one piece? */
  function even(where, a, b, first, step) {
    const from = clean[first + a * step], slope = (clean[first + b * step] - from) / (where[b] - where[a]);
    for (let q = a + 1; q < b; q++) if (abs(from + slope * (where[q] - where[a]) - clean[first + q * step]) > (fine ? 0.06 : 0.09)) return false;
    return true;
  }
  function alike(like, c, end) { while (c < end) if (kind[c++] !== like) return false; return true; }
  /** Builds the largest piece that goes on alike from this cell to the right and then upwards. */
  function patch(i, j, { surface, color, trim }, tones) {
    const like = kind[j * nx + i], part = like % 400 / 100 | 0, low = part === 1, base = low ? 0xb9b4a8 : part === 2 ? trim : color, tone = like % 100 === 50 ? 0.8 : tones[like % 100], [r, gr, b] = like >= 400 ? SHADOW : LIT;
    let m = i + 1, n = j + 1;
    while (m < nx - 1 && kind[j * nx + m] === like && even(xs, i, m + 1, j * nx, 1) && even(xs, i, m + 1, n * nx, 1)) m++;
    while (n < ny - 1 && alike(like, n * nx + i, n * nx + m) && even(xs, i, m, n * nx + nx, 1) && even(ys, j, n + 1, i, nx) && even(ys, j, n + 1, m, nx)) n++;
    for (let q = j; q < n; q++) kind.fill(-1, q * nx + i, q * nx + m);
    const x0 = xs[i], x1 = xs[m], y0 = ys[j], y1 = ys[n], points = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
    const tint = (k) => { k = max(0.2, k); return use(low ? 'facade' : surface, dim(base, tone * k * r, tone * k * (0.93 + 0.07 * k) * gr, tone * k * (0.77 + 0.23 * k) * b)); }; // dirt is brown
    const uv = tags[low ? 'facade' : surface] ?? NO_UV, p = clean[j * nx + i], q = clean[j * nx + m], s = clean[n * nx + m], t = clean[n * nx + i];
    if (max(p, q, s, t) - min(p, q, s, t) < 0.03) { tint((p + s) / 2).emit(points, SAME, uv, SQUARE); return; }
    tint(p).emit([points[0]], SAME, uv, NONE); tint(q).emit([points[1]], SAME, uv, NONE); tint(s).emit([points[2]], SAME, uv, NONE); tint(t).emit([points[3]], SAME, uv, LAST_FOUR);
  }
  /** A wall from x = 0 to w, from the ground to h. holes: [x0, x1, y0, y1, fill, ...], fill closes it; without one it is a shadow on the wall. stripe: [y0, y1]. flat: 0 if it goes on above h. */
  function wall(w, h, skin, holes, stripe = [0, 0], flat = 1) {
    const { color, vary, trim, foot } = skin, big = fine ? 1 : 2, wide = skin.wide * big, high = skin.high * big, joint = fine && skin.joint ? 0.045 : 0;
    const across = [0, w], up = [0, foot, 0.35, 1.3, h - 4.5, h - 1.5, h, ...stripe], wet = new Map(), joints = [];
    for (let x = wide; x < w - 0.5; x += wide) { across.push(x - joint, x + joint); if (joint) joints.push([x - joint, x + joint, foot, h]); }
    for (let y = high; y < h - 0.5; y += high) { up.push(y - joint, y + joint); if (joint) joints.push([0, w, y - joint, y + joint]); }
    if (fine && !rich) for (let x = pick(0, 4); x < w - 0.4; x += pick(4, 14)) { across.push(x - 0.3, x, x + 0.3); wet.set(x, pick(0.08, 0.45)); } // where water runs down; yard-look.js does it better
    for (const [x0, x1, y0, y1] of holes) { across.push(x0, x1); up.push(y0, y1); if (fine && y0 > 3) up.push(y0 - 1.4); }
    xs = sorted(across, w); ys = sorted(up, h); nx = xs.length; ny = ys.length;
    const tones = Array.from({ length: 41 }, () => 1 + (rand() - 0.5) * 2 * vary + (rand() < 0.05 ? vary * 1.5 : 0));
    for (let j = 0; j < ny; j++) {
      const y = ys[j], low = exp(-y / 0.45), top = flat * exp((y - h) / 3), all = 0.06 * flat * exp((y - h) / 0.8) + 0.24 * low, row = floor((y + 0.01) / high) * 13, part = y < foot - NEAR ? 100 : y > stripe[0] - NEAR && y < stripe[1] - NEAR ? 200 : 0;
      for (let i = 0; i < nx; i++) { clean[j * nx + i] = rich ? 1 : 1 - (wet.get(xs[i]) ?? 0.03) * (top + 0.3 * low) - all; kind[j * nx + i] = (floor((xs[i] + 0.01) / wide) * 7 + row) % 41 + part; }
    }
    for (const strip of joints) mark(strip, 50);
    for (const hole of holes) if (!hole[4]) mark(hole);
    for (const hole of holes) if (hole[4]) { mark(hole, -1); if (fine && hole[2] > 3) drips(hole); }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) if (kind[j * nx + i] >= 0) patch(i, j, skin, tones);
    for (const [x0, x1, y0, y1, fill, ...more] of holes) if (fill) fill(color, x0, x1, y0, y1, trim, ...more);
  }

  /** The holes of a wall, from its two rows of letters. */
  function openings(w, h, low, high, flat, brick) {
    const holes = [], n = low.length, b = w / n;
    const hole = (x0, x1, y0, y1, fill, out, ...more) => { // out: how far something above it stands out
      holes.push([x0, x1, y0, y1, fill, ...more]);
      if (drop(out)) holes.push([x0 - 0.6 + aside(out) / 2, x1 + 0.6 + aside(out) / 2, y1 + 0.3 - drop(out), y1 + 0.3]);
    };
    for (let i = 0; i < n; i++) {
      const x = i * b, m = x + b / 2;
      if (low[i] === 'D') hole(m - 1.3, m + 1.3, DOCK, DOCK + 2.9, dock, 0);
      if (low[i] === 'R') hole(m - 1.9, m + 1.9, 0, 4.2, roller, 0);
      if (low[i] === 'd') hole(m - 0.55, m + 0.55, 0.15, 2.3, door, 1.2);
      if (low[i] === 'w') hole(x + 0.35, x + b - 0.35, brick ? 1.3 : 1, brick ? 4.6 : 2.6, glaze, 0, brick ? 4 : 1);
      if (high[i] === 'h') hole(x + 0.12, x + b - 0.12, h - 2.7, h - 1.5, glaze, 0);
      if (high[i] === 'o') for (let y = STOREY; y + 3 < h; y += STOREY) hole(x + 0.3, x + b - 0.3, y + 1, y + 2.6, glaze, 0);
    }
    if (flat && drop(0.16)) holes.push([0, w, h - 0.4 - drop(0.16) * 2, h - 0.4]);
    return holes;
  }

  /** A building, the middle of its front at the origin, facing +z. */
  function building([along, out, w, d, h, name, low, high, roof]) {
    const skin = SKINS[name], { trim, surface, color } = skin, has = (c) => roof.includes(c), stripe = has('c') ? [h - 5.2, h - 3.7] : undefined, flat = +!/[gs]/.test(roof);
    tags = rich ? { facade: tag(name === 'brick' ? BRICK : CONCRETE, h), cladding: tag(SHEET, h), glass: tag(HALL, h) } : {};
    const pipe = (x) => { x = max(0, x - 0.08); block('wall', dim(trim, 0.85), x, x + 0.16, 0.3, h - 0.4, 0, 0.17); }; // down between two bays, where no door or window is
    place(-w / 2, 0, 0, 0, () => {
      wall(w, h, skin, openings(w, h, low, high, flat, name === 'brick'), stripe, flat);
      // the edge of the roof, seen from the front, and the roof behind each piece of it
      const n = 6, tooth = 2.6, line = has('g') ? [[0, 0], [w / 2, w * 0.09], [w, 0]] : has('s') ? Array.from({ length: n }, (_, i) => [[w * i / n, tooth], [w * (i + 1) / n, 0]]).flat() : [[0, 0], [w, 0]];
      line.forEach(([x0, y0], i) => {
        const [x1, y1] = line[i + 1] ?? [x0, y0], l = Math.hypot(x1 - x0, y1 - y0), a = x0 || -0.16, b = x1 < w ? x1 : w + 0.16;
        if (x1 === x0) { // the glass side of a saw tooth
          if (y1 > y0) piece('glass', 0x59636b, [[x0, h, -d], [x0, h, 0], [x0, h + y1, 0], [x0, h + y1, -d]], [-1, 0, 0]);
          return;
        }
        g.casts(true);
        piece('facade', 0x6a6a66, [[x0, h + y0, 0], [x1, h + y1, 0], [x1, h + y1, -d], [x0, h + y0, -d]], [(y0 - y1) / l, (x1 - x0) / l, 0]);
        g.casts(false);
        if (y0 + y1 > 0) piece(surface, dim(color, 0.97, 0.965, 0.955), [[x0, h, 0], [x1, h, 0], [x1, h + y1, 0], [x0, h + y0, 0]]);
        piece('wall', trim, [[a, h + y0 - 0.4, 0.16], [b, h + y1 - 0.4, 0.16], [b, h + y1 + 0.12, 0.16], [a, h + y0 + 0.12, 0.16]]);
        piece('wall', trim, [[a, h + y0 + 0.12, 0.16], [b, h + y1 + 0.12, 0.16], [b, h + y1 + 0.12, -0.3], [a, h + y0 + 0.12, -0.3]], UP);
      });
      if (has('s')) piece('glass', 0x59636b, [[0, h, -d], [0, h, 0], [0, h + tooth, 0], [0, h + tooth, -d]], [-1, 0, 0]);
      if (flat) for (let i = 0, n = low.length; i <= n; i += max(1, round(14 * n / w))) pipe(w * i / n);
      if (name === 'brick') for (let i = 0; i <= 8; i++) block('facade', dim(color, 0.9), max(0, w * i / 8 - 0.3), min(w, w * i / 8 + 0.3), 0, h - 0.4, 0, 0.2);
      if (rich) { clutter(w, h, low, trim, h > 9 && !high.includes('o')); if (/[DR]/.test(low)) apron(w, out); if (has('l')) climb(w * 0.62 + 0.8, h); }
      else if (fine && has('l')) { const x = w * 0.62 + 0.8; for (const s of [0, 0.5]) block('wall', 0xb9bdbe, x + s, x + s + 0.08, 2.4, h + 1.1, 0.15, 0.23); for (let y = 2.8; y < h + 0.6; y += 0.9) block('wall', 0xb9bdbe, x - 0.15, x + 0.73, y, y + 0.07, 0.15, 0.75); }
    });
    // the sides: only those the lot lies in front of
    for (const s of [-1, 1]) place(s * w / 2, 0, s < 0 ? -d : 0, s * PI / 2, () => {
      if (abs(along + s * w / 2) > LOT) return;
      const n = round(d / 6), row = Array.from({ length: n }, () => (fine ? '...d.w' : '.')[floor(rand() * 6)] ?? '.').join('');
      wall(d, h, skin, openings(d, h, row, (high[s < 0 ? 0 : high.length - 1] === '.' ? '.' : high.at(-1)).repeat(n), 1), stripe);
      block('wall', trim, -0.16, d, h - 0.4, h + 0.12, -0.3, 0.16);
      pipe(d * round(n * 0.7) / n);
    });
    // a plain box inside throws the shadow of it all, and stops the sky from shining through where cells of different sizes meet
    g.casts(true); block(surface, dim(color, 0.9), 0.5 - w / 2, w / 2 - 0.5, 0, h - 0.3, -d, -0.5);
    g.in(mm(Tr(0, 0, -d), Ry(PI)), () => front('wall', color, -w / 2, w / 2, 0, h, 0)).casts(false);
    if (rich) return top(w, d, h, name, flat, has('r'));
    if (!flat) return;
    for (let i = fine ? floor(pick(2, 5)) : 2; i--;) place(pick(-0.42, 0.42) * w, h, -pick(2, d * 0.5), 0, unit);
    if (fine && has('r')) {
      for (let i = 0, n = ceil(w / 2.5); i <= n; i++) block('wall', 0xc6c9c8, (i / n - 0.5) * (w - 0.6) - 0.035, (i / n - 0.5) * (w - 0.6) + 0.035, h, h + 1.2, -0.37, -0.3);
      for (const y of [0.65, 1.15]) block('wall', 0xc6c9c8, 0.3 - w / 2, w / 2 - 0.3, h + y, h + y + 0.07, -0.37, -0.3);
    }
  }
  /** The yard in front of the gates, as far as the trees leave room. */
  const apron = (w, out) => { const z = min(14, out - 32); piece('asphalt', dim(0xcfcabf, pick(0.85, 1.05)), [[-1, 0.06, z], [w + 1, 0.06, z], [w + 1, 0.06, 0], [-1, 0.06, 0]], UP); front('concrete', 0xb9b6ad, -1, w + 1, -0.1, 0.06, z); };
  /** A ladder in a cage. */
  function climb(x, h) {
    for (const s of [0, 0.5]) block('wall', 0xa9adae, x + s, x + s + 0.06, 2.4, h + 1.2, 0.2, 0.26);
    for (let y = 2.6; y < h + 0.6; y += 0.3) front('wall', 0xa9adae, x, x + 0.5, y, y + 0.04, 0.23);
    for (let y = 3.6; y < h + 1.2; y += 1.1) for (const [a, b] of [[x - 0.12, x - 0.06], [x + 0.62, x + 0.68]]) block('wall', 0xa9adae, a, b, y, y + 0.06, 0.2, 0.9);
    for (let y = 3.6; y < h + 1.2; y += 1.1) front('wall', 0xa9adae, x - 0.12, x + 0.68, y, y + 0.06, 0.9);
    for (const a of [-0.1, 0.25, 0.6]) front('wall', 0xa9adae, x + a, x + a + 0.05, 3.6, h + 1.2, 0.92);
  }
  const ZINC = 0xb4b9bb, pipeUp = (r, t) => use('wall', dim(rand() < 0.3 ? 0x6d5848 : ZINC, pick(0.65, 1))).in(Rx(-PI / 2), () => g.lathe([[r, 0], [r, t], [r * 1.9, t], [r * 0.3, t + r * 1.4]], 8)); // with a hat against the rain
  /** What stands on the roof, most of it near the front: from the lot only that shows over the edge. */
  function top(w, d, h, name, flat, rail) {
    const rod = (x, y0, y1, r) => block('wall', 0x9a9fa1, x - r, x + r, y0, y1, -r, r), line = (x) => (flat ? 0 : name === 'brick' ? 1.2 : (0.5 - abs(x) / w) * w * 0.18);
    for (let i = floor(w / (flat ? 6.5 : 11)); i--;) { const x = pick(-0.46, 0.46) * w; place(x, h + line(x) - 0.1, -pick(0.9, d * 0.35), 0, flat ? unit : () => pipeUp(pick(0.18, 0.4), pick(0.8, 1.8))); }
    if (rand() < 0.7) place(pick(-0.4, 0.4) * w, h, -pick(1, 5), 0, () => { // an antenna, held by wires
      const t = pick(3, 7); rod(0, 0, t, 0.045);
      for (let k = 0; k < 4; k++) block('wall', 0x9a9fa1, -0.7 + k * 0.1, 0.7 - k * 0.1, t - 0.3 - k * 0.35, t - 0.25 - k * 0.35, -0.03, 0.03);
    });
    for (const s of [-1, 1]) place(s * (w / 2 - 0.3), h, -0.3, 0, () => rod(0, 0, 2, 0.03)); // against lightning
    if (!flat) return;
    if (d > 20) place(pick(-0.3, 0.3) * w, h, -pick(5, 9), 0, () => { const t = pick(2.6, 3.4); block('cladding', dim(SKINS[name].color, 0.94), -2.4, 2.4, 0, t, -5, 0); block('wall', SKINS[name].trim, -2.55, 2.55, t, t + 0.2, -5.1, 0.15); block('wall', 0x565c60, 0.6, 1.5, 0, 2.1, -0.1, 0.06); }); // the way up, or a lift
    if (rail) for (let i = 0, n = ceil(w / 2); i <= n; i++) place((i / n - 0.5) * (w - 0.6), h, -0.33, 0, () => rod(0, 0, 1.15, 0.03));
    if (rail) for (const y of [0.62, 1.12]) block('wall', 0xc6c9c8, 0.3 - w / 2, w / 2 - 0.3, h + y, h + y + 0.05, -0.36, -0.31);
  }
  /** Ventilation on a roof. */
  function unit() {
    const w = pick(0.8, 2.6), t = pick(1, 2.3), tone = pick(0.7, 1), kind = rand();
    if (rich && kind > 0.35) {
      if (kind < 0.55) return pipeUp(pick(0.14, 0.38), pick(1.2, 3.6));
      if (kind < 0.7) { // a duct that comes out, runs along and goes down again
        const l = pick(3, 9); block('wall', dim(ZINC, tone), 0, l, 0.5, 1.3, -0.8, 0); for (const x of [0, l - 0.8]) block('wall', dim(ZINC, tone * 0.95), x, x + 0.8, 0, 1.45, -0.85, 0.06);
        for (let x = 1.2; x < l - 1; x += 1.2) block('wall', dim(ZINC, tone * 0.8), x, x + 0.07, 0.45, 1.35, -0.85, 0.05); return;
      }
      if (kind < 0.85) { // fans that cool something below
        for (let k = 0; k < 2; k++) { const x = k * 1.9 - 1.9; block('wall', dim(0xc8c9c2, tone), x, x + 1.75, 0.35, 1.5, -1.6, 0); front('wall', 0x42474a, x + 0.12, x + 1.63, 0.5, 1.3, 0.07); use('wall', 0x3a3e40).in(mm(Tr(x + 0.87, 1.5, -0.8), Rx(-PI / 2)), () => g.lathe([[0.66, 0], [0.66, 0.22], [0.5, 0.2]], 12)); for (const a of [0.1, 1.55]) block('wall', DARK, x + a, x + a + 0.1, 0, 0.35, -0.2, -0.1); } return;
      }
    }
    if (kind < 0.35) use('wall', dim(0xb4b9bb, tone)).in(Rx(-PI / 2), () => g.lathe([[0.32, 0], [0.32, t], [0.62, t], [0.55, t + 0.35], [0, t + 0.45]], fine ? 10 : 4)); // a fan under its hood
    else {
      block('wall', dim(0xb4b9bb, tone), -w, w, 0, t, -2, 0);
      if (fine && kind < 0.8) block('wall', dim(0x4c5154, tone), 0.1 - w, w - 0.1, 0.3, t - 0.2, 0, 0.12); // its grille
    }
  }

  // ---- the tall things ----
  const turned = (surface, color, outline, seg) => use(surface, color).casts(true).in(Rx(-PI / 2), () => g.lathe(outline, seg)).casts(false);
  function waterTower() {
    turned('facade', 0xcac5b9, [[3.4, 0], [2.6, 4], [2.5, 21], [3.4, 24], [11.5, 32], [12, 33], [12, 35.5], [11.6, 36], [3, 37], [3, 39], [0, 39.3]], fine ? 28 : 14);
    turned('glass', 0x59636b, [[12.3, 33.6], [12.3, 34.6]], fine ? 28 : 14);
    if (rich) for (let k = 0; k < 28; k++) place(0, 0, 0, k / 28 * 2 * PI, () => { // mullions, a rail round the roof, aerials
      front('wall', 0x8f9596, -0.09, 0.09, 33.5, 34.7, 12.36); block('wall', 0xc6c9c8, -0.04, 0.04, 36, 37.1, 11.5, 11.58); front('wall', 0xc6c9c8, -1.32, 1.32, 37, 37.08, 11.5);
      if (k % 7 === 2) { block('wall', 0xd6d8d5, -0.25, 0.25, 36.4, 38.6, 11.6, 11.8); block('wall', 0x8f9596, -0.05, 0.05, 36, 40.5, 11.4, 11.5); }
    });
    block('wall', 0xc6c9c8, -0.1, 0.1, 39, 47, -0.1, 0.1);
  }
  function chimney(height, color) {
    if (rich) g.dirt(0x1b1816, (x, y) => (y > height - 2.3) * 0.6); // soot, from a ring of points 4 m further down
    turned('facade', color, [[1.7, 0], ...(rich ? [[1.7 - 0.55 * (height - 6) / (height - 2.2), height - 6]] : []), [1.15, height - 2.2], [1.35, height - 2], [1.35, height - 1.2], [1.15, height - 1], [1.2, height], [0.9, height], [0.9, height - 1]], rich ? 24 : fine ? 14 : 8);
    g.dirt();
    if (fine) for (const y of [0.4, 0.62, 0.82]) turned('wall', 0x55504b, [[1.76 - 0.55 * y, height * y], [1.76 - 0.55 * y, height * y + 0.18]], 14);
    if (rich) { // a ladder, steel bands, a platform, rods against lightning
      for (const a of [-PI / 2, PI]) g.in(mm(Ry(a), Tr(0, 0, 1.75), Rx(-0.0165)), () => climb(-0.25, height - 2));
      for (let y = 3; y < height - 3; y += 2.3) turned('wall', 0x6b635b, [[1.72 - 0.58 * y / height, y], [1.72 - 0.58 * y / height, y + 0.07]], 14);
      for (let k = 0; k < 4; k++) g.in(Ry(k * PI / 2), () => block('wall', 0x6d7274, -0.02, 0.02, height - 1, height + 1.6, 1.2, 1.24));
    }
  }
  /** Wooden poles, `step` metres apart along x, and what hangs between them. */
  function powerLine(count, step) {
    for (let i = 0; i < count; i++) g.in(Tr(i * step, 0), () => {
      use('wall', 0x5b4c3e); g.tube([[0, 0, 0], [0, 11, 0]], [0.17, 0.11], { seg: 6, caps: false });
      block('wall', 0x6a6c6a, -0.06, 0.06, 10.2, 10.35, -1.2, 1.2);
      if (i && fine) for (const z of [-1.1, 0, 1.1]) use('wall', 0xb4b8ba).tube([0, 0.25, 0.5, 0.75, 1].map((t) => [-t * step, 10.45 - 4.4 * t * (1 - t), z]), 0.045, { seg: 3, caps: false, n: 2 });
    });
  }
  function silos() {
    for (let i = 0; i < 4; i++) g.in(Tr(i * 7.2, 0), () => {
      turned('facade', dim(0xd2cdc2, pick(0.9, 1)), [[3.5, 0], [3.5, 22], [3.3, 22.4], [0, 23]], fine ? 18 : 10);
    });
    if (rich) for (let i = 0; i < 4; i++) for (const a of [-PI / 2, 0]) g.in(mm(Tr(i * 7.2, 0), Ry(a), Tr(0, 0, 3.5)), () => { block('wall', 0x8d9496, 0.9, 1.05, 0, 22, -0.2, 0.12); if (i === 1) climb(-0.25, 21); });
    block('cladding', 0xb7bcbd, -2.5, 24, 22.6, 26, -2, 2);
    block('cladding', 0xb7bcbd, -7, -3.4, 0, 29, -2.5, 2.5);
  }

  ESTATE.forEach((side, k) => g.in(Ry(k * PI / 2), () => {
    angle = k * PI / 2;
    side.forEach((row, i) => { rand = rng(k * 31 + i * 7 + 5); fine = quality.fine && (rich || row[1] < 80); place(LOT + row[1], 0, row[0], -PI / 2, () => building(row)); });
  }));
  rand = rng(3); fine = quality.fine; tags = {};
  const stands = (k, along, out, fn) => g.in(mm(Ry(k * PI / 2), Tr(LOT + out, 0, along), Ry(-PI / 2)), fn);
  stands(1, 42, 150, waterTower);
  stands(3, -122, 66, () => chimney(31, 0xb27058));
  stands(0, 36, 96, () => chimney(38, 0xc4bfb4));
  stands(2, -50, 118, silos);
  stands(1, -190, 35, () => powerLine(9, 47));
}
