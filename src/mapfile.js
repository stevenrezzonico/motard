// Maps as files and as links: takes one from the player, and gives them the one in play.
import { CHOSEN, HOUSE, MAP, MOST, readMap, source, writeMap } from './map.js';
import { play } from './stored.js';

/** Plays a file from now on. Returns why not; if all is well the page starts again. */
export async function take(file) {
  try {
    if (file.size > MOST.bytes) return `${file.name} is larger than 1 MB.`;
    const text = await file.text();
    readMap(text);
    return play(text) ? '' : 'This browser does not let the page store a map.';
  } catch (error) { return `${file.name}: ${error.message}`; }
}
const HOME = 'https://stevenrezzonico.github.io/motard/', MARK = '#map=', LONG = 24000; // where a game that runs from a file sends people; bytes, packed: some browsers and chats cut a longer link
/** What comes out of a stream that turns these bytes into others. Throws as soon as it is more than `most`: a few bytes can unpack to gigabytes. */
async function through(bytes, stream, most) {
  const parts = [], reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  for (let size = 0, part; (part = (await reader.read()).value);) { parts.push(part); if ((size += part.length) > most) { reader.cancel().catch(() => {}); throw new Error('it is too large'); } }
  return new Blob(parts);
}
/** A link to the map in play: the name of one of the game's own, or else the whole map, packed. The part behind the # never leaves the browser. */
export async function link() {
  const at = location.protocol.startsWith('http') ? location.origin + location.pathname : HOME;
  if (CHOSEN) return at + MARK + CHOSEN;
  const packed = new Uint8Array(await (await through(JSON.stringify(JSON.parse(source())), new CompressionStream('deflate-raw'), LONG)).arrayBuffer());
  return at + MARK + btoa(packed.reduce((text, b) => text + String.fromCharCode(b), '')).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_' })[c] ?? '');
}
/** Plays the map of the link the page was opened with, if there is one. Returns why not. */
export async function follow() {
  if (!location.hash?.startsWith(MARK)) return '';
  const code = location.hash.slice(MARK.length);
  history.replaceState(null, '', location.pathname + location.search); // or the map would come back each time the page is loaded
  if (code === CHOSEN) return '';
  let map = code, name;
  try {
    if (!Object.hasOwn(HOUSE, code)) map = writeMap(JSON.parse(await (await through(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'), MOST.bytes)).text()));
    ({ name } = HOUSE[map] ?? readMap(map));
  } catch (error) { return `The link holds no map that can be used: ${error.message}`; }
  if (map === source() || (!CHOSEN && !confirm(`Play the map "${name}" of this link? The one you have now, "${MAP.name}", is gone then, unless you have its file.`))) return '';
  return play(map) ? '' : 'This browser does not let the page store a map.';
}
export const fileName = (name) => `${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map'}.json`;
/** Downloads a map, or else the one in play. */
export function give(text = source(), name = MAP.name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: fileName(name) });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
