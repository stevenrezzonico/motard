// Maps as files: takes one from the player, and gives them the one in play.
import { MAP, MOST, readMap, source } from './map.js';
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
export const fileName = (name) => `${name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map'}.json`;
/** Downloads a map, or else the one in play. */
export function give(text = source(), name = MAP.name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: fileName(name) });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
