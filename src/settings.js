// What the player may choose: colours, race number and name, one camera habit, the keys and buttons, the controller's vibration, the volume, the graphics and whether the values are on the screen. Kept in the browser, and put on the bike and the rider through LIVERY.
import { cleanKeys, cleanPad } from './keys.js';
import { LIVERY, PARTS, SHAPES } from './livery.js';
import { PROFILES } from './quality.js';

const STORE = 'motard', FIRST = { ...LIVERY };
const OLD = { // what a colour stood for before every part had its own, first of the bike, then of the rider: no part may ever have one of these names
  body: ['fender', 'shroud', 'side', 'tail', 'guards', 'sliders', 'tank'], accent: ['stripes'], rim: ['frontRim', 'rearRim'], dark: ['field', 'end', 'plate'],
  suit: ['jacket', 'trousers', 'gloves', 'gaiters'], panel: ['jacketPanels', 'jacketStretch', 'trouserPanels', 'trouserStretch', 'glovePanels', 'bootPanels', 'padding', 'strap'], helmet: ['shell', 'peak', 'goggles'], lens: ['glass'], boot: ['boots'], light: ['number', 'name', 'backNumber', 'backName', 'helmetLines', 'strapName'],
};
const PIECES = Object.assign({}, ...Object.values(SHAPES));

export const cleanName = (text) => String(text).normalize('NFD').toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, 12);
export const cleanNumber = (text) => String(text).replace(/\D/g, '').slice(0, 3);
/** Anything in, valid settings out: { name, number, swing, ghost, rumble, volume, graphics, values, keys, pad, swap, colors: { tank: 0xrrggbb, ... }, shapes: { frontWheel: 'five', ... } }, only the colours and shapes that were chosen: colours by the name of a part, shapes by the piece of livery.js SHAPES. swing: the camera goes to the side in wheelies and stoppies. volume: 0 to 100. graphics: 'auto' or a profile of quality.js. values: inputs and state of the bike on the screen. */
export function clean(raw) {
  const { name = FIRST.name, number = FIRST.number } = raw ?? {}, colors = Object.entries(raw?.colors ?? {}).filter(([, c]) => Number.isInteger(c) && c >= 0 && c <= 0xffffff);
  return { name: cleanName(name), number: cleanNumber(number), swing: raw?.swing !== false, ghost: raw?.ghost !== false, rumble: raw?.rumble !== false, volume: Number.isInteger(raw?.volume) && raw.volume >= 0 && raw.volume <= 100 ? raw.volume : 100, graphics: Object.hasOwn(PROFILES, raw?.graphics) ? raw.graphics : 'auto', values: raw?.values === true, keys: cleanKeys(raw?.keys), pad: cleanPad(raw?.pad), swap: raw?.swap === true, colors: Object.fromEntries([...colors.flatMap(([key, c]) => (Object.hasOwn(OLD, key) ? OLD[key].map((part) => [part, c]) : [])), ...colors.filter(([key]) => PARTS.includes(key))]), shapes: Object.fromEntries(Object.entries(raw?.shapes ?? {}).filter(([piece, shape]) => Object.hasOwn(PIECES, piece) && Object.hasOwn(PIECES[piece][2], shape))) };
}

/** Dresses the bike and the rider; they show it once they are built again. Returns whether anything is different now. */
export function wear({ name, number, colors, shapes }) {
  const before = JSON.stringify(LIVERY);
  Object.assign(LIVERY, { name, number, paint: colors, shape: shapes });
  return JSON.stringify(LIVERY) !== before;
}

// A browser may refuse to store anything, for a page opened from a file or in a private window: the choice then lasts until the page closes.
export function load() { try { return clean(JSON.parse(localStorage.getItem(STORE))); } catch { return clean(); } }
export function save(settings) { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch {} }
