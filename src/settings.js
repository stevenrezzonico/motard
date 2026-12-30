// What the player may choose: colours, race number and name, one camera habit, the volume and the graphics. Kept in the browser, and put on the bike and the rider through LIVERY.
import { LIVERY, PARTS, SHAPES } from './livery.js';
import { PROFILES } from './quality.js';

const STORE = 'motard', BLACK = { ...LIVERY };
/** The rider's colours on offer: label, then the entries of LIVERY each one paints; the first gives the default. Those of the bike are the parts of livery.js. */
export const RIDER = { suit: ['suit'], panels: ['panel', 'stretch'], helmet: ['helmet'], goggles: ['lens'], boots: ['boot'], 'number, name': ['light'] };
const KEYS = Object.fromEntries(Object.values(RIDER).map((keys) => [keys[0], keys]));
const OLD = { body: ['fender', 'shroud', 'side', 'tail', 'guards', 'sliders', 'tank'], accent: ['stripes'], rim: ['frontRim', 'rearRim'], dark: ['field', 'end', 'plate'] }; // what a colour stood for before every part had its own
const PIECES = Object.assign({}, ...Object.values(SHAPES));
const known = (key) => Object.hasOwn(KEYS, key) || PARTS.includes(key);

export const cleanName = (text) => String(text).normalize('NFD').toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12);
export const cleanNumber = (text) => String(text).replace(/\D/g, '').slice(0, 3);
/** Anything in, valid settings out: { name, number, swing, volume, graphics, colors: { suit: 0xrrggbb, ... }, shapes: { frontWheel: 'five', ... } }, only the colours and shapes that were chosen: colours by the first key of RIDER or the name of a part, shapes by the piece of livery.js SHAPES. swing: the camera goes to the side in wheelies and stoppies. volume: 0 to 100. graphics: 'auto' or a profile of quality.js. */
export function clean(raw) {
  const { name = BLACK.name, number = BLACK.number } = raw ?? {}, colors = Object.entries(raw?.colors ?? {}).filter(([, c]) => Number.isInteger(c) && c >= 0 && c <= 0xffffff);
  return { name: cleanName(name), number: cleanNumber(number), swing: raw?.swing !== false, volume: Number.isInteger(raw?.volume) && raw.volume >= 0 && raw.volume <= 100 ? raw.volume : 100, graphics: Object.hasOwn(PROFILES, raw?.graphics) ? raw.graphics : 'auto', colors: Object.fromEntries([...colors.flatMap(([key, c]) => (Object.hasOwn(OLD, key) ? OLD[key].map((part) => [part, c]) : [])), ...colors.filter(([key]) => known(key))]), shapes: Object.fromEntries(Object.entries(raw?.shapes ?? {}).filter(([piece, shape]) => Object.hasOwn(PIECES, piece) && Object.hasOwn(PIECES[piece][2], shape))) };
}

/** Dresses the bike and the rider; they show it once they are built again. Returns whether anything is different now. */
export function wear({ name, number, colors, shapes }) {
  const before = JSON.stringify(LIVERY);
  Object.assign(LIVERY, BLACK, { name, number, paint: {}, shape: shapes });
  for (const [key, color] of Object.entries(colors)) if (KEYS[key]) for (const k of KEYS[key]) LIVERY[k] = color; else LIVERY.paint[key] = color;
  return JSON.stringify(LIVERY) !== before;
}

// A browser may refuse to store anything, for a page opened from a file or in a private window: the choice then lasts until the page closes.
export function load() { try { return clean(JSON.parse(localStorage.getItem(STORE))); } catch { return clean(); } }
export function save(settings) { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch {} }
