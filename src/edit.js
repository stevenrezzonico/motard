// Changes a map the way its file has it: what there is to add, and moving, turning, copying and taking away. Works on the data of the file alone, so that notes, names, groups and rows stay what they are. The page to it is editor.js.
import { PAINT, lotOf, materials, readMap } from './map.js';
import { along, frame, profile } from './pieces.js';

const { PI, abs, atan2, cos, hypot, max, min, round, sin } = Math, STEPS = 200; // that one can go back
const LEAST = 2, START = 4; // metres from the fence, the nearest the place of a thing and the start may be; map.js says so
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
  Airport: [['Jet', { type: 'plane', size: 'jet' }], ['Light plane', { type: 'plane' }], ['Hangar', { type: 'hangar' }], ['Control tower', { type: 'tower' }], ['Windsock', { type: 'windsock' }]],
  Paint: [
    ['Line', { type: 'line', from: [0, -5], to: [0, 5] }], ['Curve', { type: 'curve', points: [[0, -10], [4, 0], [0, 10]] }], ['Words', { type: 'word', text: 'MOTARD' }], ['Arrow', { type: 'arrow' }], ['Painted box', { type: 'box', size: [4, 8] }],
    ['Crosses', { type: 'crosses', count: [3, 3] }], ['Rings of rubber', { type: 'doughnuts' }],
  ],
  'Marked places': [['Start of a race', { type: 'grid' }], ['Wheelie strip', { type: 'strip', length: 80 }], ['Drift circles', { type: 'circles', radii: [8, 16], cones: 8 }], ['Way in', { type: 'lane', width: 4 }]],
};
export const listOf = (it) => (Array.isArray(it) ? 'puddles' : Object.hasOwn(PAINT, it.type) ? 'paint' : 'objects');
const NAMES = { ramp: 'Ramp', group: 'Group', ...Object.fromEntries(Object.values(THINGS).flat().filter(([, { name }]) => !name).map(([name, { type }]) => [type, name])), plane: 'Plane' };
/** What to call a thing of the file: its own name, or that of its type. */
export const title = (it) => (!it ? '' : Array.isArray(it) ? 'Puddle' : it.type ? (it.name ? it.name[0].toUpperCase() + it.name.slice(1) : NAMES[it.type] ?? it.type) : 'Start');

// ---- where a thing stands in the file: 'start', 'objects[3]' or 'objects[3].items[1]', as map.js names it ----
const path = (where) => [...where.matchAll(/(\w+)\[(\d+)\]/g)].flatMap(([, list, i]) => [list, +i]);
export const find = (raw, where) => (where === 'start' ? raw.start : path(where).reduce((o, key) => o?.[key], raw));
/** The same for what moves as one: the group or the row it belongs to. inside: a group that is open; what is in there moves on its own. */
export const whole = (where, inside) => (inside && where.startsWith(`${inside}.items[`) ? where.slice(0, where.indexOf(']', inside.length) + 1) : where.match(/^\w+(\[\d+\])?/)[0]);
/** What is wrong, in words: with names in place of places in the file. */
export const inWords = (raw, fault) => fault.replace(/(objects|paint|puddles)\[\d+\](\.items\[\d+\])*/g, (where) => title(find(raw, where)) || where).replace(/^start(\.at)?/, 'Start').replace(/^[^:]+/, (where) => where.replace(/\.(?=[a-z])/g, ', '));
/** Where the thing stands that a fault is about, or ''. */
export const culprit = (fault, inside) => { const [where] = fault.match(/^(start|(objects|paint|puddles)\[\d+\](\.items\[\d+\])*)/) ?? ['']; return where && whole(where, inside); };

// ---- changes ----
const tidy = (v) => round(v * 1000) / 1000 || 0, within = (v, far) => max(-far, min(far, v));
const turned = ([x, z], degrees) => { const s = sin(degrees * PI / 180), c = cos(degrees * PI / 180); return [tidy(x * c + z * s), tidy(z * c - x * s)]; };
const spotOf = (it) => (Array.isArray(it) ? it : it.at ?? [0, 0]);
/** How far a thing goes when it is pulled by (dx, dz) metres: to the next place on a grid. lot: half the size of the lot. */
export const snap = (it, dx, dz, grid, lot = lotOf()) => { const far = lot - (it.type || Array.isArray(it) ? LEAST : START); return [dx, dz].map((d, i) => { const v = spotOf(it)[i]; return d ? tidy(within(round((v + d) / grid) * grid, max(far, abs(v))) - v) : 0; }); };
/** Where a thing stands on the lot, and the way it looks: { x, z, yaw }; '': the lot itself. In a row the first one counts. */
export const stand = (raw, where) => {
  let o = raw, home = { x: 0, z: 0, yaw: 0 };
  for (const key of path(where)) { o = o[key]; if (typeof key === 'string') continue; const [left, ahead] = spotOf(o), [x, z] = frame(home)(ahead, left); home = { x, z, yaw: home.yaw + (o.yaw ?? 0) * PI / 180 }; }
  return home;
};
/** The group a thing is in, or ''. */
export const home = (where) => where.slice(0, max(0, where.lastIndexOf('.items[')));
/** A place of the lot as something that stands there sees it: [to the left, ahead]. */
export const into = ({ x, z, yaw }, px, pz) => turned([px - x, pz - z], -yaw * 180 / PI);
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
/** Each returns where the new one is. group: where to put it, if not on the lot. */
export function add(raw, it, [x, z] = [0, 0], group = '') { const list = group ? `${group}.items` : listOf(it), all = group ? find(raw, group).items : raw[list] ??= [], own = structuredClone(it); if (own.points) anchor(own); if (!Array.isArray(own)) own.at = [0, 0]; move(own, x, z); all.push(own); return `${list}[${all.length - 1}]`; }
const among = (raw, where) => { const keys = path(where), i = keys.pop(); return [keys.reduce((o, key) => o[key], raw), i]; };
export function copy(raw, where) { const [all, i] = among(raw, where), own = structuredClone(all[i]); move(own, ...snap(own, -3, 0, 0.5, lotOf(raw))); all.splice(i + 1, 0, own); return where.replace(/\d+\]$/, `${i + 1}]`); }
export function remove(raw, where) { const [all, i] = among(raw, where); all.splice(i, 1); }
/** Puts a thing into a new group of its own, which more can be added to. */
export function group(raw, where) { const [all, i] = among(raw, where), it = all[i]; if (!it.at) anchor(it); all[i] = { type: 'group', at: it.at, items: [{ ...it, at: [0, 0] }] }; }

// ---- the places that a track, a curve or a line goes through ----
export const spots = (it) => it?.points ?? (it?.from ? [it.from, it.to] : []);
/** Which of the parts of a track, each from one place to the next, are dirt. */
export const dirt = ({ points, dirt: parts = [] }) => points.map((_, i) => parts.some(([a, b]) => (a < b ? i >= a && i < b : i >= a || i < b)));
export function setDirt(it, parts) {
  const n = parts.length, all = parts.every(Boolean) ? [[0, 0]] : parts.flatMap((on, i) => { if (!on || parts.at(i - 1)) return []; let end = i; while (parts[end % n]) end++; return [[i, end % n]]; });
  if (all.length) it.dirt = all; else delete it.dirt;
}
export function moveSpot(it, k, spot) { if (it.points) it.points[k] = spot; else it[k ? 'to' : 'from'] = spot; }
/** A new one after the one numbered k; its part of a track is what the part it lies in was. */
export function addSpot(it, k, spot) { const parts = it.type === 'track' && dirt(it); it.points.splice(k + 1, 0, spot); if (parts) { parts.splice(k + 1, 0, parts[k]); setDirt(it, parts); } }
export function dropSpot(it, k) { const parts = it.type === 'track' && dirt(it); it.points.splice(k, 1); if (parts) { parts.splice(k, 1); setDirt(it, parts); } }

// ---- the side view of what one rides on ----
export const shapeOf = (raw, it) => (typeof it.shape === 'string' ? raw.shapes[it.shape] : it.shape);
/** Changes the shape of a thing; a shape with a name, for all that have it. */
export function setShape(raw, it, shape) { if (typeof it.shape === 'string') raw.shapes[it.shape] = shape; else it.shape = shape; }
/** Where each part of a shape starts, and where the last one ends: { u: metres forward, y: metres up, a: its slope, radians }. */
export const joints = (shape) => [{ u: 0, y: 0, a: 0 }, ...profile(shape).map((p) => { const { u, y } = along(p, p.l); return { u, y, a: p.a1 ?? atan2(p.ty, p.tu) }; })];
/** The part of this kind that starts at a joint and ends as near to (u, y) as such a one can. */
export function fit(kind, from, u, y) {
  const tenth = (v) => round(v * 10) / 10, far = (v) => max(0.5, min(100, tenth(v))), du = u - from.u, dy = y - from.y, on = du * cos(from.a) + dy * sin(from.a), off = dy * cos(from.a) - du * sin(from.a);
  if (kind === 'to') return { to: [far(du), max(0, min(15, tenth(y)))] };
  if (kind !== 'bend') return { [kind]: far(kind === 'straight' ? on : du) };
  const turn = 2 * atan2(off, on), angle = round(turn * 180 / PI) || 1;
  return { bend: max(1, min(100, tenth(hypot(on, off) / 2 / max(sin(abs(turn) / 2), 0.01)))), angle };
}

/** Gives a material another name, or takes it away, and with it from all that is made of it. */
export function rename(raw, from, to) {
  if (to !== undefined && (!to || materials(raw).includes(to))) throw new Error(to ? `There is ${to} already.` : 'A material needs a name.');
  const all = (items) => { for (const it of items) { if (it.items) all(it.items); if (it.look?.deck === from) { if (to) it.look.deck = to; else delete it.look.deck; } } };
  raw.materials = Object.fromEntries(Object.entries(raw.materials).flatMap(([name, m]) => (name !== from ? [[name, m]] : to ? [[to, m]] : [])));
  all(raw.objects ?? []);
}

export const EMPTY = { format: 'motard-map', version: 3, name: 'My map', start: { at: [0, -60], yaw: 0 }, objects: [], paint: [] };
/** Holds the map that is being made: raw, as the file has it; map, as readMap() lays it out; faults, all that is wrong with it. None of them is ever changed in place. */
export function createEdit(changed) {
  let now = { raw: EMPTY, map: readMap(EMPTY), faults: [] }, past = [], future = [];
  const lay = (raw) => { const faults = []; return { raw, map: readMap(raw, faults), faults: [...new Set(faults)] }; };
  const go = (next) => { now = next; changed(); };
  return {
    get raw() { return now.raw; }, get map() { return now.map; }, get faults() { return now.faults; },
    get back() { return past.length > 0; }, get forth() { return future.length > 0; },
    /** Another map in place of this one; first: there is no way back from it. Throws if nothing can be made of it. */
    open(raw, first) { const next = lay({ ...structuredClone(raw), version: 3 }); if (first) past = []; else past.push(now); future = []; go(next); },
    /** work(raw) changes the map and may return where to look. The change is refused, and why is returned as { refused }, if the thing at `keeps` could then not be laid out at all; what merely stands wrong is among the faults. */
    change(work, keeps) {
      const raw = structuredClone(now.raw);
      try {
        const made = work(raw);
        const next = lay(raw), lost = keeps && find(raw, keeps)?.type !== 'group' && /^(objects|paint)/.test(keeps) && ![...next.map.objects, ...next.map.paint].some((o) => o.where.startsWith(keeps));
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
