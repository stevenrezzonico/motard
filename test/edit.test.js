// The map editor without its page: what it changes in a map, and how the lot looks from above.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMPTY, THINGS, add, copy, createEdit, culprit, find, inWords, listOf, move, remove, snap, title, turn, whole } from '../src/edit.js';
import { OBJECTS, PAINT, readMap, writeMap } from '../src/map.js';
import { figures, pick } from '../src/plan.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../${name}.json`, import.meta.url), 'utf8')), all = load('test/everything'), things = Object.values(THINGS).flat();
const start = (raw) => { const edit = createEdit(() => {}); edit.open(raw, true); return edit; };
/** All places of the outlines of what moves with a thing. */
const places = (map, where) => figures(map).filter((f) => f.whole === where).flatMap((f) => [...f.faces, ...f.bands].flatMap(([ring]) => ring));
const same = (a, b, far = 0.02) => a.length === b.length && a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < far);

test('every type can be added, stands right on an empty lot, and is drawn where one can click it', () => {
  assert.deepEqual([...new Set(things.filter(([, it]) => it.type).map(([, { type }]) => type))].sort(), [...Object.keys(OBJECTS), ...Object.keys(PAINT)].sort());
  for (const [name, it] of things) {
    const edit = start(EMPTY), { made, refused } = edit.change((raw) => add(raw, it, [30, 20]));
    assert.deepEqual([refused, edit.faults, made], [undefined, [], `${listOf(it)}[0]`], name);
    readMap(writeMap(edit.raw));
    const shown = figures(edit.map), { x, z, far } = shown.find((f) => f.whole === made), spots = Array.from({ length: 41 * 41 }, (_, i) => pick(shown, x + far * (i % 41 / 20 - 1), z + far * (Math.floor(i / 41) / 20 - 1), 0.1));
    assert.ok(spots.some((f) => f?.whole === made), name);
  }
});

test('whatever a map holds moves and turns as one piece, and nothing else with it', () => {
  for (const raw of [all, load('maps/small-park')]) for (const list of ['objects', 'paint', 'puddles']) (raw[list] ?? []).forEach((_, i) => {
    const where = `${list}[${i}]`, edit = start(raw), before = places(edit.map, where), others = figures(edit.map).length, it = find(edit.raw, where);
    edit.change((next) => move(find(next, where), ...snap(it, -2, 1, 0.5)));
    const [dx, dz] = snap(it, -2, 1, 0.5), after = places(edit.map, where);
    assert.ok(same(after, before.map(([x, z]) => [x + dx, z + dz])), `${where}: ${title(it)} moves`);
    if (list === 'puddles') return;
    for (const by of [135, -15, 240]) edit.change((next) => turn(find(next, where), by));
    assert.ok(same(places(edit.map, where), after), `${where}: ${title(it)} comes back after a whole turn`);
    edit.change((next) => turn(find(next, where), 90));
    const turned = places(edit.map, where), [ax, az] = find(edit.raw, where).at, due = after.map(([x, z]) => [ax + z - az, az - x + ax]);
    assert.ok(turned.length === after.length && turned.every((p) => due.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.03)), `${where}: ${title(it)} keeps its shape`);
    assert.equal(figures(edit.map).length, others);
  });
});

test('a turn to the left is one on the plan too: from ahead to +x', () => {
  const edit = start(EMPTY), where = edit.change((raw) => add(raw, { type: 'line', from: [0, -5], to: [0, 5] }, [10, 10])).made ?? 'paint[0]';
  edit.change((raw) => turn(find(raw, where), 90));
  const { from, to } = edit.map.paint[0];
  assert.ok(same([from, to], [[5, 10], [15, 10]]), JSON.stringify([from, to]));
});

test('copies, takes away, and goes back and forth', () => {
  const edit = start(EMPTY), count = () => edit.raw.objects.length;
  edit.change((raw) => add(raw, { type: 'cone' }, [5, 5]));
  assert.equal(edit.change((raw) => copy(raw, 'objects[0]')).made, 'objects[1]');
  assert.deepEqual(edit.raw.objects[1].at, [2, 5]);
  edit.change((raw) => remove(raw, 'objects[0]'));
  assert.deepEqual([count(), edit.back, edit.forth], [1, true, false]);
  edit.undo(); edit.undo(); assert.equal(count(), 1); assert.deepEqual(edit.raw.objects[0].at, [5, 5]);
  edit.redo(); assert.equal(count(), 2);
  edit.change((raw) => add(raw, { type: 'cone' })); assert.equal(edit.forth, false);
  for (let i = 0; i < 9; i++) edit.undo();
  assert.deepEqual([count(), edit.back], [0, false]);
  assert.equal(EMPTY.objects.length, 0);
});

test('nothing gets off the lot, and small steps stay on their grid', () => {
  assert.deepEqual(snap({ type: 'cone', at: [150, 0] }, 40, 0.2, 0.5), [8, 0]);
  assert.deepEqual(snap({ at: [0, -60] }, 0, -400, 0.5), [0, -96]);
  assert.deepEqual(snap({ type: 'cone', at: [1.3, 0] }, 0.4, 0, 0.5), [0.2, 0]);
});

test('what stands wrong is laid out all the same, every fault is told in words, and what cannot be built is refused', () => {
  const edit = start({ ...EMPTY, objects: [{ type: 'bowl', at: [0, 0] }, { type: 'container', at: [0, 0] }, { type: 'ramp', name: 'kicker', shape: [{ bend: 6, angle: 30 }], width: 4, at: [60, 60] }] });
  edit.change((raw) => move(find(raw, 'objects[2]'), 97, 0)); edit.change((raw) => move(raw.start, 10, 58));
  assert.deepEqual(edit.faults.map((f) => inWords(edit.raw, f)).sort(), ['Container: stands over the hole of Bowl', 'Kicker: reaches out to 159.0, 60.0; everything has to stay within 158 m of the middle', 'Start: lies in Bowl']);
  assert.deepEqual(new Set(edit.faults.map(culprit)), new Set(['objects[1]', 'objects[2]', 'start']));
  assert.equal(new Set(figures(edit.map).map((f) => f.whole)).size, 4);
  const before = edit.raw, { refused } = edit.change((raw) => { raw.objects[2].width = 99; }, 'objects[2]');
  assert.match(inWords(edit.raw, refused), /^Kicker, width: must be a number from 1 to 40/);
  assert.equal(edit.raw, before);
  assert.match(edit.change((raw) => { raw.name = 'x'.repeat(41); }).refused, /^name: must be a text/);
  assert.throws(() => edit.open({ format: 'other' }), /format/);
});

test('with a list for the faults a right map comes out as without one, and a wrong one is refused as ever', () => {
  for (const raw of [all, load('maps/lot'), load('maps/circuit')]) { const faults = []; assert.deepEqual(readMap(raw, faults), readMap(raw)); assert.deepEqual(faults, []); }
  const wrong = { ...EMPTY, objects: [{ type: 'cone', at: [0, 0], size: 1 }, { type: 'cone', at: [3, 0] }, { type: 'track', points: [[0, 0], [1, 0], [9, 9], [0, 9]] }, { type: 'mound', at: [0, 0], width: 5, shape: [{ bend: 8, angle: 20 }] }] }, faults = [];
  assert.throws(() => readMap(wrong), /^Error: objects\[0\]\.size: is not known/);
  assert.equal(readMap(wrong, faults).cones.length, 1);
  assert.deepEqual(faults.map(culprit), ['objects[0]', 'objects[2]', 'objects[3]']);
});

test('the topmost thing is clicked, a small one from a bit beside it too, and a group is one thing', () => {
  const map = readMap({ ...EMPTY, objects: [{ type: 'area', at: [0, 0], size: [100, 100], ground: 'dirt' }, { type: 'cone', at: [10, 0] }, { type: 'group', at: [-20, 0], items: [{ type: 'stack', at: [0, 0] }, { type: 'group', at: [0, 9], items: [{ type: 'stack', at: [0, 0] }] }] }] }), shown = figures(map), at = (x, z, reach = 1) => pick(shown, x, z, reach);
  assert.deepEqual([at(10.8, 0).whole, at(14, 0).whole, at(-20, 0).whole, at(-20, 9).whole, at(0, 90)], ['objects[1]', 'objects[0]', 'objects[2]', 'objects[2]', undefined]);
  assert.equal(at(-20, 9).where, 'objects[2].items[1].items[0]'); assert.equal(whole(at(-20, 9).where), 'objects[2]');
  assert.equal(at(0, -60).whole, 'start');
});
