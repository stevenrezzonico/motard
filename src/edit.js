// Changes a map the way its file has it: what there is to add, and moving, turning, copying and taking away. Works on the data of the file alone, so that notes, names, groups and rows stay what they are. The page to it is editor.js.
import { PAINT, materials, readMap } from './map.js';

const { PI, cos, hypot, max, min, round, sin } = Math, STEPS = 200; // that one can go back
const BIG = 158, START = 156; // metres from the middle, the furthest the place of a thing and the start may be; map.js says so
export const WIDE = ['hill', 'area', 'track']; // these cover much of the lot, and the plan moves them only once they are chosen

/** What one can put on a map, by kind: [what it is called, the thing as the file has it]. listOf: the list of the file it belongs to. */
export const THINGS = {
  Jumps: [
    ['Kicker', { type: 'ramp', name: 'kicker', shape: [{ bend: 6.5, angle: 36 }], width: 4 }],
    ['Tabletop', { type: 'ramp', name: 'tabletop', shape: [{ bend: 12, angle: 30 }, { flat: 9 }, { down: 6 }], width: 6 }],
    ['Landing', { type: 'ramp', name: 'landing', shape: [{ to: [9, 1.6] }, { flat: 2 }], width: 7, marks: 'landing' }],
    ['Dirt jump', { type: 'mound', shape: [{ bend: 10, angle: 32 }, { flat: 3 }, { down: 6 }], width: 5 }],
    ['Overhanging board', { type: 'board', shape: [{ bend: 8, angle: 40 }], width: 4 }],
    ['Pit', { type: 'pit', size: [20, 12] }],
  ],
  'Walls and bowls': [
    ['Quarter pipe', { type: 'ramp', name: 'quarter pipe', shape: [{ bend: 4.2, angle: 70 }, { flat: 6 }, { down: 7 }], width: 14 }],
    ['Banked wall', { type: 'bank', shape: [{ bend: 5.5, angle: 75 }], width: 20 }],
    ['Banked curve', { type: 'bank', name: 'banked curve', shape: [{ bend: 5.5, angle: 75 }], radius: 20, angle: 180 }],
    ['High wall', { type: 'wall' }], ['Bowl', { type: 'bowl' }], ['Pool', { type: 'pool' }],
  ],
  'Upside down': [['Loop', { type: 'loop' }], ['Corkscrew', { type: 'corkscrew' }], ['Full pipe', { type: 'pipe' }]],
  Ground: [
    ['Hill', { type: 'hill', size: [50, 50], height: 3 }], ['Patch of ground', { type: 'area', size: [30, 30], ground: 'dirt' }],
    ['Track', { type: 'track', points: [[-20, -30], [-20, 30], [0, 42], [20, 30], [20, -30], [0, -42]] }], ['Puddle', [0, 0, 5]],
  ],
  'To ride over': [['Log', { type: 'log' }], ['Kerb', { type: 'kerb' }], ['Sleepers', { type: 'sleepers' }], ['Row of tyres', { type: 'tyres' }]],
  'In the way': [['Barrier', { type: 'barrier' }], ['Cone', { type: 'cone' }], ['Stack of tyres', { type: 'stack' }], ['Container', { type: 'container' }], ['Post', { type: 'post' }], ['Concrete block', { type: 'block', size: [2, 2] }]],
  Paint: [
    ['Line', { type: 'line', from: [0, -5], to: [0, 5] }], ['Curve', { type: 'curve', points: [[0, -10], [4, 0], [0, 10]] }], ['Words', { type: 'word', text: 'MOTARD' }], ['Arrow', { type: 'arrow' }], ['Painted box', { type: 'box', size: [4, 8] }],
    ['Crosses', { type: 'crosses', count: [3, 3] }], ['Rings of rubber', { type: 'doughnuts' }],
  ],
  'Marked places': [['Start of a race', { type: 'grid' }], ['Wheelie strip', { type: 'strip', length: 80 }], ['Drift circles', { type: 'circles', radii: [8, 16], cones: 8 }], ['Way in', { type: 'lane', width: 4 }]],
};
export const listOf = (it) => (Array.isArray(it) ? 'puddles' : Object.hasOwn(PAINT, it.type) ? 'paint' : 'objects');
const NAMES = { ramp: 'Ramp', group: 'Group', ...Object.fromEntries(Object.values(THINGS).flat().filter(([, { name }]) => !name).map(([name, { type }]) => [type, name])) };
/** What to call a thing of the file: its own name, or that of its type. */
export const title = (it) => (!it ? '' : Array.isArray(it) ? 'Puddle' : it.type ? (it.name ? it.name[0].toUpperCase() + it.name.slice(1) : NAMES[it.type] ?? it.type) : 'Start');

// ---- where a thing stands in the file: 'start', 'objects[3]' or 'objects[3].items[1]', as map.js names it ----
const path = (where) => [...where.matchAll(/(\w+)\[(\d+)\]/g)].flatMap(([, list, i]) => [list, +i]);
export const find = (raw, where) => (where === 'start' ? raw.start : path(where).reduce((o, key) => o?.[key], raw));
/** The same for what moves as one: the group or the row it belongs to. */
export const whole = (where) => where.match(/^\w+(\[\d+\])?/)[0];
/** What is wrong, in words: with names in place of places in the file. */
export const inWords = (raw, fault) => fault.replace(/(objects|paint|puddles)\[\d+\](\.items\[\d+\])*/g, (where) => title(find(raw, where)) || where).replace(/^start(\.at)?/, 'Start').replace(/^[^:]+/, (where) => where.replace(/\.(?=[a-z])/g, ', '));
/** Where the thing stands that a fault is about, or ''. */
export const culprit = (fault) => fault.match(/^(start|(objects|paint|puddles)\[\d+\])/)?.[0] ?? '';

// ---- changes ----
const tidy = (v) => round(v * 1000) / 1000 || 0, within = (v, far) => max(-far, min(far, v));
const turned = ([x, z], degrees) => { const s = sin(degrees * PI / 180), c = cos(degrees * PI / 180); return [tidy(x * c + z * s), tidy(z * c - x * s)]; };
const spotOf = (it) => (Array.isArray(it) ? it : it.at ?? [0, 0]);
/** How far a thing goes when it is pulled by (dx, dz) metres: to the next place on a grid. */
export const snap = (it, dx, dz, grid) => { const far = it.type || Array.isArray(it) ? BIG : START; return [dx, dz].map((d, i) => { const v = spotOf(it)[i]; return d ? tidy(within(round((v + d) / grid) * grid, far) - v) : 0; }); };
export function move(it, dx, dz) { const [x, z] = spotOf(it); if (!Array.isArray(it)) it.at = [x, z]; Object.assign(spotOf(it), [tidy(x + dx), tidy(z + dz)]); }
/** Gives a thing that is made of places a place of its own, in the middle of them, so that it turns about that. */
function anchor(it) {
  const spots = (o) => o.points ?? (o.from ? [o.from, o.to] : (o.items ?? []).flatMap((p) => (p.at ? [p.at] : spots(p)))), all = spots(it);
  if (!all.length) return;
  const [x, z] = [0, 1].map((k) => { const v = all.map((p) => p[k]); return round(min(...v) + max(...v)) / 2; }), less = (p) => [tidy(p[0] - x), tidy(p[1] - z)];
  if (it.points) it.points = it.points.map(less); else if (it.from) { it.from = less(it.from); it.to = less(it.to); } else for (const o of it.items) move(o, -x, -z);
  it.at = turned([x, z], it.yaw ?? 0);
}
/** To the left if by > 0, in degrees: a row as a whole, about its first one. */
export function turn(it, by) {
  if (Array.isArray(it)) return;
  if (!it.at) anchor(it);
  it.yaw = ((it.yaw ?? 0) + by + 540) % 360 - 180;
  if (it.repeat?.step) it.repeat.step = turned(it.repeat.step, by);
}
/** Each returns where the new one is. */
export function add(raw, it, [x, z] = [0, 0]) { const list = listOf(it), all = raw[list] ??= [], own = structuredClone(it); if (own.points) anchor(own); if (!Array.isArray(own)) own.at = [0, 0]; move(own, x, z); all.push(own); return `${list}[${all.length - 1}]`; }
export function copy(raw, where) { const [list, i] = path(where), own = structuredClone(raw[list][i]); move(own, ...snap(own, -3, 0, 0.5)); raw[list].splice(i + 1, 0, own); return `${list}[${i + 1}]`; }
export function remove(raw, where) { const [list, i] = path(where); raw[list].splice(i, 1); }

/** Gives a material another name, or takes it away, and with it from all that is made of it. */
export function rename(raw, from, to) {
  if (to !== undefined && (!to || materials(raw).includes(to))) throw new Error(to ? `There is ${to} already.` : 'A material needs a name.');
  const all = (items) => { for (const it of items) { if (it.items) all(it.items); if (it.look?.deck === from) { if (to) it.look.deck = to; else delete it.look.deck; } } };
  raw.materials = Object.fromEntries(Object.entries(raw.materials).flatMap(([name, m]) => (name !== from ? [[name, m]] : to ? [[to, m]] : [])));
  all(raw.objects ?? []);
}

export const EMPTY = { format: 'motard-map', version: 2, name: 'My map', start: { at: [0, -60], yaw: 0 }, objects: [], paint: [] };
/** Holds the map that is being made: raw, as the file has it; map, as readMap() lays it out; faults, all that is wrong with it. None of them is ever changed in place. */
export function createEdit(changed) {
  let now = { raw: EMPTY, map: readMap(EMPTY), faults: [] }, past = [], future = [];
  const lay = (raw) => { const faults = []; return { raw, map: readMap(raw, faults), faults: [...new Set(faults)] }; };
  const go = (next) => { now = next; changed(); };
  return {
    get raw() { return now.raw; }, get map() { return now.map; }, get faults() { return now.faults; },
    get back() { return past.length > 0; }, get forth() { return future.length > 0; },
    /** Another map in place of this one; first: there is no way back from it. Throws if nothing can be made of it. */
    open(raw, first) { const next = lay({ ...structuredClone(raw), version: 2 }); if (first) past = []; else past.push(now); future = []; go(next); },
    /** work(raw) changes the map and may return where to look. The change is refused, and why is returned as { refused }, if the thing at `keeps` could then not be laid out at all; what merely stands wrong is among the faults. */
    change(work, keeps) {
      const raw = structuredClone(now.raw);
      try {
        const made = work(raw);
        const next = lay(raw), lost = keeps && /^(objects|paint)/.test(keeps) && ![...next.map.objects, ...next.map.paint].some((o) => o.where.startsWith(keeps));
        if (lost) return { refused: next.faults.find((fault) => fault.startsWith(keeps)) ?? 'This cannot be built.' };
        past.push(now); if (past.length > STEPS) past.shift();
        future = []; go(next);
        return { made };
      } catch (error) { return { refused: error.message }; }
    },
    undo() { if (past.length) { future.push(now); go(past.pop()); } },
    redo() { if (future.length) { past.push(now); go(future.pop()); } },
  };
}
