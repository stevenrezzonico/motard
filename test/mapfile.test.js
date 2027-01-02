// A link holds a whole map: packed by one player's browser, unpacked and checked by another's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const stored = {}, went = [], asked = []; let answer = true;
Object.assign(globalThis, {
  document: {}, addEventListener() {}, localStorage: { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; }, removeItem(key) { delete stored[key]; } },
  location: { protocol: 'https:', origin: 'https://a.test', pathname: '/motard/', search: '', hash: '', reload() { went.push('again'); } }, history: { replaceState(_, __, to) { went.push(to); location.hash = ''; } }, confirm(text) { asked.push(text); return answer; },
});
const park = JSON.parse(readFileSync(new URL('../maps/small-park.json', import.meta.url), 'utf8')); stored['motard-map'] = JSON.stringify({ ...park, name: 'Mine — ü 日本' });
const { CHOSEN, MAP, readMap, source } = await import('../src/map.js'), { follow, link } = await import('../src/mapfile.js');
/** What happens to somebody who opens the page with this behind it. */
const open = async (hash) => { went.length = asked.length = 0; location.hash = hash; return follow(); }, packed = (text) => `#map=${deflateRawSync(text).toString('base64url')}`;

test('the link of a map of one\'s own brings the same map to another player, letters of all kinds included', async () => {
  assert.equal(CHOSEN, null); const text = await link(), mine = stored['motard-map']; assert.match(text, /^https:\/\/a\.test\/motard\/#map=[\w-]+$/); assert.ok(text.length < 4000, `${text.length} letters`);
  assert.equal(await open(text.slice(text.indexOf('#'))), ''); assert.deepEqual(went, ['/motard/', 'again']); assert.match(asked[0], /"Mine — ü 日本"/);
  assert.deepEqual(readMap(stored['motard-map']), MAP); stored['motard-map'] = mine;
  location.protocol = 'file:'; assert.match(await link(), /^https:\/\/stevenrezzonico\.github\.io\/motard\/#map=/); location.protocol = 'https:';
  assert.equal(source(), mine);
});

test('the name of one of the game\'s own maps is enough; who says no keeps the map they have', async () => {
  assert.equal(await open('#map=circuit'), ''); assert.ok(went.length === 2 && stored['motard-map'] === 'circuit');
  answer = false; stored['motard-map'] = 'x'; assert.equal(await open('#map=airport'), ''); answer = true; assert.deepEqual([went, stored['motard-map']], [['/motard/'], 'x']);
  for (const other of ['', '#', '#top']) { assert.equal(await open(other), ''); assert.deepEqual(went, []); }
});

test('a link that is broken, holds something else or unpacks to very much is refused, and the page goes on', async () => {
  for (const [hash, why] of [['#map=constructor', /./], ['#map=%%%', /./], ['#map=abc', /./], [packed('[1]'), /is not known/], [packed('{"format":"motard-map"}'), /./], [packed(' '.repeat(5e6)), /too large/], [packed(JSON.stringify({ ...park, start: { at: [1e9, 0] } })), /start/]]) {
    const said = await open(hash).catch((e) => `thrown: ${e.message}`); assert.match(said, /^The link holds no map that can be used: /, hash.slice(0, 30)); assert.match(said, why); assert.ok(!went.includes('again') && !asked.length);
  }
});
