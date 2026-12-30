// The land outside the wall, out of reach: the verge with its weeds, fields, two roads, forest, and ridges up to where the haze has swallowed them.
// sky.js covers whatever lies more than 800 m ahead of the eye, so the ridges stand nearer and lower than in life, and cover the same angle.
import { Ry, Tr, circle, mm } from './builder.js';
import { SURFACE, mat } from './look.js';
import { rng } from './noise.js';
import { STANDS, STAND_LENGTH } from './stands.js';
import { createClouds } from './textures.js';
import { LOT } from './world.js';

const { PI, sin, cos, abs, min, max, hypot, floor, round, sqrt } = Math, UP = [0, 1, 0], NO_UV = Array(8).fill([0, 0]), BOTH = [0, 1, 2, 3, 4, 5];
const clamp = (v) => min(1, max(0, v)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The green stuff, all of one surface; thousands of colours, so not by mat(). */
const green = ([r, g, b], light = 1) => ({ surface: SURFACE.grass, color: min(255, r * light) << 16 | min(255, g * light) << 8 | min(255, b * light) });

// Bearings run from north (+z) over east (+x). Colours are sRGB; the tone of the grass texture darkens them by a third.
const STRAW = [172, 157, 109], DRY = [138, 133, 82], GREEN = [98, 111, 59], LUSH = [70, 88, 40], EARTH = [122, 106, 88], GRAVEL = [150, 144, 134], FOREST = [58, 72, 44];
const FIELDS = [[4, 42], [138, 156], [203, 250], [282, 300]].map((f) => f.map((v) => v * PI / 180)); // where no forest stands before the ridges
const wood = (b) => clamp(max(...FIELDS.map(([from, to]) => min(b - from, to - b))) * -30); // 1 in the forest, 0 in the fields
const roll = (b, s) => 0.5 * sin(2 * b + s) + 0.32 * sin(5 * b + s * 1.7) + 0.18 * sin(11 * b + s * 2.9);

// Three ridges: distance, height of the land and of the trees on it, which shrink as if they stood 1, 2 and 4 km away.
const RIDGES = [{ r: 430, low: 7, more: 4, tree: 8 }, { r: 492, low: 15, more: 6, tree: 6 }, { r: 556, low: 23, more: 9, tree: 4.2 }];
const top = (k, b) => RIDGES[k].low + RIDGES[k].more * roll(b, 2.2 + k * 2.6);
const RELIEF = [[330, () => 0], [400, (b) => top(0, b) * 0.35], [430, (b) => top(0, b)], [458, (b) => top(0, b) * 0.6 + 2], [492, (b) => top(1, b)], [524, (b) => (top(1, b) + top(2, b)) * 0.4], [556, (b) => top(2, b)], [600, (b) => top(2, b) - 14]];
function height(r, b) {
  const i = RELIEF.findIndex(([far]) => r <= far);
  if (i < 1) return 0;
  const [near, low] = RELIEF[i - 1], [far, high] = RELIEF[i], t = (r - near) / (far - near);
  return low(b) * (1 - t) + high(b) * t;
}
/** Rings round the lot: squares of half side q beside it, which turn into circles of radius q 430 m out. Returns the radius at a bearing. */
const ring = (q, b) => q * max(abs(sin(b)), abs(cos(b))) ** -(clamp((430 - q) / 160) ** 1.2);

const ROAD = 303; // the ring of the road round the estate, which ends in the woods in the south and the west
// Rows of the land in metres outside the lot; the third number is 1 for those that every profile has.
const NEAR = [[-0.5, -0.03, 1], [1.5, 0], [3.6, 0], [5.1, 0], [6.8, 0, 1], [11, 0], [18, 0, 1], [28, 0], [42, 0, 1], [60, 0], [82, 0, 1], [110, 0, 1]];
const FAR = [[84, -0.15, 1], [110, -0.02, 1], [143, 0], [170, 0, 1], [202, 0], ...RELIEF.slice(1).map(([r]) => [r - LOT, 0, 1])];

/** One sheet of land, `n` points round. dry(x, z): where the ditch behind the fence must leave room. */
function addLand(g, rows, n, dry) {
  const { size, data } = createClouds(), is = [], all = rows.length * n;
  const stain = (x, z, k) => data[((z * k) & (size - 1)) * size + ((x * k) & (size - 1))] / 255 - 0.5;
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

const SPRUCE = [[50, 64, 38], [70, 80, 44]], BROAD = [[84, 98, 46], [122, 120, 56]];
/** A tree at the edge of the forest. Spruces are piles of ragged skirts; the others clumps of leaves about a dark core, on a bare trunk if it is a pine. */
function addTree(g, x, y, z, h, { all, tips, sides }, tiers, rand) {
  const seg = all.length, clumps = 12 + tiers * 2;
  const kind = rand(), spruce = kind < 0.6, color = mix(...(spruce ? SPRUCE : BROAD), rand()), wide = h * (spruce ? 0.15 + rand() * 0.06 : 0.2 + rand() * 0.09), turn = rand() * 6;
  /** Rings of points round the trunk and a tip on top of them: [height, radius, light] each, in shares of the tree. */
  const pile = (rings, tip) => {
    rings.forEach(([up, r, light], k) => {
      g.shade(clamp(0.3 + up)).set(green(color, light * (0.8 + rand() * 0.4)));
      g.emit(all.map((i) => { const a = turn + (i + rand() * 0.5) / seg * 2 * PI, s = wide * r * (0.7 + rand() * 0.6); return [x + sin(a) * s, y + h * (up + (rand() - 0.5) * 0.07), z + cos(a) * s]; }), all.map((i) => { const a = turn + i / seg * 2 * PI; return [sin(a), 0.5 + up * 0.5, cos(a)]; }), NO_UV, []);
      if (k) g.emit([], [], [], sides);
    });
    g.set(green(color, 1.15)).emit([[x, y + h * tip, z]], [UP], NO_UV, tips);
  };
  if (spruce) { for (let k = 0; k < tiers; k++) pile([[0.04 + k * 0.8 / tiers, 1 - k / (tiers + 0.35), 0.8]], k + 1 < tiers ? 0.45 + k * 0.8 / tiers : 1); return; }
  const low = kind > 0.85 ? 0.45 : 0.06, half = (1 - low) / 2, mid = low + half;
  if (low === 0.45) g.shade(0.7).set(green([150, 104, 72])).in(Tr(x, y, z), () => g.vext(circle(0, 0, 0.2, 3), 0, h * 0.6));
  pile([[low + half * 0.3, 0.6, 0.5], [mid + half * 0.3, 0.75, 0.7]], 0.95);
  for (let i = 0; i < clumps; i++) { // three corners near each other on the crown
    const a = turn + i * 2.4, lift = 1 - (i + 0.5) / clumps * 1.7, n = [sin(a) * sqrt(1 - lift * lift), lift, cos(a) * sqrt(1 - lift * lift)];
    const ps = [0, 2.1, 4.2].map((t) => { const s = 0.88 + rand() * 0.24, b = a + sin(t + i) * 0.6, v = lift + cos(t + i) * 0.4, flat = sqrt(max(0.05, 1 - v * v)); return [x + sin(b) * flat * wide * s, y + h * (mid + max(-1, min(1, v)) * half * s), z + cos(b) * flat * wide * s]; });
    g.shade(clamp(0.6 + lift * 0.4)).set(green(color, 0.75 + rand() * 0.5 + lift * 0.15)).emit(ps, [n, n, n], NO_UV, [0, 1, 2]);
  }
}

function addForest(g, fine, rand) {
  const seg = fine ? 6 : 5, all = Array.from({ length: seg }, (_, i) => i), next = (i) => (i + 1) % seg;
  const hoop = { all, tips: all.flatMap((i) => [i - seg, next(i) - seg, 0]), sides: all.flatMap((i) => [i - 2 * seg, next(i) - 2 * seg, next(i) - seg, i - 2 * seg, next(i) - seg, i - seg]) }; // corners counted back from the last
  RIDGES.forEach(({ r, tree }, k) => { // rows of trees up to the top
    for (const [down, step] of fine ? [[12, 15], [0, 4.4]] : [[0, 10]]) for (let b = 0; b < 2 * PI; b += step / r * (0.4 + rand() * 1.2)) {
      const q = r - down, size = tree * (0.6 + rand() * rand() * 1.1 + 0.25 * roll(floor(b * 9), k));
      addTooth(g, q * sin(b), height(q, b) - 1, q * cos(b), size * (0.4 + rand() * 0.4) + 1, size + 1, mix(FOREST, LUSH, rand() * 0.6), rand);
    }
  });
  for (const [q, step, whole] of fine ? [[348, 6, 0], [328, 8, 1], [321, 16, 1]] : [[336, 6, 0], [324, 17, 1]]) {
    for (let b = 0; b < 2 * PI; b += step / q * (0.4 + rand() * 1.2)) {
      const r = max(ring(q + 7 * roll(b, 1) + rand() * 7, b), ring(ROAD, b) + 9), x = r * sin(b), z = r * cos(b), h = (12 + rand() * 6) * (1 + 0.2 * roll(floor(b * 20), 4)), y = height(r, b) - 0.3;
      if (rand() > wood(b) + (whole ? 0.03 : 0)) continue; // a few stand alone in the fields
      if (whole) addTree(g, x, y, z, h * (q < 322 ? 0.35 + rand() * 0.6 : 1), hoop, fine ? 3 : 2, rand); else addTooth(g, x, y, z, h * 0.45, h, FOREST, rand);
    }
  }
  g.shade(1);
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
      const gap = 1.9 - 1.525 + round(rand() * 104) * 3.05 - LOT; // between two pieces of the wall
      for (let k = 0; k < 2; k++) tuft(LOT - 0.74, gap + rand() * 0.4, 0.12 + rand() * 0.2, 5, mix(GREEN, STRAW, rand()));
    });
  }
  g.shade(1);
}

const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const at = (q, degrees, turn = 0) => { const b = degrees * PI / 180, r = ring(q, b); return mm(Tr(r * sin(b), height(r, b), r * cos(b)), Ry(b + turn)); };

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
  const park = (q, degrees, turn, trailer) => g.in(at(q, degrees, turn), () => {
    const color = [0xd9dbdc, 0x2b3038, 0x8a9096, 0x7c2420, 0x27405f, 0xc9c4b4][(rand() * 6) | 0];
    if (trailer) { box(2.5, 13, 1.15, 3.9, 0, [0xe4e4e0, 0x3d5f86, 0xb9a26a][(rand() * 3) | 0]); box(2.3, 3.6, 0.1, 1.1, -3.6, 0x1c1d1f); box(1.6, 0.4, 0, 1.1, 4, 0x33363a); return; }
    box(1.75, 4.4, 0.35, 0.85, 0, color); box(1.72, 0.7, 0, 0.6, 1.35, 0x17181a); box(1.72, 0.7, 0, 0.6, -1.35, 0x17181a); box(1.5, 2.3, 0.85, 1.36, -0.25, 0x20262c); box(1.45, 1.7, 1.36, 1.44, -0.3, color);
  });
  for (let i = 0; i < 10; i++) park(ROAD - 9, (i < 5 ? 82.4 : 67.5) - i * 0.62 - rand() * 0.1, rand() * 0.06, false);
  for (const [b, turn] of [[7, PI / 2], [10.5, PI / 2 + 0.03], [-14, PI / 2], [62, 0.1]]) park(ROAD - 9, b, turn, true);
}

export function addHorizon(g, { fine }) {
  const rand = rng(41), some = (rows) => rows.filter((row) => fine || row[2]), stood = ([x, z], k) => STANDS[k] !== null && x > LOT && abs(z - STANDS[k]) < STAND_LENGTH / 2 + 5;
  const dry = (x, z) => (x > LOT && abs(z - 33) < 6) || [[x, z], [-z, x], [-x, -z], [z, -x]].some(stood);
  addLand(g, some(NEAR), fine ? 160 : 64, dry);
  addLand(g, some(FAR), fine ? 80 : 48, dry);
  addForest(g, fine, rand);
  addLandmarks(g, rand);
  addWeeds(g, [0, 69, 300][fine], rand);
  const asphalt = mat('asphalt', 0xdedad2), gravel = mat('asphalt', 0xfff6e6), slope = green(DRY), bed = (w, up, foot) => [[-w - foot, -0.3], [-w - 0.6, up, slope], [-w, up, gravel], [w, up, asphalt], [w + 0.6, up, gravel], [w + foot, -0.3, slope]];
  const steps = fine ? 96 : 36, round = Array.from({ length: steps + 1 }, (_, i) => { const b = (i / steps * 256 - 98) * PI / 180, r = ring(ROAD, b); return [r * sin(b), height(r, b), r * cos(b)]; });
  addRoad(g, round, bed(3.4, 0.5, 2.6));
  addRoad(g, [[160.5, 0, 33], [200, 0, 33], [240, 0, 29.5], [285, 0, 29.5], [297, 0.36, 29.5], [301, 0.36, 29.5]], bed(2.8, 0.1, 1.2)); // to the lot, between two warehouses
  if (fine) addParked(g, rand);
}
