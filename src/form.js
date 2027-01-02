// Values as controls, one line each, made from the tables of map.js, which know what each may be. Whatever one enters is checked there when it gets into the map; what is refused goes back to what it was.
import { css } from './livery.js';
import { materials } from './map.js';

/** What a value is called; a list: the two of a pair after it. 'type.key' goes before 'key'. */
const LABELS = {
  name: 'Name', author: 'Made by', at: ['Place (m)', 'to the left', 'ahead'], yaw: 'Turned (°)', width: 'Width (m)', radius: 'Radius (m)', 2: 'Radius (m)', angle: 'Goes round (°)', color: 'Colour', stripes: 'Stripes', upright: 'Straight up (m)', length: 'Length (m)', height: 'Height (m)', depth: 'Depth (m)',
  deep: 'Deep end (m)', shallow: 'Shallow end (m)', size: ['Width, length (m)', 'width', 'length'], 'container.size': 'Size', 'word.size': 'Letters (m)', 'map.size': 'Lot (m a side)', 'plane.size': 'Size', paint: 'Colour', floor: 'Stands on', text: 'Words', banks: 'Banks (m)', 'strip.box': 'Box behind it (m)', radii: ['Inner, outer (m)', 'inner', 'outer'], cones: 'Cones', gates: 'Pairs of cones',
  ground: 'Ground', marks: 'Marks', look: 'Look', deck: 'Surface', surface: 'Made of', body: 'Carried by', boards: ['Boards', 'one', 'the other'], number: 'Number', wheels: 'Wheels', ruler: 'Height on its side', from: ['From (m)', 'to the left', 'ahead'], to: ['To (m)', 'to the left', 'ahead'], renewed: 'Painted twice', fresh: 'Fresh',
  'repeat.count': 'How many in a row', 'repeat.step': ['Next one (m)', 'to the left', 'ahead'], 'repeat.turn': 'Each turned (°)', 'line.width': 'Thick (m)', 'curve.width': 'Thick (m)', 'box.width': 'Thick (m)', 'crosses.count': ['How many', 'to the left', 'ahead'], 'doughnuts.count': 'Rings', step: 'Apart (m)', share: 'Still there', side: 'Side',
};
const WORDS = { north: 'top', east: 'left', south: 'bottom', west: 'right', 'run-up': 'lane in front', landing: 'none', scale: 'metres on top', stoppie: 'metres on the way down', cast: 'concrete', pad: 'low steel edge', plain: 'plain', '': 'usual' }; // north is up on the plan, and east to the left
const HIDDEN = ['type', 'repeat', 'items', 'points', 'dirt', 'shape'], LAST = ['name', 'at', 'yaw'], said = (word) => { const text = WORDS[word] ?? `${word}`; return text[0].toUpperCase() + text.slice(1); };
export const make = (tag, own, ...kids) => { const el = Object.assign(document.createElement(tag), own); el.append(...kids); return el; };

/** Shows values in `home`. change(key, value): one was entered; undefined: it may be what it usually is. */
export function createForm(home, change) {
  let it, raw, sign, shows;
  /** is: of a check in map.js. get(): the value of the file, or undefined; set(value). both: what the two of a pair are. Returns the elements of a control. */
  function control(is, usual, label, get, set, both = ['first', 'second']) {
    const now = () => get() ?? usual, known = (el, event, read, show) => { el.ariaLabel = label; el.addEventListener('change', () => set(read())); shows.push(() => show(now())); return el; };
    if (is.number) {
      const [low, high] = is.number, slides = low === 0 && high === 1, el = make('input', { type: slides ? 'range' : 'number', min: low, max: high, step: is.step ?? (slides ? 0.05 : high < 1 ? 0.01 : high <= 15 ? 0.1 : 0.5) });
      return [known(el, 'change', () => (el.value === '' ? undefined : +el.value), (v) => { el.value = v ?? ''; })];
    }
    if (is.tick) { const el = make('input', { type: 'checkbox' }); return [known(el, 'change', () => el.checked, (v) => { el.checked = v; })]; }
    if (is.text) { const el = make('input', { type: 'text', maxLength: is.text, autocomplete: 'off', spellcheck: false, className: is.painted ? '' : 'plain' }); return [known(el, 'change', () => el.value.trim(), (v) => { el.value = v; })]; }
    if (is.pair) return is.pair.flatMap((one, i) => control(one, undefined, `${label}: ${both[i]}`, () => now()?.[i], (v) => set(now().map((w, k) => (k === i ? v : w)))));
    const each = is.turn ?? is.range;
    if (each) { // one value, or several; the copies in a row take them in turn
      const all = get(), some = Array.isArray(all), press = (textContent, title, next) => { const b = make('button', { type: 'button', className: 'small', textContent, title, ariaLabel: title }); b.addEventListener('click', () => set(next([now()].flat()))); return b; };
      return [...(some ? all.flatMap((_, i) => control(each, undefined, `${label} ${i + 1}`, () => get()[i], (v) => set(get().map((w, k) => (k === i ? v : w))))) : control(each, usual, label, get, set)),
        ...(is.turn && some ? [press('−', `${label}: one less`, (v) => (v.length > 2 ? v.slice(0, -1) : v[0]))] : []), ...(is.turn && it.repeat ? [press('+', `${label}: one more, in turn`, (v) => [...v, v.at(-1)])] : [])];
    }
    const list = (names, more = []) => make('select', {}, ...[...names.map((name) => [name, said(name)]), ...more].map(([value, textContent]) => make('option', { value, textContent })));
    if (is.color) { // one of the names, or any other
      const free = make('input', { type: 'color' }), names = [...(usual === null ? [''] : []), ...Object.keys(is.color)], hex = (v) => (v === null ? '#808080' : is.color[v] === undefined ? v : css(is.color[v]));
      known(free, 'change', () => free.value, (v) => { free.value = hex(v); });
      if (!names.length) return [free];
      const el = list(names, [['own', 'Another']]);
      return [known(el, 'change', () => (el.value === 'own' ? hex(now()) : el.value || undefined), (v) => { el.value = v === null ? '' : names.includes(v) ? v : 'own'; free.hidden = v === null; }), free];
    }
    const el = list(is.from ? materials(raw) : [...(usual === null ? [''] : []), ...is.names]);
    return [known(el, 'change', () => is.names?.find((name) => `${name}` === el.value) ?? (el.value || undefined), (v) => { el.value = v ?? ''; })];
  }
  function lines(table, type, get, set) {
    return Object.entries(table).sort(([a], [b]) => LAST.indexOf(a) - LAST.indexOf(b)).flatMap(([key, [{ is }, usual]]) => {
      if (HIDDEN.includes(key) || (usual === null && is.number && get(key) === undefined)) return []; // a bank is either straight or round
      const named = LABELS[`${type}.${key}`] ?? LABELS[key] ?? key, [label, ...both] = [named].flat();
      if (is.table) return make('details', {}, make('summary', { textContent: label }), make('div', {}, ...lines(is.table, type, (k) => get(key)?.[k], (k, v) => { const next = { ...get(key), [k]: v }; if (v === undefined) delete next[k]; set(key, next); })));
      return make('div', { className: 'line' }, make('span', { textContent: label }), ...control(is, usual, label, () => get(key), (v) => set(key, v), both.length ? both : undefined));
    });
  }
  return {
    /** table: fieldsOf() a thing or one of FIELDS; values: the thing; map: the whole file; about: which thing it is; type: which labels it gets. */
    show(table, values, map, about, type = values.type) {
      it = values; raw = map;
      const next = JSON.stringify([about, materials(raw), !!it.repeat, Object.entries(table).map(([key, [{ is }, usual]]) => (is?.turn || is?.range ? [it[key]].flat().length : usual === null && !!is?.number && it[key] === undefined))]);
      if (next !== sign) {
        const at = document.activeElement?.ariaLabel, held = at && home.contains(document.activeElement);
        sign = next; shows = []; home.replaceChildren(...lines(table, type, (key) => it[key], change));
        if (held) home.querySelector(`[aria-label="${CSS.escape(at)}"]`)?.focus();
      }
      for (const show of shows) show();
    },
  };
}
