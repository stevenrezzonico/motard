// The map editor's page with a mouse: add, pull, choose, play; the picture itself is only looked at by eye.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map(), elements = {};
const element = (own) => ({
  on: {}, kids: [], hidden: false, disabled: false, textContent: '', value: '', clientWidth: 1390, clientHeight: 1000,
  addEventListener(type, f) { this.on[type] = f; }, append(...kids) { this.kids.push(...kids); }, replaceChildren(...kids) { this.kids = kids; }, before(kid) { const home = el(this.home); home.kids.splice(home.kids.indexOf(this), 0, kid); }, remove() { this.gone = true; }, contains() { return false; }, parentElement: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), focus() { document.activeElement = this; }, setPointerCapture() {}, click() { this.on.click(); }, ...own,
});
Object.assign(globalThis, {
  document: { getElementById: (id) => (elements[id] ??= element()), createElement: () => element() }, location: { reload() { store.set('started', 'again'); } }, confirm: () => true,
  localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
});
const { createEditor } = await import('../src/editor.js'), { THINGS } = await import('../src/edit.js'), { MAP } = await import('../src/map.js');
/** The control with this label, somewhere below. */
const control = (home, label) => [home.kids].flat().filter((k) => k?.kids).reduce((found, k) => found ?? (k.ariaLabel === label && !k.gone ? k : control(k, label)), undefined), enter = (home, label, value) => { const c = control(home, label); Object.assign(c, typeof value === 'boolean' ? { checked: value } : { value: String(value) }); c.on.change(); return c; };
const el = (id) => document.getElementById(id), draft = () => JSON.parse(store.get('motard-draft')), last = () => draft().raw.objects.at(-1);

test('a map is made, pulled about, mended and played, and is there again the next time', () => {
  const box = element({ offsetWidth: 390 }), buttons = () => el('things').kids.flatMap((fold) => fold.kids[1].kids), add = (name) => buttons().find((b) => b.textContent === name).click();
  const at = (x, z) => { const [vx, vz, k] = draft().view; return { target: box, button: 0, clientX: 890 - (x - vx) * k, clientY: 500 - (z - vz) * k }; }; // the middle of what the page leaves free
  const pull = (from, to, more) => { box.on.pointerdown({ ...at(...from), ...more }); box.on.pointermove({ ...at(...to), ...more }); box.on.pointerup({ ...at(...to), ...more }); };
  const editor = createEditor(box);
  editor.focus();
  assert.equal(el('mapName').value, `My ${MAP.name}`); assert.equal(el('picked').textContent, 'Nothing chosen');
  el('mapEmpty').click();
  add('Bowl'); assert.equal(el('picked').textContent, 'Bowl');
  pull(last().at, [-60, 20]); assert.deepEqual(last().at, [-60, 20]);
  add('Container'); pull(last().at, [-60, 20.2]); assert.deepEqual(last().at, [-60, 20]);
  assert.deepEqual([el('mapPlay').disabled, el('mapperNote').textContent], [true, 'Container: stands over the hole of Bowl.']);
  pull([-60, 20], [-20.13, 20], { shiftKey: true }); assert.deepEqual(last().at, [-20.1, 20]); // from under the pointer, where the bowl is too
  assert.deepEqual([el('mapPlay').disabled, el('mapperNote').textContent], [false, '']);
  box.on.pointerdown(at(-60, 20)); box.on.pointerup(at(-60, 20)); assert.equal(el('picked').textContent, 'Bowl');
  const key = (code, more) => editor.key(code, { target: el('picked'), ...more });
  key('ArrowUp'); key('ArrowLeft'); key('KeyQ'); assert.deepEqual([draft().raw.objects[0].at, draft().raw.objects[0].yaw], [[-59.5, 20.5], 15]);
  assert.equal(editor.key('Delete', { target: { type: 'text' } }), false, 'not while one writes');
  key('Delete'); assert.equal(draft().raw.objects.length, 1); key('KeyZ', { ctrlKey: true }); assert.equal(draft().raw.objects.length, 2);
  el('mapPlay').click(); assert.equal(store.get('started'), 'again'); assert.equal(JSON.parse(store.get('motard-map')).objects[1].type, 'container');
  const next = createEditor(element({ offsetWidth: 390 })); next.focus();
  assert.deepEqual([el('mapName').value, draft().raw.objects.length], ['My map', 2]);
});

test('every value of a thing can be seen and changed, and what the game refuses goes back', () => {
  const box = element({ offsetWidth: 390 }), editor = createEditor(box), add = (name) => el('things').kids.flatMap((fold) => fold.kids[1].kids).findLast((b) => b.textContent === name).click(), details = el('details'), set = (label, value) => enter(details, label, value);
  editor.focus(); el('mapEmpty').click();
  add('Kicker'); set('Width (m)', 6.5); set('Place (m): ahead', 31); set('Surface', 'wood'); set('Number', '45'); set('Wheels', true);
  assert.deepEqual([last().width, last().at[1], last().look], [6.5, 31, { deck: 'wood', number: '45', wheels: true }]);
  assert.equal(set('Width (m)', 99).value, 6.5); assert.match(el('mapperNote').textContent, /^Kicker, width: must be a number from 1 to 40/);
  set('Surface', ''); assert.equal(last().look.deck, undefined);
  add('Container'); assert.equal(control(details, 'Colour').value, 'grey'); set('Colour', 'red'); assert.equal(last().color, 'red'); set('Colour', 'own'); assert.equal(last().color, '#9c3a2a');
  add('Words'); set('Words', 'GO'); set('Letters (m)', 3); assert.deepEqual([draft().raw.paint[0].text, draft().raw.paint[0].size], ['GO', 3]);
  add('Puddle'); set('Radius (m)', 8); assert.equal(draft().raw.puddles[0][2], 8);
  enter(el('mapDetails'), 'Ground', 'grass'); assert.equal(draft().raw.ground, 'grass');
});

test('materials get names, colours and things made of them; the fence gets its red and white parts', () => {
  const editor = createEditor(element({ offsetWidth: 390 })), raw = () => draft().raw, home = el('materials'), fence = el('fence'), press = (at, text) => at.kids.flatMap((k) => [k, ...k.kids]).findLast((b) => b.textContent === text && !b.gone).click();
  for (const id of ['materials', 'fence']) for (const k of el(id).kids) k.home = id;
  editor.focus(); el('mapEmpty').click();
  press(home, 'New material'); enter(home, 'Name', 'rust'); assert.deepEqual(raw().materials, { rust: { surface: 'wood', color: '#a05030' } });
  enter(home, 'Name', 'wood'); assert.deepEqual([Object.keys(raw().materials), el('mapperNote').textContent], [['rust'], 'There is wood already.']);
  el('things').kids.flatMap((fold) => fold.kids[1].kids).findLast((b) => b.textContent === 'Kicker').click();
  enter(el('details'), 'Surface', 'rust'); enter(home, 'Name', 'old steel'); assert.equal(last().look.deck, 'old steel');
  press(home, 'Delete'); assert.deepEqual([raw().materials, last().look], [{}, {}]);
  press(fence, 'New part'); enter(fence, 'Side', 'east'); enter(fence, 'To (m)', 60); assert.deepEqual(raw().fence, [{ side: 'east', from: -20, to: 60 }]);
});

test('every control of every thing takes what it shows', () => {
  const editor = createEditor(element({ offsetWidth: 390 })), buttons = el('things').kids.slice(-Object.keys(THINGS).length).flatMap((fold) => fold.kids[1].kids), all = (home) => home.kids.flatMap((k) => (k?.kids ? [...(k.ariaLabel ? [k] : []), ...all(k)] : []));
  editor.focus(); el('mapEmpty').click();
  for (const b of buttons) {
    b.click(); assert.equal(el('mapperNote').textContent, '', b.textContent);
    const controls = all(el('details'));
    assert.ok(controls.length > 2 || b.textContent === 'Puddle', b.textContent);
    for (const c of controls) { c.on.change(); assert.ok(!/must|missing/.test(el('mapperNote').textContent), `${b.textContent}, ${c.ariaLabel}: ${el('mapperNote').textContent}`); }
    el('mapRemove').click();
  }
});

test('a track is drawn by pulling its places, a group is opened, a thing stands in a row, and a ramp changes from the side', () => {
  const box = element({ offsetWidth: 390 }), editor = createEditor(box), press = (name) => el('things').kids.slice(-Object.keys(THINGS).length).flatMap((fold) => fold.kids[1].kids).find((b) => b.textContent === name).click();
  const at = ([x, z]) => { const [vx, vz, k] = draft().view; return { target: box, button: 0, clientX: 890 - (x - vx) * k, clientY: 500 - (z - vz) * k }; }, click = (spot) => { box.on.pointerdown(at(spot)); box.on.pointerup(at(spot)); }, pull = (from, to) => { box.on.pointerdown(at(from)); box.on.pointermove(at(to)); box.on.pointerup(at(to)); };
  editor.focus(); el('mapEmpty').click();
  press('Track'); const [x, z] = last().at, lies = (k) => { const [left, ahead] = last().points[k]; return [x + left, z + ahead]; };
  pull(lies(1), [x - 30, z + 20]); assert.deepEqual([last().points[1], last().points.length, el('spotName').textContent], [[-30, 20], 6, 'Place 2 of 6']);
  const [a, b] = [lies(3), lies(4)]; pull([(a[0] + b[0]) / 2 + 2.5, 0 + (a[1] + b[1]) / 2], [x + 40, z]); assert.deepEqual([last().points.length, last().points[4]], [7, [40, 0]]);
  el('spotDirt').checked = true; el('spotDirt').on.change(); assert.deepEqual(last().dirt, [[4, 5]]);
  editor.key('Delete', { target: el('picked') }); assert.deepEqual([last().points.length, last().dirt, el('picked').textContent], [6, undefined, 'Track']);
  el('mapRemove').click();

  press('Barrier'); enter(el('copies'), 'How many in a row', 3); assert.deepEqual(last().repeat, { count: 3, step: [5, 0], turn: 0 });
  enter(el('copies'), 'Next one (m): to the left', 4); control(el('details'), 'Colour: one more, in turn').click(); enter(el('details'), 'Colour 2', 'red'); assert.deepEqual([last().repeat.step, last().paint], [[4, 0], ['plain', 'red']]);
  el('mapGroup').click(); assert.deepEqual([last().type, last().items.length, el('mapGroup').textContent], ['group', 1, 'Open the group']);
  el('mapGroup').click(); assert.equal(el('mapLeave').hidden, false); press('Cone'); assert.deepEqual([last().items.length, el('picked').textContent], [2, 'Cone']);
  const before = last().items[1].at; editor.key('ArrowUp', { target: el('picked') }); assert.deepEqual(last().items[1].at, [before[0], before[1] + 0.5]);
  press('Arrow'); assert.deepEqual([draft().raw.paint.length, el('mapLeave').hidden], [1, true], 'paint does not go among things');
  const objects = draft().raw.objects.length; click([-150, -150]); assert.equal(el('picked').textContent, 'Nothing chosen');

  press('Tabletop'); const parts = el('side').kids.at(-2), corner = el('side').kids.at(-4), part = () => last().shape;
  assert.equal(draft().raw.objects.length, objects + 1); assert.equal(parts.kids.length, 3);
  enter(parts, 'Part 2: length', 12); assert.deepEqual(part()[1], { flat: 12 });
  enter(parts, 'Part 2', 'to'); assert.equal(part()[1].to[0], 12); enter(parts, 'Part 2: height', 2); assert.equal(part()[1].to[1], 2);
  el('side').kids.at(-1).click(); assert.deepEqual(part().map((p) => Object.keys(p)[0]), ['bend', 'to', 'flat', 'down'], 'before the way down');
  control(parts, 'Delete part 3').click(); assert.equal(part().length, 3);
  const end = part().at(-1).down, width = 322 - 28; corner.on.pointerdown({ clientX: 14 + width, clientY: 116 }); corner.on.pointermove({ clientX: 14 + width - 30, clientY: 116 }); corner.on.pointerup({});
  assert.ok(part().at(-1).down < end && part().at(-1).down >= 0.5);
});
