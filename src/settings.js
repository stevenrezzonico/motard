// What the player may choose: colours, race number and name, one camera habit, the volume and the graphics. Kept in the browser, and put on the bike and the rider through LIVERY.
import { LIVERY } from './livery.js';
import { PROFILES } from './quality.js';

const STORE = 'motard', BLACK = { ...LIVERY };
/** The colours on offer: label, then the entries of LIVERY each one paints; the first gives the default. */
export const PARTS = {
  bike: { bodywork: ['body', 'tank'], decals: ['accent'], frame: ['frame'], rims: ['rim'], 'number, name': ['light'], 'number field': ['dark'] },
  rider: { suit: ['suit'], panels: ['panel', 'stretch'], helmet: ['helmet'], goggles: ['lens'], boots: ['boot'] },
};
const KEYS = Object.fromEntries(Object.values(PARTS).flatMap((group) => Object.values(group)).map((keys) => [keys[0], keys]));

export const cleanName = (text) => String(text).normalize('NFD').toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12);
export const cleanNumber = (text) => String(text).replace(/\D/g, '').slice(0, 3);
/** Anything in, valid settings out: { name, number, swing, volume, graphics, colors: { body: 0xrrggbb, ... } }, only the colours that were chosen. swing: the camera goes to the side in wheelies and stoppies. volume: 0 to 100. graphics: 'auto' or a profile of quality.js. */
export function clean(raw) {
  const { name = BLACK.name, number = BLACK.number, colors } = raw ?? {};
  return { name: cleanName(name), number: cleanNumber(number), swing: raw?.swing !== false, volume: Number.isInteger(raw?.volume) && raw.volume >= 0 && raw.volume <= 100 ? raw.volume : 100, graphics: Object.hasOwn(PROFILES, raw?.graphics) ? raw.graphics : 'auto', colors: Object.fromEntries(Object.entries(colors ?? {}).filter(([key, c]) => Object.hasOwn(KEYS, key) && Number.isInteger(c) && c >= 0 && c <= 0xffffff)) };
}

/** Dresses the bike and the rider; they show it once they are built again. Returns whether anything is different now. */
export function wear({ name, number, colors }) {
  const before = JSON.stringify(LIVERY);
  Object.assign(LIVERY, BLACK, { name, number });
  for (const [key, color] of Object.entries(colors)) for (const k of KEYS[key]) LIVERY[k] = color;
  return JSON.stringify(LIVERY) !== before;
}

// A browser may refuse to store anything, for a page opened from a file or in a private window: the choice then lasts until the page closes.
export function load() { try { return clean(JSON.parse(localStorage.getItem(STORE))); } catch { return clean(); } }
export function save(settings) { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch {} }
