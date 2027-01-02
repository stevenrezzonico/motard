// The land outside the wall, out of reach: the verge with its weeds, fields, two roads, forest, and ridges up to where the haze has swallowed them.
// sky.js covers whatever lies more than 800 m ahead of the eye, on a large lot twice that, so the ridges stand nearer and lower than in life, and cover the same angle.
import { Ry, Tr, circle, mm } from './builder.js';
import { PIECES } from './detail/leaves.js';
import { SURFACE, mat } from './look.js';
import { rng } from './noise.js';
import { FAR as PICTURES, SHEET, WIDE } from './photo/recipes/leaves.js';
import { addGrass } from './photo/tree.js';
import { WIDER } from './map.js';
import { STANDS, STAND_LENGTH } from './stands.js';
import { cloud } from './textures.js';
import { uv } from './trees.js';
import { LOT } from './world.js';

const { PI, sin, cos, abs, min, max, hypot, floor, round, sqrt } = Math, UP = [0, 1, 0], OUT = LOT - 160, NO_UV = Array(8).fill([0, 0]), BOTH = [0, 1, 2, 3, 4, 5];
const clamp = (v) => min(1, max(0, v)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The green stuff, all of one surface; thousands of colours, so not by mat(). */
const pack = ([r, g, b], light = 1) => min(255, r * light) << 16 | min(255, g * light) << 8 | min(255, b * light), green = (color, light) => ({ surface: SURFACE.grass, color: pack(color, light) });

// Bearings run from north (+z) over east (+x). Colours are sRGB; the tone of the grass texture darkens them by a third.
const STRAW = [172, 157, 109], DRY = [138, 133, 82], GREEN = [98, 111, 59], LUSH = [70, 88, 40], EARTH = [122, 106, 88], GRAVEL = [150, 144, 134], FOREST = [58, 72, 44];
const FIELDS = [[4, 42], [138, 156], [203, 250], [282, 300]].map((f) => f.map((v) => v * PI / 180)); // where no forest stands before the ridges
const wood = (b) => clamp(max(...FIELDS.map(([from, to]) => min(b - from, to - b))) * -30); // 1 in the forest, 0 in the fields
const roll = (b, s) => 0.5 * sin(2 * b + s) + 0.32 * sin(5 * b + s * 1.7) + 0.18 * sin(11 * b + s * 2.9);

// All distances from the middle below are for a lot of 320 m; round a larger one everything lies OUT metres further away.
// Three ridges: distance, height of the land and of the trees on it, which shrink as if they stood 1, 2 and 4 km away.
const RIDGES = [{ r: 430 + OUT, low: 7, more: 4, tree: 8 }, { r: 492 + OUT, low: 15, more: 6, tree: 6 }, { r: 556 + OUT, low: 23, more: 9, tree: 4.2 }];
const top = (k, b) => RIDGES[k].low + RIDGES[k].more * roll(b, 2.2 + k * 2.6);
const RELIEF = [[330, () => 0], [400, (b) => top(0, b) * 0.35], [430, (b) => top(0, b)], [458, (b) => top(0, b) * 0.6 + 2], [492, (b) => top(1, b)], [524, (b) => (top(1, b) + top(2, b)) * 0.4], [556, (b) => top(2, b)], [600, (b) => top(2, b) - 14]].map(([r, high]) => [r + OUT, high]);
function height(r, b) {
  const i = RELIEF.findIndex(([far]) => r <= far);
  if (i < 1) return 0;
  const [near, low] = RELIEF[i - 1], [far, high] = RELIEF[i], t = (r - near) / (far - near);
  return low(b) * (1 - t) + high(b) * t;
}
/** Rings round the lot: squares of half side q beside it, which turn into circles of radius q at the first ridge. Returns the radius at a bearing. */
const ring = (q, b) => q * max(abs(sin(b)), abs(cos(b))) ** -(clamp((430 + OUT - q) / 160) ** 1.2);

const ROAD = 303 + OUT; // the ring of the road round the estate, which ends in the woods in the south and the west
// Rows of the land in metres outside the lot; the third number is 1 for those that every profile has.
const NEAR = [[-0.5, -0.03, 1], [1.5, 0], [3.6, 0], [5.1, 0], [6.8, 0, 1], [11, 0], [18, 0, 1], [28, 0], [42, 0, 1], [60, 0], [82, 0, 1], [110, 0, 1]];
const FAR = [[84, -0.15, 1], [110, -0.02, 1], [143, 0], [170, 0, 1], [202, 0], ...RELIEF.slice(1).map(([r]) => [r - LOT, 0, 1])];

/** One sheet of land, `n` points round. dry(x, z): where the ditch behind the fence must leave room. */
function addLand(g, rows, n, dry) {
  const is = [], all = rows.length * n, stain = (x, z, k) => cloud(x, z, k) - 0.5;
  for (const [out, under] of rows) for (let i = 0; i < n; i++) {
    const side = floor(i * 4 / n), along = i * 8 / n - side * 2 - 1, b = (Math.atan2(along, 1) + side * PI / 2 + PI * 2) % (PI * 2), r = ring(LOT + out, b), x = r * sin(b), z = r * cos(b); // evenly along the wall
    const trees = clamp((out - 145) / 15) * wood(b), patch = stain(x, z, 1.1) + stain(z, x, 3.7) * 0.7, ditch = out === 5.1 && !dry(x, z), slope = clamp((out - 250) / 20);
    let color = mix(mix(DRY, STRAW, clamp(0.35 + patch * 2.4)), GREEN, clamp(0.35 - stain(z, x, 1.9) * 4));
    if (ditch) color = mix(color, LUSH, 0.8);
    color = mix(color, mix(GRAVEL, EARTH, clamp(patch + 0.3)), clamp(1.3 - out / 4 + patch * 1.5));
    if (out > 135) { // fields, each of its own crop
      const crop = [STRAW, GREEN, [206, 182, 118], EARTH, DRY][floor(b * 9 + (out > 205 ? 2 : 0)) * 7 % 5];
      color = mix(mix(color, crop, 0.75), mix(FOREST, LUSH, clamp(stain(x, z, 2.3) + 0.2)), max(trees, slope));
    }
    g.set(green(color)).emit([[x, height(r, b) + under - (ditch ? 0.55 : 0), z]], [[-0.6 * slope * sin(b), 1 - 0.3 * slope, -0.6 * slope * cos(b)]], NO_UV, []); // the woods on the ridges stand upright, whatever the slope
  }
  for (let k = n; k < all; k += n) for (let i = 0; i < n; i++) {
    const a = k + i - all, b = k + (i + 1) % n - all;
    is.push(a - n, a, b, a - n, b, b - n);
  }
  g.emit([], [], [], is);
}

/** A band along a line of points [x, y, z], from strip to strip: [metres from the middle, metres up, what lies between the one before and here]. */
function addRoad(g, line, strips) {
  const across = line.map((p, i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], l = hypot(b[0] - a[0], b[2] - a[2]); return [(b[2] - a[2]) / l, (a[0] - b[0]) / l]; });
  strips.slice(1).forEach(([to, high, what], k) => {
    const [from, low] = strips[k], ps = [], is = [];
    line.forEach(([x, y, z], i) => { for (const [s, u] of [[from, low], [to, high]]) ps.push([x + across[i][0] * s, y + u, z + across[i][1] * s]); if (i) { const o = i * 2; is.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); } });
    g.set(what).emit(ps, ps.map(() => UP), ps.map(() => NO_UV[0]), is);
  });
}

/** A tree far away, facing the lot: a ragged triangle for a spruce, a round head for the others. Its foot stands in the wood below. */
function addTooth(g, x, y, z, w, h, color, rand) {
  const l = hypot(x, z), ix = -x / l, iz = -z / l, turn = rand() - 0.5, n = [ix * 0.8 - iz * turn, 0.45, iz * 0.8 + ix * turn], at = (s, u) => [x - iz * s * w, y + u * h, z + ix * s * w];
  const ps = rand() < 0.7 ? [at(-0.6, 0), at(0.6, 0), at(rand() * 0.2 - 0.1, 1.1)] : [at(-0.7, 0), at(0.7, 0), at(0.4, 0.75), at(-0.3, 0.82)];
  g.set(green(color, 0.8 + rand() * 0.4)).emit(ps, ps.map(() => n), NO_UV, ps.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
}

const SPRUCE = [[78, 98, 66], [98, 116, 76]], BROAD = [[104, 134, 74], [150, 156, 84]], TRUNK = [150, 112, 84];
/** A tree at the edge of the forest, on cards that face the lot: a spruce is one branch of the sheet upright, twice, about a dark core; the others are bunches of leaves about one, on a bare trunk if it is a pine. */
function addTree(g, x, y, z, h, cards, rand) {
  const l = hypot(x, z), ix = -x / l, iz = -z / l, at = (s, u, near) => [x - iz * s + ix * near, y + u, z + ix * s + iz * near], facing = (s, u) => [ix * 0.7 - iz * s, u, iz * 0.7 + ix * s];
  const paint = (surface, [r, g, b], light) => ({ surface: SURFACE[surface], color: min(255, r * light) << 16 | min(255, g * light) << 8 | min(255, b * light) });
  const kind = rand(), spruce = kind < 0.6, pine = kind > 0.85, color = mix(...(spruce ? SPRUCE : BROAD), rand());
  if (spruce) {
    const wide = h * (0.19 + rand() * 0.06), needles = paint('bark', color, 0.85 + rand() * 0.35);
    for (let k = 0; k < cards; k++) {
      const high = h * (k ? 0.62 : 1), w = wide * (k ? 0.9 : 1), flip = rand() < 0.5 ? 1 : -1, lean = (rand() - 0.5) * 0.06 * h, ps = [at(-w, 0, k), at(w, 0, k), at(w + lean, high, k * 0.3), at(-w + lean, high, k * 0.3)];
      g.shade((_, up) => 0.35 + 0.6 * clamp((up - y) / h * 1.4)).set(needles).emit(ps, [facing(-0.7, 0.5), facing(0.7, 0.5), facing(0.5, 0.9), facing(-0.5, 0.9)], [[0, 0.5 - flip / 2], [0, 0.5 + flip / 2], [1, 0.5 + flip / 2], [1, 0.5 - flip / 2]].map(([a, b]) => uv(PIECES.spruce, a, b)), [0, 1, 2, 0, 2, 3]);
    }
    g.shade(0.4).set(green(SPRUCE[0], 0.55)).emit([at(-wide * 0.42, 0, -0.5), at(wide * 0.42, 0, -0.5), at(0, h * 0.85, -0.5)], [facing(-0.5, 0.6), facing(0.5, 0.6), facing(0, 0.8)], NO_UV, [0, 1, 2]);
    return;
  }
  const low = pine ? 0.5 : 0.04, half = (1 - low) / 2, wide = h * (0.17 + rand() * 0.07), r = h * (pine ? 0.15 : 0.19);
  if (pine) g.shade(0.8).set(green(TRUNK)).emit([at(-0.22, 0, 0), at(0.22, 0, 0), at(0.1, h * 0.8, 0), at(-0.1, h * 0.8, 0)], [facing(-0.7, 0), facing(0.7, 0), facing(0.7, 0), facing(-0.7, 0)], NO_UV, [0, 1, 2, 0, 2, 3]);
  const heart = [0, 1, 2, 3, 4, 5].map((i) => [sin(i * PI / 3) * wide * 0.62, h * (low + half) - cos(i * PI / 3) * h * half * 0.72]);
  g.shade(0.4).set(green(color, 0.42)).emit(heart.map(([s, u]) => at(s, u, -0.5)), heart.map(([s]) => facing(s / wide, 0.5)), NO_UV, [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  for (let i = 0, n = cards * 5; i < n; i++) { // from the foot up, round the rim more than in the middle
    const lift = (i + rand()) / n * 1.7 - 0.8, far = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.75) * sqrt(max(0, 1 - lift * lift)), s = far * wide, u = h * (low + half * (1 + lift * 0.85)), turn = rand() * 6.3, c = cos(turn) * r, d = sin(turn) * r;
    const ps = [at(s - c + d, u - d - c, i * 0.2), at(s + c + d, u + d - c, i * 0.2), at(s + c - d, u + d + c, i * 0.2), at(s - c - d, u - d + c, i * 0.2)];
    g.shade(clamp(0.65 + lift * 0.4)).set(paint('leaves', color, 0.8 + rand() * 0.4)).emit(ps, ps.map((p) => facing(((p[0] - x) * -iz + (p[2] - z) * ix) / wide * 0.6, (p[1] - y - h * (low + half)) / (h * half) * 0.6 + 0.35)), [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => uv(PIECES[pine ? 'pine' : 'broad'], a, b)), [0, 1, 2, 0, 2, 3]);
  }
}

function addForest(g, fine, rand) {
  RIDGES.forEach(({ r, tree }, k) => { // rows of trees up to the top
    for (const [down, step] of fine ? [[12, 15], [0, 4.4]] : [[0, 10]]) for (let b = 0; b < 2 * PI; b += step / r * (0.4 + rand() * 1.2)) {
      const q = r - down, size = tree * (0.6 + rand() * rand() * 1.1 + 0.25 * roll(floor(b * 9), k));
      addTooth(g, q * sin(b), height(q, b) - 1, q * cos(b), size * (0.4 + rand() * 0.4) + 1, size + 1, mix(FOREST, LUSH, rand() * 0.6), rand);
    }
  });
  for (const [q0, step, whole] of fine ? [[348, 6, 0], [328, 8, 1], [321, 16, 1]] : [[336, 6, 0], [324, 17, 1]]) {
    const q = q0 + OUT;
    for (let b = 0; b < 2 * PI; b += step / q * (0.4 + rand() * 1.2)) {
      const r = max(ring(q + 7 * roll(b, 1) + rand() * 7, b), ring(ROAD, b) + 9), x = r * sin(b), z = r * cos(b), h = (12 + rand() * 6) * (1 + 0.2 * roll(floor(b * 20), 4)), y = height(r, b) - 0.3;
      if (rand() > wood(b) + (whole ? 0.03 : 0)) continue; // a few stand alone in the fields
      if (whole || fine) addTree(g, x, y, z, h * (q0 < 322 ? 0.35 + rand() * 0.6 : 1), whole && fine ? 2 : 1, rand); else addTooth(g, x, y, z, h * 0.45, h, FOREST, rand);
    }
  }
  g.shade(1);
}

/** The same for the finest profile: every tree is a picture of one, on a card that faces the lot. The nearest rows first: what they hide then costs nothing. */
function addWoods(g, rand) {
  const some = (a, b) => a + (b - a) * rand(), [left, up] = SHEET.far;
  const plant = (r, b, h, pale, low) => {
    const x = r * sin(b), z = r * cos(b), l = hypot(x, z), ix = -x / l, iz = -z / l, stand = cloud(x + 900, z, 0.9) + some(-0.25, 0.25), kind = stand > 0.56 ? 'broad' : stand > 0.4 ? 'spruce' : low ? 'broad' : 'pine', [first, many] = PICTURES[kind];
    const y = height(r, b) - 0.4 - (pale && kind === 'pine' ? h * 0.35 : 0), u = (left + (first + floor(rand() * many)) * WIDE) / 2048, w = h * 0.22 * some(0.85, 1.3), flip = rand() < 0.5 ? -1 : 1, at = (s, v) => [x - iz * s * w, y + v * h, z + ix * s * w], facing = (s, v) => [ix * 0.8 - iz * s * 0.6, v, iz * 0.8 + ix * s * 0.6], across = (s) => u + (WIDE / 2 + flip * s * (WIDE / 2 - 3)) / 2048;
    const color = mix(mix(...{ broad: rand() < 0.1 ? [[152, 138, 76], [136, 134, 78]] : [[92, 112, 62], [114, 128, 72]], spruce: [[74, 92, 58], [92, 108, 66]], pine: [[92, 108, 74], [104, 118, 80]] }[kind], rand()), [140, 156, 168], pale);
    const light = some(0.85, 1.15), top = pack(color, light), foot = kind === 'pine' ? pack(mix([124, 98, 80], [140, 156, 168], pale), light) : top; // of a pine the lower half is trunk
    g.shade((_, high) => 0.35 + 0.6 * clamp((high - y) / h)).set({ surface: SURFACE[kind === 'broad' ? 'leaves' : 'bark'] });
    g.emit([at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)], [facing(-1, 0.3), facing(1, 0.3), facing(1, 0.9), facing(-1, 0.9)], [[-1, 380], [1, 380], [1, 4], [-1, 4]].map(([s, v]) => [across(s), (up + v) / 2048]), [0, 1, 2, 0, 2, 3], undefined, [foot, foot, top, top]);
  };
  for (const [q0, step, alone] of [[318, 14, 0.05], [324, 6, 0.03], [331, 5, 0.01], [340, 5.5, 0], [351, 6.5, 0], [364, 7, 0], [378, 7.5, 0], [393, 8, 0], [409, 8, 0]]) { // the wood from its edge to the first ridge; a few trees stand alone in the fields
    const q = q0 + OUT;
    for (let b = 0; b < 2 * PI; b += step / q * some(0.35, 1.5)) {
      const r = max(ring(q + 7 * roll(b, 1) + rand() * 9, b), ring(ROAD, b) + 9), edge = q0 < 325;
      if (rand() < wood(b) + alone) plant(r, b, (edge && rand() < 0.6 ? some(3, 8) : some(9, 17)) * (1 + 0.2 * roll(floor(b * 20), 4)), 0);
    }
  }
  RIDGES.forEach(({ r, tree }, k) => { // the further ones are as small as they would be 1, 2 and 4 km away
    for (const down of [16, 7, 0]) for (let b = 0; b < 2 * PI; b += tree * 0.42 / r * some(0.3, 1.7)) plant(r - down + rand() * 4, b, tree * (0.75 + 0.6 * rand() * rand() + 0.3 * roll(floor(b * 23), k)) + 1, 0.12 + k * 0.16, down > 7);
  });
  g.shade(1);
}

/** And tall grass along the wall and the fence, thinner further out. */
function addVerge(g, rand) {
  for (let k = 0; k < 4; k++) g.in(Ry(k * PI / 2), () => {
    for (let z = -LOT; z < LOT; z += 0.1 + rand() * 0.9) {
      const q = rand(), tall = cloud(z * 9, k * 77, 1) * 1.1 * (1 - q * q * 0.6), color = pack(mix(mix(GREEN, STRAW, rand() * 1.1), [168, 152, 108], rand() * 0.7));
      g.in(Tr(LOT + 0.45 + q * q * 7, 0, z), () => addGrass(g, color, ...(rand() < 0.55 ? [0.9 + rand(), 0.16 + tall * 0.4] : [0.3 + rand() * 0.25, 0.3 + tall]), rand));
      if (rand() < 0.3) g.in(Tr(LOT - 0.73, 0, z), () => addGrass(g, color, 0.2 + rand() * 0.2, 0.12 + rand() * 0.16, rand));
    }
  });
}

/** Grass and tall weeds in bunches along the wall, and in the gaps at its foot: blades of one triangle, seen from both sides. */
function addWeeds(g, bunches, rand) {
  const blade = (x, y, z, a, h, lean, w) => {
    const s = sin(a), c = cos(a), p = [x - c * w, y, z + s * w], q = [x + c * w, y, z - s * w], tip = [x + s * lean, y + h, z + c * lean], n = [-s * 0.4, 1, -c * 0.4], under = [s * 0.8, 1, c * 0.8];
    g.emit([p, q, tip, p, q, tip], [n, n, n, under, under, under], NO_UV, BOTH);
  };
  const tuft = (x, z, h, blades, color, plume) => {
    for (let k = 0; k < blades; k++) {
      const a = rand() * 6.3, up = plume ? k / blades * h * 0.6 : 0, long = h * (0.5 + rand() * 0.5) * (plume ? 0.45 : 1);
      if (k % 3 === 0) g.set(green(color, 0.75 + rand() * 0.5));
      if (plume && !k) blade(x, 0, z, a, h, 0.04, 0.012); else blade(x + sin(a) * 0.05, up, z + cos(a) * 0.05, a, long, long * (0.2 + rand() * 0.5), h * 0.02 + 0.008);
    }
    if (plume) { g.set(green(plume)); for (let k = 0; k < 3; k++) blade(x, h * (0.6 + k * 0.1), z, k * 2.1, h * 0.26, 0.09 - k * 0.02, 0.016); }
  };
  g.shade((x, y) => 0.4 + y * 1.3);
  for (let i = 0; i < bunches; i++) {
    const z = (rand() - 0.5) * 2 * LOT, tall = rand() < 0.7, x = LOT + 0.3 + rand() * rand() * (tall ? 1.5 : 5), color = mix(mix(GREEN, STRAW, rand()), LUSH, tall ? 0.6 : 0), plume = [0, [214, 180, 62], 0, [118, 78, 54], [204, 188, 156]][i % 5]; // goldenrod, dock, and what has gone to seed
    g.in(Ry(i % 4 * PI / 2), () => {
      for (let k = 0; k < 6; k++) { const high = tall && k; tuft(max(LOT + 0.1, x + (rand() - 0.5) * 1.4), z + (rand() - 0.5) * 4, (high ? 1.1 : 0.35) * (0.7 + rand() * 0.5), high && plume ? 6 : 5, color, high && plume); }
      const gap = 1.9 - 1.525 + round(rand() * 104 * WIDER) * 3.05 - LOT; // between two pieces of the wall
      for (let k = 0; k < 2; k++) tuft(LOT - 0.74, gap + rand() * 0.4, 0.12 + rand() * 0.2, 5, mix(GREEN, STRAW, rand()));
    });
  }
  g.shade(1);
}

const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const at = (q, degrees, turn = 0) => { const b = degrees * PI / 180, r = ring(q + OUT, b); return mm(Tr(r * sin(b), height(r, b), r * cos(b)), Ry(b + turn)); };

/** What gives the distance its scale. */
function addLandmarks(g, rand) {
  const wall = (color) => mat('wall', color), box = (w, d, from, to, color) => g.set(wall(color)).vext(rect(w, d), from, to);
  g.in(at(494, 62), () => { for (let i = 0; i < 9; i++) box(1.7 - i * 0.08, 1.7 - i * 0.08, i * 7, i * 7 + 7, i % 2 ? 0xd8d8d4 : 0xb5402c); }); // radio mast
  for (const [q, b, w, d, h, color] of [[352, 19, 22, 11, 5, 0x8e3527], [345, 24, 9, 8, 5.4, 0xd9c17c], [360, 28, 14, 8, 3.4, 0x8e3527], [350, 292, 16, 9, 4, 0x8e3527]]) { // farms
    g.in(at(q, b, 0.4), () => {
      box(w, d, 0, h, color);
      g.set(wall(0x5b5d60)).in(Tr(0, h), () => g.in(Ry(PI / 2), () => g.ext([[-d / 2 - 0.6, -0.2], [d / 2 + 0.6, -0.2], [0, d * 0.36]], w + 1)));
    });
  }
  for (let i = 0; i < 16; i++) g.in(at(318 + rand() * 60, i < 9 ? 7 + rand() * 9 : 215 + rand() * 25), () => g.set(wall(0xe9ebe6)).vext(circle(0, 0, 0.75, 7), 0, 1.25)); // bales of hay in white plastic
}

/** Cars and trailers left beside the road. In their own space they stand along z. */
function addParked(g, rand) {
  const box = (w, d, from, to, z, color) => g.set(mat('paint', color)).in(Tr(0, 0, z), () => g.vext(rect(w, d), from, to));
  const park = (degrees, turn, trailer) => g.in(at(294, degrees, turn), () => { // beside the ROAD
    const color = [0xd9dbdc, 0x2b3038, 0x8a9096, 0x7c2420, 0x27405f, 0xc9c4b4][(rand() * 6) | 0];
    if (trailer) { box(2.5, 13, 1.15, 3.9, 0, [0xe4e4e0, 0x3d5f86, 0xb9a26a][(rand() * 3) | 0]); box(2.3, 3.6, 0.1, 1.1, -3.6, 0x1c1d1f); box(1.6, 0.4, 0, 1.1, 4, 0x33363a); return; }
    box(1.75, 4.4, 0.35, 0.85, 0, color); box(1.72, 0.7, 0, 0.6, 1.35, 0x17181a); box(1.72, 0.7, 0, 0.6, -1.35, 0x17181a); box(1.5, 2.3, 0.85, 1.36, -0.25, 0x20262c); box(1.45, 1.7, 1.36, 1.44, -0.3, color);
  });
  for (let i = 0; i < 10; i++) park((i < 5 ? 82.4 : 67.5) - i * 0.62 - rand() * 0.1, rand() * 0.06, false);
  for (const [b, turn] of [[7, PI / 2], [10.5, PI / 2 + 0.03], [-14, PI / 2], [62, 0.1]]) park(b, turn, true);
}

export function addHorizon(g, { fine }) {
  const rand = rng(41), some = (rows) => rows.filter((row) => fine || row[2]), stood = ([x, z], k) => STANDS[k] !== null && x > LOT && abs(z - STANDS[k]) < STAND_LENGTH / 2 + 5;
  const dry = (x, z) => (x > LOT && abs(z - 33) < 6) || [[x, z], [-z, x], [-x, -z], [z, -x]].some(stood);
  addLand(g, some(NEAR), (fine ? 160 : 64) * WIDER, dry);
  addLand(g, some(FAR), (fine ? 80 : 48) * WIDER, dry);
  if (fine > 1) addWoods(g, rng(43)); else addForest(g, fine, rand);
  addLandmarks(g, rand);
  if (fine > 1) addVerge(g, rng(44)); else addWeeds(g, [0, 69][fine] * WIDER, rand);
  const asphalt = mat('asphalt', 0xdedad2), gravel = mat('asphalt', 0xfff6e6), slope = green(DRY), bed = (w, up, foot) => [[-w - foot, -0.3], [-w - 0.6, up, slope], [-w, up, gravel], [w, up, asphalt], [w + 0.6, up, gravel], [w + foot, -0.3, slope]];
  const steps = fine ? 96 : 36, round = Array.from({ length: steps + 1 }, (_, i) => { const b = (i / steps * 256 - 98) * PI / 180, r = ring(ROAD, b); return [r * sin(b), height(r, b), r * cos(b)]; });
  addRoad(g, round, bed(3.4, 0.5, 2.6));
  addRoad(g, [[160.5, 0, 33], [200, 0, 33], [240, 0, 29.5], [285, 0, 29.5], [297, 0.36, 29.5], [301, 0.36, 29.5]].map(([x, y, z]) => [x + OUT, y, z]), bed(2.8, 0.1, 1.2)); // to the lot, between two warehouses
  if (fine) addParked(g, rand);
}
