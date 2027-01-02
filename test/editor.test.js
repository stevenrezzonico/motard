// The map editor's page with a mouse: add, pull, choose, play; the picture itself is only looked at by eye.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map(), elements = {};
const element = (own) => ({
  on: {}, kids: [], hidden: false, disabled: false, textContent: '', value: '', clientWidth: 1390, clientHeight: 1000,
  addEventListener(type, f) { this.on[type] = f; }, append(...kids) { this.kids.push(...kids); }, replaceChildren(...kids) { this.kids = kids; }, before(kid) { const home = el(this.home); home.kids.splice(home.kids.indexOf(this), 0, kid); }, remove() { this.gone = true; }, focus() { document.activeElement = this; }, setPointerCapture() {}, click() { this.on.click(); }, ...own,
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
