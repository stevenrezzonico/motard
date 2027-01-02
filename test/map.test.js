import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { OBJECTS, PAINT, readMap, writeMap } from '../src/map.js';

const text = readFileSync(new URL('../maps/lot.json', import.meta.url), 'utf8').replace(/\r/g, ''), page = readFileSync(new URL('../docs/MAP.md', import.meta.url), 'utf8').replace(/\r/g, '');
const map = (more = {}) => ({ format: 'motard-map', version: 1, name: 'Test', start: { at: [0, -66] }, ...more }), read = (...objects) => readMap(map({ objects })), near = (a, b) => Math.abs(a - b) < 1e-9;

test('the map of the game is a file like any other, written the way the game writes them', () => {
  for (const name of readdirSync(new URL('../maps/', import.meta.url))) { const file = readFileSync(new URL(`../maps/${name}`, import.meta.url), 'utf8').replace(/\r/g, ''); readMap(file); assert.equal(writeMap(JSON.parse(file)), file, name); }
  const { ramps, holes, objects } = readMap(text);
  assert.deepEqual([ramps.length, holes.length, objects.filter((o) => o.type === 'container').length], [33, 4, 24]);
});

test('a map with nothing on it is one', () => {
  assert.deepEqual(Object.values(readMap(map())).filter(Array.isArray).flat(), []);
});

test('what is wrong is refused, and the message says where', () => {
  const ramp = { type: 'ramp', shape: [{ bend: 6, angle: 30 }], at: [0, 0], width: 4 }, wrong = [
    ['not json', /^This is no map file/], ['x'.repeat(1e6 + 1), /larger than 1 MB/], ['null', /the map: must be/], [map({ format: 'other' }), /^format: must be/], [map({ version: 4 }), /newer version/], [map({ size: 640 }), /^size: needs "version": 3/], [map({ version: 2, objects: [{ type: 'plane', at: [0, 0] }] }), /^objects\[0\]: needs "version": 3/], [map({ version: 3, size: 640, objects: [{ type: 'hangar', at: [300, 310] }] }), /within 318 m/], [map({ version: 3, objects: [{ type: 'cone', at: [200, 0] }] }), /within 158 m/], [map({ ground: 'grass' }), /^ground: needs "version": 2/], [map({ objects: [{ type: 'area', at: [0, 0], size: [9, 9], ground: 'dirt' }] }), /^objects\[0\]: needs "version": 2/], [map({ size: 400 }), /^size: must be one of: 320, 640, 960/], [map({ name: undefined }), /^name: is missing/], [map({ name: 7 }), /^name: must be a text/],
    [map({ sice: 320 }), /^sice: is not known/], [JSON.stringify(map()).replace('{', '{"__proto__":{},'), /^__proto__: is not known/], [map({ start: { at: [0, 158] } }), /^start\.at\[1\]: must be a number from -156 to 156/],
    [map({ materials: { concrete: { surface: 'film' } } }), /^materials\.concrete: every map/], [map({ materials: { a: { surface: 'grip' } } }), /^materials\.a\.surface: must be one of/], [map({ shapes: { a: [] } }), /^shapes\.a: must be a list of 1 to 12/], [map({ puddles: [[0, 0, 90]] }), /^puddles\[0\]\[2\]: must be/],
    ...[
      [{ ...ramp, width: 0 }, /^objects\[0\]\.width: must be a number from 1 to 40/], [{ ...ramp, width: '4' }, /width: must be a number/], [{ ...ramp, widht: 4 }, /^objects\[0\]\.widht: is not known/], [{ ...ramp, at: [1] }, /^objects\[0\]\.at: must be a list of 2/], [{ type: 'ramp' }, /^objects\[0\]\.shape: is missing|^objects\[0\]\.at: is missing/],
      [{ type: 'castle', at: [0, 0] }, /^objects\[0\]\.type: must be one of/], [{ type: 'constructor', at: [0, 0] }, /type: must be one of/], [null, /type: must be one of/], [{ ...ramp, shape: 'constructor' }, /shape: must be one of the shapes/], [{ ...ramp, look: { deck: '__proto__' } }, /look\.deck: must be one of the materials/],
      [{ ...ramp, shape: [{ flat: 3 }, { bend: 6, angle: 30 }] }, /first part only/], [{ ...ramp, shape: [{ bend: 6, angle: 80 }] }, /5 to 75 degrees/], [{ ...ramp, shape: [{ flat: 3 }] }, /0\.03 to 15 m high/], [{ ...ramp, shape: [{ to: [1, 9] }] }, /too steep/], [{ ...ramp, shape: [{ to: [5, 1] }], look: { number: '1' } }, /begins with a bend/], [{ ...ramp, marks: 'stoppie' }, /way down to the ground/],
      [{ type: 'bank', at: [0, 0], shape: [{ bend: 5, angle: 60 }] }, /either a width, or a radius/], [{ type: 'bank', at: [0, 0], width: 9, shape: [{ bend: 5, angle: 100 }] }, /only a board can hang over/], [{ type: 'board', at: [0, 0], width: 9, shape: [{ bend: 5, angle: -30 }] }, /m high somewhere/],
      [{ type: 'pool', at: [0, 0], deep: 2, shallow: 3 }, /not be more than deep/], [{ type: 'bowl', at: [0, 0], radius: 10, length: 40 }, /too long for its radius/], [{ type: 'cone', at: [157, 158.5] }, /within 158 m/], [{ ...ramp, at: [0, 156] }, /within 158 m/], [{ type: 'pool', at: [0, -66] }, /^start\.at: lies in objects\[0\]/], [{ type: 'barrier', at: [1, -66] }, /^start\.at: objects\[0\] is in the way/],
      [{ type: 'cone', at: [0, 0], repeat: { count: 45 } }, /has 45 cones/], [{ type: 'container', at: [0, 0], repeat: { count: 49 } }, /has 49 containers/], [{ type: 'stack', at: [0, 0], repeat: { count: 501 } }, /repeat\.count: must be/], [{ type: 'container', at: [0, 0], text: 'ä' }, /text: must be a text/], [{ type: 'container', at: [0, 0], color: 'pink' }, /color: must be a colour/],
      [{ type: 'group', repeat: { count: 500 }, items: [{ type: 'stack', at: [0, 0], repeat: { count: 500 } }] }, /too much: a map may have 1000/], [[1, 2, 3, 4, 5].reduce((o) => ({ type: 'group', items: [o] }), { type: 'stack', at: [0, 0] }), /too deep/], [{ type: 'group', items: [{ type: 'stack', at: [0, 0] }, { type: 'log', at: [0, 0], height: 1 }] }, /^objects\[0\]\.items\[1\]\.height: must be/],
      [{ type: 'track', points: [[0, 0], [1, 0], [9, 9], [0, 9]] }, /less than 4 m/], [{ type: 'circles', at: [0, 0], radii: [9, 9] }, /the second must be/],
    ].map(([o, what]) => [map({ objects: [o] }), what]),
    [map({ objects: [{ type: 'pit', at: [0, 0], size: [20, 20] }, { type: 'bowl', at: [20, 0] }] }), /^objects\[1\]: runs into objects\[0\]/], [map({ objects: [{ type: 'cone', at: [2, 0] }, { type: 'pit', at: [0, 0], size: [20, 20] }] }), /^objects\[0\]: stands over the hole of objects\[1\]/], [map({ objects: [{ type: 'pit', at: [0, 0], size: [90, 90] }, { type: 'pit', at: [0, 0], size: [9, 9] }] }), /runs into/],
    [map({ paint: [{ type: 'word', at: [0, 0], text: 'é' }] }), /^paint\[0\]\.text/], [map({ paint: [{ type: 'word', at: [0, 0], text: 'TWENTY LETTERS OF IT', repeat: { count: 76 } }] }), /^paint\[0\]: is too much.*point of a curve/], [map({ objects: [{ type: 'pit', at: [0, 0], size: [30, 30] }, { type: 'circles', at: [0, 0], radii: [6, 14], gates: 4 }] }), /^objects\[1\]: stands over the hole/], [map({ objects: [{ type: 'tyres', at: [0, 0], repeat: { count: 101 } }] }), /^objects: has 101 low things; 100/], [map({ objects: [{ type: 'lane', at: [0, 0], width: 3, repeat: { count: 51 } }] }), /^objects: has 51 marked places; 50/], [map({ paint: [{ type: 'line', from: [0, 0], to: [0, 0] }] }), /shorter than/], [map({ paint: [{ type: 'crosses', at: [0, 0], count: [60, 60] }] }), /1500 things in paint/],
  ];
  const hill = { type: 'hill', at: [0, 0], size: [40, 60], height: 4 }, mound = { type: 'mound', at: [0, 0], width: 5, shape: [{ bend: 8, angle: 20 }, { down: 4 }] }, track = { type: 'track', points: [[0, 0], [0, 40], [30, 40], [30, 0]] };
  for (const [o, what] of [
    [[{ ...hill, height: 9 }], /^objects\[0\]\.height: makes it steeper than 30/], [[{ ...hill, at: [150, 0] }], /within 158 m/], [[{ ...mound, shape: [{ bend: 8, angle: 20 }] }], /^objects\[0\]\.shape: must come down/], [[{ ...mound, shape: [{ bend: 8, angle: 50 }, { down: 9 }] }], /too steep: earth/], [[{ ...mound, shape: [{ to: [3, 1] }, { down: 0.5 }] }], /too steep/],
    [[hill, { type: 'log', at: [5, 5] }], /^objects\[1\]: stands on a hill/], [[mound, { type: 'container', at: [0, 3] }], /^objects\[1\]: stands on a hill/], [[{ ...track, dirt: [[1, 9]] }], /^objects\[0\]\.dirt\[0\]\[1\]: there is no point 9/], [[{ ...track, banks: 3 }], /banks: must be/], [[{ type: 'area', at: [0, 0], size: [9, 9], ground: 'sand' }], /ground: must be one of/],
    [[{ ...hill, height: 5, repeat: { count: 9, step: [0, 0] } }], /^objects: hills, mounds and banks together are too/], [[{ ...hill, repeat: { count: 101, step: [0, 0] } }], /has 101 hills, mounds/],
  ]) wrong.push([map({ version: 2, objects: o }), what]);
  wrong.push([map({ version: 2, objects: [hill], puddles: [[90, 90, 5], [10, 10, 5]] }), /^puddles\[1\]: lies on a hill/]);
  for (const [file, what] of wrong) {
    let said = 'nothing'; try { readMap(typeof file === 'string' ? file : JSON.stringify(file)); } catch (e) { said = e.message; }
    assert.match(said, what, `${JSON.stringify(file).slice(0, 200)}: ${said}`);
  }
});

test('groups turn what is in them, and repeats go on step by step', () => {
  const { cones } = read({ type: 'group', at: [40, 0], yaw: 90, repeat: { count: 2, step: [0, 30] }, items: [{ type: 'cone', at: [-3, 1] }, { type: 'cone', at: [3, 0] }] });
  assert.deepEqual(cones, [[41, 3], [40, -3], [41, 33], [40, 27]]); // to the right of a rider who goes east lies the south
  const { objects } = read({ type: 'barrier', at: [10, 0], yaw: 10, paint: ['red', 'white'], repeat: { count: 3, step: [5, 0], turn: 20 } });
  assert.deepEqual(objects.map((o) => [o.x, o.paint]), [[10, 'red'], [15, 'white'], [20, 'red']]); assert.ok(near(objects[2].yaw, 50 * Math.PI / 180));
});

test('a shape by its name is the same as one on the spot, and a material of one\'s own is a surface in another colour', () => {
  const at = [0, 0], width = 4, table = [{ bend: 12, angle: 30 }, { flat: 9 }, { down: 6 }];
  const [a, b] = readMap(map({ shapes: { table }, materials: { red: { surface: 'film', color: '#8a3324' } }, objects: [{ type: 'ramp', shape: 'table', at, width, look: { deck: 'red' } }, { type: 'ramp', shape: table, at, width }] })).ramps;
  assert.deepEqual(a.prims, b.prims); assert.deepEqual([a.look.deck, b.look.deck], [{ surface: 'film', color: 0x8a3324 }, { surface: 'slab', color: null }]);
});

test('docs/MAP.md: its examples are maps, and it names every type and every field', () => {
  const [example] = page.match(/```json\n(\{\n[^`]*)```/s).slice(1); readMap(example);
  const names = new Set([...page.matchAll(/`([a-z-]+)`/g)].map(([, name]) => name));
  for (const [type, table] of [...Object.entries(OBJECTS), ...Object.entries(PAINT)]) for (const name of [type, ...Object.keys(table)]) assert.ok(names.has(name), `${type}: ${name}`);
});
