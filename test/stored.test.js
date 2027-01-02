// The player's own map in the browser's store, over several starts of the page.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map(), kept = { getItem: (key) => store.get(key) ?? null, setItem: (key, text) => { store.set(key, text); }, removeItem: (key) => { store.delete(key); } };
let heard = {}, reloads = 0, starts = 0;
Object.assign(globalThis, { document: {}, localStorage: kept, location: { reload: () => { reloads++; } }, addEventListener: (type, f) => { heard[type] = f; } });
const start = () => { heard = {}; return import(`../src/stored.js?${starts++}`); }; // a fresh one, as on a page that loads again

test('a map is played from the next start on, until the first one is asked for', async () => {
  const first = await start();
  assert.deepEqual([first.own, first.refused], [null, null]);
  assert.ok(first.play('my map') && reloads === 1);
  for (let i = 0; i < 2; i++) { const page = await start(); assert.deepEqual([page.own, page.refused], ['my map', null]); page.works(); }
  const last = await start();
  last.works(); assert.ok(last.play(null));
  assert.equal((await start()).own, null);
  assert.equal(store.size, 0);
});

test('a map that stops the start is not tried again, and the page says why', async () => {
  (await start()).play('a bad map');
  await start(); // and the page hangs: nobody ever says that it works
  const after = await start();
  assert.ok(after.own === null && /stopped while it was loading/.test(after.refused));
  after.works(); after.play('a worse map');
  const page = await start(), before = reloads;
  assert.equal(page.own, 'a worse map');
  heard.error({ message: 'no such thing' }); heard.pagehide();
  assert.equal(reloads, before + 1, 'the page loads again by itself');
  const next = await start();
  assert.deepEqual([next.own, next.refused, next.giveUp('x')], [null, 'no such thing', false], 'and an error of the original map is told as ever');
  assert.equal(store.get('motard-map'), 'a worse map', 'nothing of the player is thrown away');
  assert.ok(next.again());
  assert.equal((await start()).own, 'a worse map', 'and it can be tried once more');
});

test('leaving while the page still loads, or an error in the middle of the game, does not cost the map', async () => {
  (await start()).play('my map');
  await start(); heard.pagehide();
  const page = await start();
  assert.equal(page.own, 'my map');
  page.works();
  assert.equal(page.giveUp('the graphics card is gone'), false);
  assert.equal((await start()).own, 'my map');
});

test('a file is checked before it is played, and a browser that stores nothing says so', async () => {
  const { fileName, take } = await import('../src/mapfile.js'), file = (text, more) => ({ name: 'a.json', size: text.length, text: async () => text, ...more }), good = JSON.stringify({ format: 'motard-map', version: 1, name: 'Mine', start: { at: [0, 0] } });
  store.clear(); let before = reloads;
  assert.match(await take(file('{')), /^a\.json: This is no map file/);
  assert.match(await take(file(good.replace('[0, 0]', '[0,0]').replace('[0,0]', '[0,900]'))), /^a\.json: start\.at/);
  assert.match(await take(file('', { size: 5e8, text: () => assert.fail('read all of it') })), /larger than 1 MB/);
  globalThis.localStorage = { ...kept, setItem() { throw new Error('full'); } };
  assert.match(await take(file(good)), /does not let the page store/);
  assert.ok(reloads === before && !store.size);
  globalThis.localStorage = kept;
  assert.equal(await take(file(good)), '');
  assert.deepEqual([reloads, store.get('motard-map')], [before + 1, good], 'to the letter');
  assert.deepEqual(['My Pärk #2!', '日本', ' a  b '].map(fileName), ['my-park-2.json', 'map.json', 'a-b.json']);
});

test('the map one is making stays when another one is played, or none', async () => {
  const page = await start();
  assert.equal(page.draft(), null);
  page.keepDraft('mine'); page.play('another'); page.play(null);
  assert.equal((await start()).draft(), 'mine');
  store.delete('motard-draft');
});
