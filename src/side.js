// The side view of a ramp, a wall, a board or a jump of earth in the map editor: a drawing whose corners one pulls, and the numbers of each of its parts below it.
import { fit, joints } from './edit.js';
import { make } from './form.js';
import { along, profile } from './pieces.js';

const KINDS = { bend: ['Bend', ['radius', 'm'], ['angle', '°']], straight: ['Straight', ['length', 'm']], flat: ['Level', ['length', 'm']], down: ['Down', ['length', 'm']], to: ['Up to', ['forward', 'm'], ['height', 'm up']] };
const kindOf = (part) => Object.keys(KINDS).find((kind) => part[kind] !== undefined), values = (part) => (part.bend ? [part.bend, part.angle] : [Object.values(part)[0]].flat());
const made = (kind, [v, w]) => (kind === 'bend' ? { bend: v, angle: w } : { [kind]: kind === 'to' ? [v, w] : v });
const W = 322, H = 130, EDGE = 14, REACH = 12; // px; REACH: how near to a corner one has to be

/** change(shape): another one is wanted. */
export function createSide(home, change) {
  const canvas = make('canvas', { width: 2 * W, height: 2 * H, className: 'side' }), size = make('p', {}), rows = make('div', {}), add = make('button', { type: 'button', textContent: 'Add a part' });
  let shape = [], held = null, view, sign, shows = [];
  home.append(canvas, size, rows, add);
  const outline = (of) => profile(of).flatMap((p) => Array.from({ length: p.R ? 17 : 2 }, (_, i) => { const { u, y } = along(p, p.l * i / (p.R ? 16 : 1)); return [u, y]; }));
  /** Everything fits in, as wide as it is high. */
  function measure() {
    const all = outline(shape), u = all.map((p) => p[0]), y = all.map((p) => p[1]), low = Math.min(0, ...u), long = Math.max(...u) - low, high = Math.max(0.5, ...y);
    view = { low, k: Math.min((W - 2 * EDGE) / long, (H - 2 * EDGE) / high) };
    size.textContent = `${long.toFixed(1)} m long, ${high.toFixed(1)} m high. Pull its corners, or enter numbers.`;
  }
  const at = ([u, y]) => [EDGE + (u - view.low) * view.k, H - EDGE - y * view.k];
  function draw() {
    const c = canvas.getContext?.('2d'), all = outline(shape).map(at), ground = H - EDGE;
    if (!c) return;
    c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H);
    c.beginPath(); c.moveTo(all[0][0], ground); for (const p of all) c.lineTo(...p); c.lineTo(all.at(-1)[0], ground); c.fillStyle = 'rgba(255, 255, 255, .14)'; c.fill();
    c.fillStyle = 'rgba(255, 255, 255, .3)'; c.fillRect(0, ground, W, 1);
    c.beginPath(); for (const p of all) c.lineTo(...p); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    for (const [i, j] of joints(shape).entries()) if (i) { c.beginPath(); c.arc(...at([j.u, j.y]), 5, 0, 7); c.fillStyle = held?.i === i - 1 ? '#ff6a2b' : '#fff'; c.fill(); }
  }
  const put = (i, ...parts) => shape.toSpliced(i, 1, ...parts);
  function list() {
    shows = [];
    rows.replaceChildren(...shape.map((part, i) => {
      const kind = kindOf(part), pick = make('select', { ariaLabel: `Part ${i + 1}` }, ...Object.entries(KINDS).map(([value, [textContent]]) => make('option', { value, textContent }))), away = make('button', { type: 'button', textContent: '×', ariaLabel: `Delete part ${i + 1}`, className: 'small' });
      pick.addEventListener('change', () => { const all = joints(shape), { u, y } = all[i + 1]; change(put(i, fit(pick.value, all[i], u, y))); });
      away.addEventListener('click', () => change(put(i)));
      shows.push(() => { pick.value = kind; });
      return make('div', { className: 'line' }, pick, ...KINDS[kind].slice(1).flatMap(([name, unit], k) => {
        const el = make('input', { type: 'number', step: unit === '°' ? 1 : 0.1, ariaLabel: `Part ${i + 1}: ${name}` });
        el.addEventListener('change', () => change(put(i, made(kind, values(shape[i]).map((v, n) => (n === k ? +el.value : v))))));
        shows.push(() => { el.value = values(shape[i])[k]; });
        return [el, make('small', { textContent: unit })];
      }), away);
    }));
  }
  add.addEventListener('click', () => { const ends = shape.length > 1 && joints(shape).at(-1).y < 0.03; change(shape.toSpliced(ends ? -1 : shape.length, 0, { flat: 3 })); }); // before the way down, or it would lie on the ground
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = place(e), far = joints(shape).slice(1).map((j) => { const [px, py] = at([j.u, j.y]); return Math.hypot(px - x, py - y); }), i = far.indexOf(Math.min(...far));
    if (far[i] < REACH) { held = { i, was: shape }; canvas.setPointerCapture(e.pointerId); draw(); }
  });
  canvas.addEventListener('pointermove', (e) => { if (!held) return; const [x, y] = place(e), { i } = held; shape = put(i, fit(kindOf(shape[i]), joints(shape)[i], (x - EDGE) / view.k + view.low, (H - EDGE - y) / view.k)); for (const show of shows) show(); draw(); });
  const release = (wanted) => { if (!held) return; const next = shape; shape = held.was; held = null; if (wanted && JSON.stringify(next) !== JSON.stringify(shape)) change(next); else draw(); };
  canvas.addEventListener('pointerup', () => release(true)); canvas.addEventListener('pointercancel', () => release(false));
  return {
    show(next) { shape = next; const now = shape.map(kindOf).join(); if (now !== sign) { sign = now; list(); } for (const show of shows) show(); measure(); draw(); },
  };
}
