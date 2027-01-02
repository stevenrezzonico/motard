// The map the player chose: the name of one of the game's own, or the text of a file, kept in the browser and read before anything else, for the world is built from it while the modules load. Another map therefore starts the page anew.
import game from '../package.json' with { type: 'json' };

const STORE = 'motard-map', TRIED = 'motard-map-tried', DRAFT = 'motard-draft', EVENING = 'motard-evening'; // TRIED: why the stored map may not be used; set for as long as nobody knows whether the game starts with it
export const read = (key) => { try { return globalThis.document ? localStorage.getItem(key) : null; } catch { return null; } };
export const write = (key, text) => { try { if (text === null) localStorage.removeItem(key); else localStorage.setItem(key, text); return true; } catch { return false; } }; // full, or a browser that stores nothing

/** The best so far, by a name that says on which map. Every version rides a little differently, so each starts without. */
export const bests = (store) => {
  const all = () => { try { const old = JSON.parse(localStorage.getItem(store)); return old.version === game.version ? old : {}; } catch { return {}; } };
  return { of: (name) => all()[name], put: (name, best) => write(store, JSON.stringify({ ...all(), version: game.version, [name]: best })) };
};

/** What the editor is making: text, kept apart from the map that is played, so that playing another one never costs it. */
export const draft = () => read(DRAFT), keepDraft = (text) => write(DRAFT, text);

/** Whether the sun is low and the lamps are on: read before anything else too, and told to a helper in the same way, for shadows and sunlight are in the shaders and partly in the meshes. */
export const evening = globalThis.motardEvening ?? read(EVENING) !== null;
/** Starts the page anew in the evening, or by day. Returns false if the browser does not store it. */
export function light(late) {
  if (!write(EVENING, late ? '1' : null)) return false;
  location.reload();
  return true;
}

/** Why the stored map did not start last time, or null. */
export const refused = read(TRIED);
/** The player's map, or null. A helper of crew.js and a test get theirs as `motardMap`. */
export const own = globalThis.motardMap ?? (refused === null ? read(STORE) : null);

let trying = own !== null && !!globalThis.document && !globalThis.motardMap;
if (trying) {
  write(TRIED, 'the page stopped while it was loading');
  addEventListener('pagehide', works); // left or loaded again before the first picture: not the map's fault
  addEventListener('error', (e) => giveUp(e.message));
}
/** The first picture is drawn. */
export function works() { if (trying) write(TRIED, null); trying = false; }
/** Goes back to the game's own map if the start failed with the player's. Returns whether it does. */
export function giveUp(why) {
  if (!trying) return false;
  trying = false;
  write(TRIED, why); location.reload();
  return true;
}
/** Tries the stored map once more: it may have been the browser's fault, or that of an older game. */
export const again = () => play(read(STORE));
/** Starts the page anew with the map of this text or name, or with the first one for null. Returns false if the browser does not store it. */
export function play(text) {
  if (!write(STORE, text)) return false;
  trying = false;
  write(TRIED, null); location.reload();
  return true;
}
