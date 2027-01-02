// Reads a map, the one file that says what stands on the lot and what is painted on it. docs/MAP.md is the standard; a file is checked against it here, because maps come from strangers.
// Groups and repeats are laid out, angles become radians, and the names of shapes, materials and colours what they stand for: whoever uses a map finds plain lists of what is where.
import airport from '../maps/airport.json' with { type: 'json' };
import circuit from '../maps/circuit.json' with { type: 'json' };
import lot from '../maps/lot.json' with { type: 'json' };
import { AIRFIELD } from './airfield.js';
import { hypot } from './math.js';
import { BUILD, DECK, along, frame, inside, outline, profile, ramp, spread, waist } from './pieces.js';
import { relief } from './relief.js';
import { own, refused } from './stored.js';

const { PI, abs, ceil, cos, floor, max, min, round, sin, tan } = Math, DEG = PI / 180;
const SIZES = [320, 640, 960]; // metres a side the square lot may have
/** Half the size of the lot a file asks for. */
export const lotOf = (raw) => (SIZES.includes(raw?.size) ? raw.size : SIZES[0]) / 2;
const FREE = 2; // metres from the fence in which nothing stands
export const MOST = { bytes: 1e6, objects: 1000, paint: 1500, pieces: 100, tracks: 2, 'marked places': 50, 'hills, mounds and areas': 100, 'low things': 100, cones: 44, containers: 48, 'hangars, towers and planes': 40, holes: 12, deep: 4 }; // twice as much of everything at once is too much for a common graphics card: the browser takes it away from the page. pieces: what is ridden on, ramps too; cones: as many as bones.js has room for; containers: as many as a puddle can mirror; deep: groups inside groups

// ---- checks: each takes a value, where it stands in the file, and the map so far, and gives the value back as the game wants it ----
const bad = (where, what) => { throw new Error(`${where}: ${what}`); };
const short = (key) => (key.length > 40 ? `${key.slice(0, 40)}...` : key);
const as = (is, check) => Object.assign(check, { is }); // is: what may be given, for the controls of form.js
const num = (low, high) => as({ number: [low, high] }, (v, where) => (typeof v === 'number' && v >= low && v <= high ? v : bad(where, `must be a number from ${low} to ${high}`)));
const int = (low, high) => as({ number: [low, high], step: 1 }, (v, where) => (Number.isInteger(v) && v >= low && v <= high ? v : bad(where, `must be a whole number from ${low} to ${high}`)));
const yes = as({ tick: true }, (v, where) => (typeof v === 'boolean' ? v : bad(where, 'must be true or false')));
const one = (...names) => as({ names }, (v, where) => (names.includes(v) ? v : bad(where, `must be one of: ${names.join(', ')}`)));
const list = (check, low, high) => (v, where, map) => (Array.isArray(v) && v.length >= low && v.length <= high ? v.map((w, i) => check(w, `${where}[${i}]`, map)) : bad(where, low === high ? `must be a list of ${low}` : `must be a list of ${low} to ${high}`));
const pair = (first, second = first) => as({ pair: [first.is, second.is] }, (v, where, map) => list((w) => w, 2, 2)(v, where).map((w, i) => (i ? second : first)(w, `${where}[${i}]`, map)));
/** Words for people: any letters. Words to be painted: those livery.js can draw. */
const words = (most) => as({ text: most }, (v, where) => (typeof v === 'string' && v.length <= most ? v : bad(where, `must be a text of ${most} letters at most`)));
const paintable = (most) => as({ text: most, painted: true }, (v, where) => { const text = typeof v === 'string' ? v.toUpperCase() : ''; return typeof v === 'string' && text.length <= most && /^[A-Z0-9 /-]*$/.test(text) ? text : bad(where, `must be a text of ${most} letters at most, of A to Z, 0 to 9, space, / and -`); });
const color = (named = {}) => as({ color: named }, (v, where) => (typeof v === 'string' && Object.hasOwn(named, v) ? named[v] : typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : bad(where, `must be a colour like "#c04030"${Object.keys(named).length ? ` or one of: ${Object.keys(named).join(', ')}` : ''}`)));
/** One value, or a list of them that a repeated thing goes through, one copy after the other. */
const inTurn = (check) => as({ turn: check.is }, (v, where, map) => { if (!Array.isArray(v)) return check(v, where, map); if (!v.length) bad(where, 'must not be empty'); const i = map.copy % v.length; return check(v[i], `${where}[${i}]`, map); });
const angle = as({ number: [-360, 360], step: 1 }, (v, where) => num(-360, 360)(v, where) * DEG);
/** A place along x or z, `less` metres from the fence or more. share: of the way from the middle to the fence. */
const reach = (less = 0, share = 1) => { const most = (lot) => share * lot - less, all = most(SIZES.at(-1) / 2); return as({ number: [-all, all] }, (v, where, map) => num(-most(map.lot), most(map.lot))(v, where)); };
const spot = pair(reach(0, 1.5)); // [x, z]: the corners are that far away in a group that is turned; where a thing comes to stand is checked below

/** table: what an object of the file may have, as key: [check, what it is if left out]. Without the second it has to be there; null: then it stays null. */
function fields(table, raw, where, map) {
  const at = (key) => (where ? `${where}.${short(key)}` : short(key));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad(where || 'the map', 'must be { ... }');
  for (const key of Object.keys(raw)) if (key === 'note') words(2000)(raw.note, at(key)); else if (!Object.hasOwn(table, key)) bad(at(key), `is not known; there is ${Object.keys(table).join(', ')}, note`);
  return Object.fromEntries(Object.entries(table).map(([key, [check, otherwise]]) => {
    const given = Object.hasOwn(raw, key);
    if (!given && otherwise === undefined) bad(at(key), 'is missing');
    return [key, given || otherwise !== null ? check(given ? raw[key] : otherwise, at(key), map) : null];
  }));
}
/** A list of things with names, each checked. */
const named = (check) => (v, where, map) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) bad(where, 'must be { ... }');
  return Object.fromEntries(Object.entries(v).filter(([name]) => name !== 'note').map(([name, w]) => [words(40)(name, where), check(w, `${where}.${short(name)}`, map)]));
};
const find = (kind) => as({ from: kind }, (v, where, map) => (typeof v === 'string' && Object.hasOwn(map[kind], v) ? map[kind][v] : bad(where, `must be one of the ${kind}: ${Object.keys(map[kind]).slice(0, 20).join(', ') || 'there are none'}`)));

// ---- shapes and materials ----
const long = num(0.5, 100), PARTS = { bend: { bend: [num(1, 100)], angle: [num(-360, 360)] }, straight: { straight: [long] }, flat: { flat: [long] }, down: { down: [long] }, to: { to: [pair(long, num(0, 15))] } };
const part = (v, where, map) => { const kind = Object.keys(PARTS).find((k) => v && Object.hasOwn(v, k)); return kind ? fields(PARTS[kind], v, where, map) : bad(where, `must have one of: ${Object.keys(PARTS).join(', ')}`); };
const parts = list(part, 1, 12), shape = (v, where, map) => (typeof v === 'string' ? find('shapes') : parts)(v, where, map);
const SURFACES = { concrete: 'slab', wood: 'wood', film: 'film' }; // of look.js: what one rides on; film is plywood with a brown skin
const OWN = Object.fromEntries(Object.entries(SURFACES).map(([name, surface]) => [name, { surface, color: null }])); // the materials that every map has
const INK = color(), MATERIAL = { surface: [one(...Object.keys(SURFACES))], color: [INK, null] }, material = (v, where, map) => { const { surface, color } = fields(MATERIAL, v, where, map); return { surface: SURFACES[surface], color }; };

// ---- what a map may hold ----
/** Paint that has been outside for years: white is 0.57 here. */
export const PAINTS = { white: 0xc9c6bc, grey: 0xa9a599, yellow: 0xc79a3a, orange: 0xb8562c, red: 0x9c3527, black: 0x1c1c1d };
const BOXES = { red: 0x9c3a2a, blue: 0x2c4f78, green: 0x3f6350, grey: 0x8d9194, sand: 0xb5813a }; // containers.js knows how each of these ages
const PLACE = { type: [(v) => v], yaw: [angle, 0], repeat: [(v) => v, null], name: [words(40), ''] }, HERE = { ...PLACE, at: [spot] }, ANYWHERE = { ...PLACE, at: [spot, [0, 0]] };
const REPEAT = { count: [int(1, 500)], step: [pair(reach(0, 3)), [0, 0]], turn: [angle, 0] }, ONCE = { count: 1, step: [0, 0], turn: 0 };
const GROUP = { ...ANYWHERE, items: [(v) => v] };
const LOOK = { deck: [find('materials'), 'concrete'], body: [one('cast', 'steel', 'timber', 'boards', 'pad'), null], boards: [pair(INK), ['#d6d2c6', '#a8402f']], number: [paintable(2), ''], wheels: [yes, false], ruler: [yes, false] };
const width = (low, high, usual) => [num(low, high), usual], depth = num(0.05, 3), low = num(0.03, 0.31); // low: less than a wheel is high up to its axle
export const OBJECTS = {
  ramp: { shape: [shape], width: width(1, 40), marks: [one('run-up', 'landing', 'scale', 'stoppie'), 'run-up'], look: [as({ table: LOOK }, (v, where, map) => fields(LOOK, v, where, map)), {}] },
  bank: { shape: [shape], width: width(2, 100, null), radius: [num(3, 60), null], angle: [num(10, 360), 180] },
  board: { shape: [shape], width: width(1, 20), color: [INK, '#d9a01f'], stripes: [yes, true] },
  wall: { width: width(4, 100, 22), upright: [num(1, 60), 5.6] },
  loop: { radius: [num(4, 8), 5], width: width(3, 8, 4), color: [INK, '#b5452a'] },
  corkscrew: { color: [INK, '#2f6292'] },
  pipe: { length: [num(6, 100), 28] },
  bowl: { radius: [num(10, 30), 14], length: [num(6, 40), 22] },
  pool: { deep: [num(1.5, 5.5), 5], shallow: [num(1.2, 5.5), 2.4] },
  pit: { size: [pair(num(3, 200))], depth: [num(10, 60), 40] },
  barrier: { paint: [inTurn(one('plain', 'red', 'white', 'orange')), 'plain'] },
  stack: {}, cone: {},
  container: { size: [one('long', 'short'), 'long'], floor: [int(0, 3), 0], color: [inTurn(color(BOXES)), 'grey'], text: [paintable(12), ''] },
  log: { height: [low, 0.2], width: width(1, 20, 4.8) },
  kerb: { height: [low, 0.12], depth: [depth, 0.3], width: width(1, 20, 4.8) },
  sleepers: { height: [low, 0.16], depth: [depth, 0.52], width: width(1, 20, 4.8) },
  tyres: { width: width(1, 20, 4.8) },
  post: { height: [num(0.5, 12), 3], color: [INK, '#b5452a'] },
  block: { size: [pair(num(0.2, 20))], height: [num(0.2, 10), 1] },
  hangar: { size: [pair(num(8, 80)), [32, 24]], height: [num(4, 20), 9], color: [INK, '#7f9099'], text: [paintable(12), ''] },
  tower: { height: [num(10, 50), 24] },
  plane: { size: [one('light', 'jet'), 'light'], color: [inTurn(INK), '#a8402f'] },
  windsock: {},
  track: { width: width(5, 16, 8), points: [list(spot, 4, 100)], dirt: [list(pair(int(0, 99)), 0, 4), []], banks: [num(0, 2.5), 0] },
  grid: { width: width(5, 16, 8) },
  strip: { length: [num(20, 300), 150], width: width(3, 16, 7), box: [num(5, 40), 14] },
  circles: { radii: [pair(num(2, 60))], cones: [int(0, 24), 0], gates: [int(0, 12), 0] },
  lane: { width: width(1, 40), text: [paintable(12), ''] },
  hill: { size: [pair(num(10, 300))], height: [num(0.2, 12)] },
  mound: { shape: [shape], width: width(2, 40) },
  area: { size: [pair(num(2, 1300))], ground: [one('asphalt', 'dirt')] },
};
const FRESH = [as({ range: num(0, 1).is }, (v, where, map) => (Array.isArray(v) ? pair(num(0, 1))(v, where, map) : num(0, 1)(v, where))), 0.7], INKS = [inTurn(color(PAINTS)), 'white'], THICK = width(0.05, 3, 0.12);
export const PAINT = {
  line: { from: [spot], to: [spot], width: THICK, color: INKS, fresh: FRESH, renewed: [num(0, 1), 0] },
  curve: { points: [list(spot, 3, 100)], width: THICK, color: INKS, fresh: FRESH },
  word: { text: [inTurn(paintable(20))], size: [num(0.3, 10), 1.5], color: INKS, fresh: FRESH },
  arrow: { color: INKS, fresh: FRESH },
  box: { size: [pair(num(0.5, 300))], width: THICK, color: INKS, fresh: FRESH },
  crosses: { count: [pair(int(1, 60))], step: [num(1, 50), 10], share: [num(0, 1), 1], fresh: FRESH },
  doughnuts: { count: [int(1, 6), 3] },
};
const START = { at: [pair(reach(4))], yaw: [angle, 0] }, FENCE = { side: [one('north', 'east', 'south', 'west')], from: [reach()], to: [reach()] }, PUDDLE = { 2: [num(2, 20)] };
const TOP = {
  format: [one('motard-map')], version: [(v, where) => ([1, 2, 3].includes(v) ? v : bad(where, Number.isInteger(v) && v > 3 ? 'this map was made for a newer version of the game' : 'must be 1, 2 or 3'))],
  name: [words(40)], author: [words(40), ''], size: [as({ names: SIZES }, (v, where) => (SIZES.includes(v) ? v : bad(where, `must be one of: ${SIZES.join(', ')}`))), SIZES[0]],
  start: [(v, where, map) => fields(START, v, where, map)],
  ground: [one('asphalt', 'grass'), 'asphalt'], materials: [named(material), {}], shapes: [named(parts), {}],
  objects: [(v) => v, []], paint: [(v) => v, []],
  fence: [list((v, where, map) => fields(FENCE, v, where, map), 0, 40), []],
  puddles: [list((v, where, map) => list((w) => w, 3, 3)(v, where).map((w, i) => (i < 2 ? reach() : PUDDLE[2][0])(w, `${where}[${i}]`, map)), 0, 60), []],
};

const tableOf = (type, what) => { const own = (what === 'paint' ? PAINT : OBJECTS)[type]; return type === 'group' ? GROUP : { ...(own.from || own.points ? ANYWHERE : HERE), ...own }; };
/** What the editor may change of a thing in a list of the file, of the start, and of what has no place on the lot: key: [check, what it is if left out]. */
export const FIELDS = { start: START, puddle: PUDDLE, fence: FENCE, material: MATERIAL, map: { author: TOP.author, ground: TOP.ground, size: TOP.size }, repeat: REPEAT }, fieldsOf = (it, what) => (Array.isArray(it) ? PUDDLE : it.type ? tableOf(it.type, what) : START);
export const materials = (raw) => [...Object.keys(OWN), ...Object.keys(raw.materials ?? {}).filter((name) => name !== 'note')];

/** Lays out a list of the file: each thing in its place on the lot, with x, z and yaw; groups are taken apart and repeats written out. */
function lay(raw, what, where, map, home = { x: 0, z: 0, yaw: 0 }, deep = 0) {
  const table = what === 'paint' ? PAINT : OBJECTS, place = frame(home);
  if (!Array.isArray(raw)) bad(where, 'must be a list');
  raw.forEach((item, i) => map.attempt(() => {
    const here = `${where}[${i}]`, type = item?.type;
    if (type !== 'group' && !(typeof type === 'string' && Object.hasOwn(table, type))) bad(`${here}.type`, `must be one of: ${Object.keys(table).join(', ')}, group`);
    const allowed = tableOf(type, what), { count, step, turn } = item.repeat === undefined ? ONCE : fields(REPEAT, item.repeat, `${here}.repeat`, map);
    for (let copy = 0; copy < count; copy++) {
      const { at, ...own } = fields(allowed, item, here, { ...map, copy });
      if ((map.left -= type === 'crosses' ? own.count[0] * own.count[1] : what === 'paint' ? (own.text ?? own.points)?.length ?? 1 : 1) < 0) bad(here, `is too much: a map may have ${MOST[what]} things in ${what}, counting each copy${what === 'paint' ? ', cross, letter and point of a curve' : ''}`);
      const [x, z] = place(at[1] + copy * step[1], at[0] + copy * step[0]), o = { ...own, x, z, yaw: home.yaw + own.yaw + copy * turn, where: here };
      if (type !== 'group') { map[what].push(o); continue; }
      if (deep === MOST.deep) bad(here, `is too deep: ${MOST.deep} groups inside each other are the most`);
      const left = map.left; lay(item.items, what, `${here}.items`, map, o, deep + 1); if (left === map.left) break; // an empty one
    }
  }));
}

// ---- does it fit? ----
/** Places all over a box round something, 1.5 m apart or less: `ahead` and `back` metres along its yaw, `half` to either side. */
function dots(o, back, ahead, half) {
  const at = frame(o), n = ceil((ahead - back) / 1.5), m = ceil(2 * half / 1.5), all = [];
  for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) all.push(at(back + (ahead - back) * i / n, half * (2 * k / m - 1)));
  return all;
}
/** What the things that are not pieces of the park cover; what one can run into comes first. */
const COVERS = {
  ramp: (o) => dots(o, 0, o.length, o.width / 2), barrier: (o) => dots(o, -1.5, 1.5, 0.3), container: (o) => (o.floor ? [] : dots(o, o.size === 'long' ? -6.1 : -3.05, o.size === 'long' ? 6.1 : 3.05, 1.22)), stack: (o) => [[o.x, o.z]],
};
/** What a jump of earth covers with its sides. */
const heap = (o) => dots(o, 0, o.prims.at(-1).u1, o.width / 2 + max(...o.prims.map((p) => p.y1)) * 1.3);
const FLAT = { // one rides over these; those before the cone are only painted, and may lead over a hole
  track: ({ line, width }) => line.flatMap((p) => [-1, 1].map((s) => [p.x - p.tz * s * (width / 2 + 1), p.z + p.tx * s * (width / 2 + 1)])), grid: (o) => dots(o, -29, 1, o.width / 2), strip: (o) => dots(o, 0, o.length + 6 + o.box, o.width / 2),
  circles: ({ x, z, radii: [, r] }) => [[x - r, z], [x + r, z], [x, z - r], [x, z + r]], lane: (o) => dots(o, 0, 0.1, o.width / 2), cone: (o) => [[o.x, o.z]],
};
Object.assign(FLAT, {
  hill: (o) => { const at = frame(o); return Array.from({ length: 24 }, (_, i) => at(o.size[1] / 2 * cos(i * PI / 12), o.size[0] / 2 * sin(i * PI / 12))); }, mound: heap, area: ({ size: [w, l], ...o }) => dots(o, -l / 2, l / 2, w / 2),
});
for (const type in AIRFIELD) COVERS[type] = (o) => AIRFIELD[type](o).flatMap(([u, v, halfU, halfV]) => { const [x, z] = frame(o)(u, v); return dots({ ...o, x, z }, -halfU, halfU, halfV); });
const ANYWHERE_ON_HILLS = ['cone', 'stack', 'track', 'grid', 'strip', 'circles', 'lane', 'hill', 'mound', 'area']; // what may lie or stand on a hill
for (const type of ['log', 'kerb', 'sleepers', 'tyres']) FLAT[type] = (o) => dots(o, -0.3, 0.3, o.width / 2);

/** A ramp as world.js takes it. */
function slope({ x, z, yaw, width, shape, name, marks, look, where }) {
  shape.forEach((p, i) => { if (p.bend && (i || p.angle < 5 || p.angle > 75)) bad(`${where}.shape`, i ? 'a ramp may bend in its first part only; a bank may bend anywhere' : 'a ramp may bend by 5 to 75 degrees'); });
  const f = ramp({ type: name, x, z, yaw, width, marks, look, shape }), { prims, length } = f;
  prims.forEach((p, i) => { // solid all the way, so that a wheel finds one height at each place
    if (p.y1 > 15 || p.y1 < (i < prims.length - 1 ? 0.03 : 0) || (prims.length === 1 && p.y1 < 0.03)) bad(`${where}.shape`, `part ${i + 1} ends ${p.y1.toFixed(2)} m high; a ramp is 0.03 to 15 m high all the way, and only its last part may come down to the ground`);
    if (!p.R && abs(p.ty) > tan(75 * DEG) * p.tu) bad(`${where}.shape`, `part ${i + 1} is too steep: 75 degrees are the most`);
    if (p.R && p.R * p.angle < 1) bad(`${where}.shape`, 'its bend is shorter than 1 m');
  });
  if (length > 200) bad(`${where}.shape`, 'is longer than 200 m');
  const last = prims.at(-1);
  if (look.number && !prims[0].R) bad(`${where}.look.number`, 'needs a ramp that begins with a bend');
  if (marks === 'stoppie' && !(last.y0 > last.y1 && last.y1 === 0)) bad(`${where}.marks`, 'a stoppie scale needs a ramp that ends with a way down to the ground');
  return f;
}
/** A jump of earth: its side view, which comes down to the ground again. */
function jump(o) {
  const { prims } = slope({ ...o, name: 'mound', look: {} }), steep = prims.find((p) => (p.R ? p.angle > 45 * DEG : abs(p.ty) > sin(45 * DEG) + 1e-9));
  if (prims.at(-1).y1 !== 0) bad(`${o.where}.shape`, 'must come down to the ground again: earth has no edge to jump from');
  if (steep) bad(`${o.where}.shape`, 'is too steep: earth holds 45 degrees at most');
  return prims;
}
/** The profile of a piece must stay above the ground; of one that is solid it must not hang over. */
function sound({ where }, { prims, thin }) {
  for (const p of prims) for (let i = 0; i <= 12; i++) {
    const { y, ny } = along(p, p.l * i / 12);
    if (y < -1e-6 || y > 15) bad(`${where}.shape`, `is ${y.toFixed(2)} m high somewhere; 0 to 15 m are possible`);
    if (!thin && ny < cos(86 * DEG)) bad(`${where}.shape`, 'is steeper than 85 degrees somewhere; only a board can hang over');
  }
}
/** Whether two closed rings of points cross, or one lies in the other. */
function meet(a, b) {
  const side = ([px, pz], [qx, qz], [rx, rz]) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  const within = ([x, z], ring) => { let odd = false; ring.forEach(([px, pz], i) => { const [qx, qz] = ring.at(i - 1); if (pz > z !== qz > z && x < (qx - px) * (z - pz) / (qz - pz) + px) odd = !odd; }); return odd; };
  return within(a[0], b) || within(b[0], a) || a.some((p, i) => b.some((r, j) => { const q = a.at(i - 1), s = b.at(j - 1); return side(p, q, r) !== side(p, q, s) && side(r, s, p) !== side(r, s, q); }));
}

/** The middle of a closed lap through points [x, z], a place every 2 m or so, with the way it goes and how it bends (1/m, > 0 to the left): a Catmull-Rom curve. */
function lap(points) {
  const at = (i) => points[(i + points.length) % points.length], line = [];
  points.forEach((_, i) => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = max(2, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / 2));
    for (let k = 0; k < n; k++) {
      const t = k / n, [x, z] = [0, 1].map((j) => ((-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t ** 3 + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (c[j] - a[j]) * t) / 2 + b[j]);
      line.push({ x, z, point: i });
    }
  });
  const from = (i, k) => line[(i + k + line.length) % line.length];
  line.forEach((p, i) => { const a = from(i, -1), b = from(i, 1), l = hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
  line.forEach((p, i) => { const a = from(i, -2), b = from(i, 2); p.bend = (a.tz * b.tx - a.tx * b.tz) / hypot(b.x - a.x, b.z - a.z); }); // yaw grows to the left
  let long = 0;
  line.forEach((p, i) => { const q = from(i, 1); p.s = long; long += hypot(q.x - p.x, q.z - p.z); });
  return { line, long };
}

/**
 * Text or data in, a map out: { name, start: { x, z, yaw }, ramps, pieces, holes, posts, feet, cones, objects, paint, fence, puddles }, all of it in metres and radians on the lot. Throws an Error that says where the file is wrong.
 * ramps and pieces, holes, posts and feet are as pieces.js makes them; the other objects are as in the file, each at its x, z and yaw.
 * faults: a list for the editor. What is wrong with one thing then goes in there, and all the rest is laid out nevertheless.
 */
export function readMap(file, faults) {
  let raw = file;
  if (typeof file === 'string') {
    if (file.length > MOST.bytes) bad('the map', 'is larger than 1 MB');
    try { raw = JSON.parse(file); } catch (e) { throw new Error(`This is no map file: ${e.message}`); }
  }
  const attempt = (work) => { if (!faults) return work(); try { work(); } catch (e) { faults.push(e.message); } };
  const map = { lot: lotOf(raw), materials: { ...OWN }, shapes: {}, copy: 0, attempt }, { lot } = map, top = fields(TOP, raw, '', map);
  for (const name of Object.keys(OWN)) if (Object.hasOwn(top.materials, name)) bad(`materials.${name}`, 'every map has this one already: choose another name');
  Object.assign(map, { materials: { ...OWN, ...top.materials }, shapes: top.shapes, objects: [], paint: [], left: 0 });
  for (const what of ['objects', 'paint']) { map.left = MOST[what]; lay(top[what], what, what, map); }

  const newer = map.objects.find((o) => ['hill', 'mound', 'area'].includes(o.type) || o.dirt?.length || o.banks);
  if (top.version === 1 && (newer || top.ground !== 'asphalt')) bad(newer ? newer.where : 'ground', 'needs "version": 2 at the start of the file');
  const latest = map.objects.find((o) => Object.hasOwn(AIRFIELD, o.type));
  if (top.version < 3 && (latest || top.size !== SIZES[0])) bad(latest ? latest.where : 'size', 'needs "version": 3 at the start of the file');

  const { at: [sx, sz], yaw } = top.start, out = { lot, name: top.name, author: top.author, start: { x: sx, z: sz, yaw }, ramps: [], pieces: [], holes: [], posts: [], feet: [], cones: [], objects: map.objects, paint: map.paint, fence: top.fence, puddles: top.puddles }, rings = [], covers = [], needs = [];
  for (const o of map.objects) attempt(() => {
    const { type, x, z, where } = o;
    let cover = [], solid = true;
    if (type === 'ramp') { const f = slope(o); out.ramps.push(f); cover = COVERS.ramp(f); }
    else if (Object.hasOwn(BUILD, type)) {
      if (type === 'bank' && !o.radius === !o.width) bad(where, 'a bank has either a width, or a radius and an angle');
      if (type === 'pool' && o.shallow > o.deep) bad(`${where}.shallow`, 'must not be more than deep');
      if (type === 'bowl' && !(waist(o) > 1)) bad(where, 'is too long for its radius: its sides would meet in the middle');
      const { pieces = [], hole, posts = [], feet = [] } = BUILD[type](o);
      if (type === 'bank' || type === 'board') pieces.forEach((p) => sound(o, p));
      out.pieces.push(...pieces); out.posts.push(...posts); out.feet.push(...feet);
      for (const p of pieces) spread(p, (px, pz) => cover.push([px, pz]));
      for (const p of [...posts, ...feet]) cover.push([p[0], p[1]]);
      if (hole) {
        const ring = outline(hole, DECK[hole.name] + 0.1); cover.push(...ring); out.holes.push(hole); rings.push([where, ring]);
        if (inside(hole, sx, sz).d > 0) bad('start.at', `lies in ${where}`);
      }
    } else {
      if (type === 'track') { const at = frame(o); o.points = o.points.map(([px, pz]) => at(pz, px)); o.points.forEach((p, i, all) => { const q = all.at(i - 1); if (hypot(p[0] - q[0], p[1] - q[1]) < 4) bad(`${where}.points[${i}]`, 'lies less than 4 m from the one before it'); }); Object.assign(o, lap(o.points));
        o.dirt.forEach((pair, i) => pair.forEach((k, j) => { if (k >= o.points.length) bad(`${where}.dirt[${i}][${j}]`, `there is no point ${k}: the last one is ${o.points.length - 1}`); }));
        for (const p of o.line) p.dirt = o.dirt.some(([a, b]) => (a < b ? p.point >= a && p.point < b : p.point >= a || p.point < b));
      }
      if (type === 'mound') o.prims = jump(o);
      if (type === 'hill' && 1.54 * o.height / (min(...o.size) / 2) > tan(30 * DEG)) bad(`${where}.height`, 'makes it steeper than 30 degrees: it has to be lower, or larger');
      if (type === 'circles') {
        const { radii: [a, b], cones, gates } = o, on = (r, i, n) => out.cones.push([x + r * sin(o.yaw + i * PI / (n / 2)), z + r * cos(o.yaw + i * PI / (n / 2))]);
        if (b - a < (gates ? 7 : 3)) bad(`${where}.radii`, `the second must be ${gates ? 7 : 3} m more than the first`);
        const before = out.cones.length;
        for (let i = 0; i < cones; i++) on((a + b) / 2, i, cones);
        for (let i = 0; i < gates; i++) { on(a + 2.5, i, gates); on(b - 2.5, i, gates); }
        covers.push([where, out.cones.slice(before)]);
      }
      if (type === 'cone') out.cones.push([x, z]);
      solid = Object.hasOwn(COVERS, type); cover = (solid ? COVERS : FLAT)[type](o);
    }
    if (type !== 'board' && !['track', 'grid', 'strip', 'circles', 'lane', 'hill', 'area'].includes(type)) covers.push([where, cover]);
    if (!ANYWHERE_ON_HILLS.includes(type)) needs.push([where, cover]);
    for (const [px, pz] of cover) {
      if (max(abs(px), abs(pz)) > lot - FREE) bad(where, `reaches out to ${px.toFixed(1)}, ${pz.toFixed(1)}; everything has to stay within ${lot - FREE} m of the middle`);
      if (solid && hypot(px - sx, pz - sz) < 2) bad('start.at', `${where} is in the way`);
    }
  });
  if (out.cones.length > MOST.cones) attempt(() => bad('objects', `has ${out.cones.length} cones with those of the circles; ${MOST.cones} are the most`));
  const of = (...types) => map.objects.filter((o) => types.includes(o.type));
  for (const [kind, all] of [['tracks', of('track')], ['marked places', of('grid', 'strip', 'circles', 'lane')], ['hills, mounds and areas', of('hill', 'mound', 'area')], ['low things', of('log', 'kerb', 'sleepers', 'tyres')], ['containers', of('container')], ['hangars, towers and planes', of(...Object.keys(AIRFIELD))], ['holes', out.holes], ['pieces', [...out.ramps, ...out.pieces]]]) if (all.length > MOST[kind]) attempt(() => bad('objects', `has ${all.length} ${kind}; ${MOST[kind]} are the most`));
  rings.forEach(([a, ring], i) => rings.slice(0, i).forEach(([b, other]) => { if (meet(ring, other)) attempt(() => bad(a, `runs into ${b}`)); }));
  for (const [where, cover] of covers) out.holes.forEach((h, i) => { if (rings[i][0] !== where && cover.some(([px, pz]) => inside(h, px, pz).d > 0.05)) attempt(() => bad(where, `stands over the hole of ${rings[i][0]}`)); });

  out.relief = relief({ objects: faults ? map.objects.filter((o) => (o.type !== 'track' || o.line) && (o.type !== 'mound' || o.prims)) : map.objects, ground: top.ground }, lot);
  if (out.relief?.height) {
    const { height, n, cell } = out.relief, high = ([px, pz]) => height[round((pz + lot) / cell) * n + round((px + lot) / cell)];
    for (const [where, cover] of needs) if (cover.some(high)) attempt(() => bad(where, 'stands on a hill or a jump of earth; it needs level ground'));
    top.puddles.forEach((p, i) => { if (dots({ x: p[0], z: p[1], yaw: 0 }, -p[2], p[2], p[2]).some(high)) attempt(() => bad(`puddles[${i}]`, 'lies on a hill or a jump of earth; it needs level ground')); });
    const wild = height.findIndex((h, k) => h > 30 || abs(height[k + 1] - h) > 0.85 || abs(height[k + n] - h) > 0.85); // 60 degrees
    if (wild >= 0) attempt(() => bad('objects', `hills, mounds and banks together are too ${height[wild] > 30 ? 'high' : 'steep'} at ${(wild % n) * cell - lot}, ${floor(wild / n) * cell - lot}`));
  }

  for (const o of map.paint) attempt(() => { // lines and curves onto the lot, too
    const at = frame(o), onto = ([x, z]) => at(z, x);
    if (o.type === 'line') { o.from = onto(o.from); o.to = onto(o.to); if (hypot(o.to[0] - o.from[0], o.to[1] - o.from[1]) < 0.1) bad(o.where, 'is shorter than 10 cm'); }
    if (o.type === 'curve') { o.points = o.points.map(onto); o.points.forEach((p, i) => { if (i && hypot(p[0] - o.points[i - 1][0], p[1] - o.points[i - 1][1]) < 0.1) bad(`${o.where}.points[${i}]`, 'lies on the one before it'); }); }
    for (const [px, pz] of o.from ? [o.from, o.to] : o.points ?? [[o.x, o.z]]) if (max(abs(px), abs(pz)) > lot) bad(o.where, 'lies outside the fence');
  });
  return out;
}

// ---- and back into a file ----
const tight = (v) => (Array.isArray(v) ? `[${v.map(tight).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${tight(w)}`).join(', ')} }` : JSON.stringify(v));
const ROWS = ['materials', 'shapes', 'objects', 'paint']; // these get a line for each thing in them
/** The data of a map file as text. */
export const writeMap = (map) => {
  const line = (n) => '\n'.padEnd(n + 1), list = (open, rows, close, n) => open + rows.map((row) => line(n + 2) + row).join() + line(n) + close; // padEnd: build.mjs takes the blanks at the start of every line written out in the code
  return `${list('{', Object.entries(map).map(([key, v]) => {
    const many = Array.isArray(v), rows = many ? v.map(tight) : Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${tight(w)}`);
    return `${JSON.stringify(key)}: ${ROWS.includes(key) ? list(many ? '[' : '{', rows, many ? ']' : '}', 2) : tight(v)}`;
  }), '}', 0)}\n`;
};

/** The game's own maps. The browser keeps only the name of the one that was chosen, so that a better one of a later version reaches the player. */
export const HOUSE = { playground: lot, circuit, airport };
const house = Object.hasOwn(HOUSE, own ?? '') ? own : 'playground';
let mine = null, trouble = refused;
try { if (own !== null && own !== house) mine = readMap(own); } catch (error) { trouble = error.message; } // kept by an older or a newer game
/** The map this page plays; its name in HOUSE, or null for the player's own; and why theirs is not played, or null. */
export const MAP = mine ?? readMap(HOUSE[house]), CHOSEN = mine ? null : house, TROUBLE = trouble;
/** Half the size of its square lot, m; and how many times as wide that is as the lot most things are measured for. */
export const LOT = MAP.lot, WIDER = LOT / (SIZES[0] / 2);
/** The text of the map in play, as a file holds it. */
export const source = () => (mine ? own : writeMap(HOUSE[house]));
