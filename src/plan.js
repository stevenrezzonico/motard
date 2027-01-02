// The lot from above for the map editor: every thing of a map as an outline to draw and to click on. Up is the way the start looks at yaw 0, +z, and +x lies to the left, as for a rider who looks that way.
import { curve } from './builder.js';
import { css } from './livery.js';
import { AIRFIELD } from './airfield.js';
import { LOT } from './map.js';
import { BUILD, DECK, along, frame, outline, ramp, spread } from './pieces.js';
import { whole } from './edit.js';

const { PI, abs, ceil, cos, floor, hypot, max, min, sin } = Math, TAU = 2 * PI;
const GROUND = { asphalt: '#5b5e62', grass: '#566b3c', dirt: '#8d6c49' }, CONCRETE = '#b4b3ac', STEEL = '#7d858c', WHITE = '#e4e1d8', ORANGE = '#d9742f', DARK = '#1d1f22';
const DECKS = { slab: CONCRETE, wood: '#bd9561', film: '#70503c' }, PAINTED = { plain: CONCRETE, red: '#b03b2c', white: WHITE, orange: ORANGE };

// ---- outlines: closed rings of places [x, z] ----
const box = (o, back, ahead, half) => { const at = frame(o); return [at(back, half), at(ahead, half), at(ahead, -half), at(back, -half)]; };
const oval = ({ x, z, yaw = 0 }, across, ahead = across) => { const at = frame({ x, z, yaw }); return Array.from({ length: 48 }, (_, i) => at(ahead * cos(i * TAU / 48), across * sin(i * TAU / 48))); };
function hull(points) {
  const all = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) < 1e-6) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(all), ...half(all.toReversed())];
}
/** A piece of pieces.js from above: what it covers. */
function cover(p) {
  if (!p.out) { const all = []; spread(p, (x, z) => all.push([x, z])); return hull(all); }
  let low = Infinity, high = -Infinity;
  for (const part of p.prims) for (let i = 0; i <= 12; i++) { const { u } = along(part, part.l * i / 12); low = min(low, u); high = max(high, u); }
  const n = max(4, ceil(p.width / 2)), edge = (u, back) => Array.from({ length: n + 1 }, (_, i) => { const a = p.yaw + (back ? 1 : -1) * p.width / p.r * (0.5 - i / n), r = p.r + p.out * u; return [p.x + r * sin(a), p.z + r * cos(a)]; });
  return [...edge(low), ...edge(high, true)];
}

// ---- how each type looks: faces [ring, color], bands [places, width, color, closed] and arrows [x, z, yaw, metres], from below to above ----
const up = ({ x, z, yaw }, length) => { const [ax, az] = frame({ x, z, yaw })(length * 0.3, 0); return [[ax, az, yaw, min(length * 0.5, 4)]]; };
const built = (color, more) => (o) => { const { pieces } = BUILD[o.type](o); return { faces: pieces.map((p) => [cover(p), color(o)]), ...more?.(o) }; };
const hole = (floor, rim = CONCRETE) => (o) => { const { hole: h } = BUILD[o.type](o); return { faces: [[outline(h, DECK[h.name]), rim], [outline(h), floor]], arrows: o.type === 'bowl' ? [] : up(o, 8) }; };
const low = (color, deep) => (o) => ({ faces: [[box(o, -(o.depth ?? deep) / 2, (o.depth ?? deep) / 2, o.width / 2), color]] });
/** What lies on the ground and is only painted there: one sees through it. */
const marked = (ring, more) => ({ faces: [[ring, 'rgba(255, 255, 255, .07)']], bands: [[ring, 0.3, WHITE, true]], ...more });
const LOOKS = {
  area: ({ size: [w, l], ...o }) => ({ faces: [[box(o, -l / 2, l / 2, w / 2), GROUND[o.ground]]] }),
  track({ line, points, width }) {
    const all = line ?? points.map(([x, z]) => ({ x, z })), at = (p) => [p.x, p.z], dirt = [];
    all.forEach((p, i) => { if (!p.dirt) return; if (!all.at(i - 1).dirt || !dirt.length) dirt.push([]); dirt.at(-1).push(at(p), at(all[(i + 1) % all.length])); });
    return { bands: [[all.map(at), width + 0.8, WHITE, true], [all.map(at), width, GROUND.asphalt, true], ...dirt.map((run) => [run, width + 1, GROUND.dirt])] };
  },
  hill: ({ size: [w, l], ...o }) => ({ faces: [1, 0.68, 0.36].map((k) => [oval(o, w / 2 * k, l / 2 * k), 'rgba(196, 190, 120, .2)']) }),
  mound(o) { const { prims, length } = ramp(o), side = max(...prims.map((p) => p.y1)) * 1.25; return { faces: [[box(o, 0, length, o.width / 2 + side), '#7a5c3c'], [box(o, 0, length, o.width / 2), '#9b7850']], arrows: up(o, length) }; },
  grid: (o) => marked(box(o, -29, 1, o.width / 2), { arrows: [[o.x, o.z, o.yaw, 3]] }),
  strip: (o) => marked(box(o, 0, o.length + 6 + o.box, o.width / 2), { arrows: up(o, 12) }),
  circles({ x, z, yaw, radii: [a, b], cones, gates }) {
    const at = frame({ x, z, yaw }), on = (r, i, n) => [oval({ x: at(r * cos(i * TAU / n), r * sin(i * TAU / n))[0], z: at(r * cos(i * TAU / n), r * sin(i * TAU / n))[1] }, 0.25), ORANGE], of = (n, ...radii) => Array.from({ length: n }, (_, i) => radii.map((r) => on(r, i, n))).flat();
    return { faces: [...of(cones, (a + b) / 2), ...of(gates, a + 2.5, b - 2.5)], bands: [a, b].map((r) => [oval({ x, z }, r), 0.3, ORANGE, true]) };
  },
  lane: (o) => marked(box(o, -17.5, 0, o.width / 2), { arrows: [[o.x, o.z, o.yaw, 3]], words: o.text && [o.text, ...frame(o)(-9, 0), o.yaw, 1.5, WHITE] }),
  bowl: hole('#9a9a93'), pool: hole('#7f9fb0'), pit: hole('#101113', '#8b8a84'),
  ramp(o) { const { prims, length } = ramp(o), at = frame(o); return { faces: [[box(o, 0, length, o.width / 2), o.look.deck.color === null ? DECKS[o.look.deck.surface] : css(o.look.deck.color)]], bands: prims.slice(0, -1).map((p) => [[at(p.u1, o.width / 2), at(p.u1, -o.width / 2)], 0.12, 'rgba(0, 0, 0, .5)']), arrows: up(o, length) }; },
  bank: built(() => CONCRETE, (o) => ({ arrows: o.radius ? [] : up(o, 5) })), wall: built(() => '#a09f98', (o) => ({ arrows: up(o, 7) })),
  board: built((o) => css(o.color), (o) => ({ arrows: up(o, 5) })), loop: built((o) => css(o.color), (o) => ({ arrows: [[o.x, o.z, o.yaw, 3]] })),
  corkscrew: built((o) => css(o.color), (o) => ({ arrows: up(o, 20) })), pipe: built(() => STEEL),
  log: low('#7b5a3a', 0.4), kerb: low(WHITE), sleepers: low('#6a4a30'), tyres: low(DARK, 0.62),
  barrier: (o) => ({ faces: [[box(o, -1.5, 1.5, 0.3), PAINTED[o.paint]]] }),
  stack: (o) => ({ faces: [[oval(o, 0.31), DARK]] }), cone: (o) => ({ faces: [[oval(o, 0.25), ORANGE]] }), post: (o) => ({ faces: [[oval(o, 0.31), css(o.color)]] }),
  container(o) { const half = o.size === 'long' ? 6.1 : 3.05; return { faces: [[box(o, -half, half, 1.22), css(o.color)]], bands: [-0.5, 0.5].map((k) => { const at = frame(o); return [[at(-half, k), at(half, k)], 0.08, 'rgba(0, 0, 0, .25)']; }), words: o.text && [o.text, o.x, o.z, o.yaw + PI / 2, 1, WHITE] }; },
  hangar: ({ size: [w, l], color, text, ...o }) => ({ faces: [[box(o, -l / 2, l / 2, w / 2), css(color)]], bands: [[[frame(o)(-l / 2, 0), frame(o)(l / 2, 0)], 0.2, 'rgba(0, 0, 0, .25)']], arrows: up(o, 12), words: text && [text, o.x, o.z, o.yaw, 3, WHITE] }),
  block: ({ size: [w, l], ...o }) => ({ faces: [[box(o, -l / 2, l / 2, w / 2), CONCRETE]] }),
  // paint
  line: ({ from, to, width, color }) => ({ bands: [[[from, to], width, css(color)]] }),
  curve: ({ points, width, color }) => { const n = 8 * points.length; return { bands: [[Array.from({ length: n + 1 }, (_, i) => curve(points, i / n)), width, css(color)]] }; },
  word: (o) => ({ faces: [[box(o, -o.size / 2, o.size / 2, o.text.length * 0.43 * o.size), 'rgba(0, 0, 0, 0)']], words: [o.text, o.x, o.z, o.yaw, o.size, css(o.color)] }),
  arrow(o) { const at = frame(o); return { faces: [[[at(0, 0), at(-1.35, 0.4), at(-1.35, -0.4)], css(o.color)]], bands: [[[at(-4, 0), at(-1.2, 0)], 0.15, css(o.color)]] }; },
  box: ({ size: [w, l], width, color, ...o }) => ({ bands: [[box(o, -l / 2, l / 2, w / 2), width, css(color), true]] }),
  crosses(o) { const at = frame(o), [w, l] = o.count, r = 0.36; return { bands: Array.from({ length: w * l }, (_, i) => at((i % l) * o.step, Math.floor(i / l) * o.step)).flatMap(([x, z]) => [[[[x - r, z], [x + r, z]], 0.1, WHITE], [[[x, z - r], [x, z + r]], 0.1, WHITE]]) }; },
  doughnuts: (o) => ({ bands: [1.2, 1.9, 2.5].slice(0, o.count).map((r) => [oval(o, r), 0.14, DARK, true]) }),
};
for (const type of ['tower', 'plane', 'windsock']) LOOKS[type] = (o) => ({ faces: AIRFIELD[type](o).map(([u, v, halfU, halfV]) => { const [x, z] = frame(o)(u, v); return [box({ ...o, x, z }, -halfU, halfU, halfV), type === 'tower' ? CONCRETE : type === 'plane' ? WHITE : ORANGE]; }), arrows: type === 'plane' ? up(o, 10) : [] });
const ORDER = ['area', 'track', 'hill', 'mound', 'grid', 'strip', 'circles', 'lane', 'paint', 'puddle', 'bowl', 'pool', 'pit']; // from below; all others stand on top of these

/** All that can be seen and clicked on a map of readMap(), from below to above: { where: in the file, whole: what moves with it while the group `inside` is open, stands: there is no room for another, faces, bands, arrows, words, far: half its size, x, z: its middle }. */
export function figures(map, inside) {
  const all = [...map.objects.map((o) => [o.type, o]), ...map.paint.map((o) => ['paint', o]), ...map.puddles.map(([x, z, r], i) => ['puddle', { where: `puddles[${i}]`, x, z, r }])].map(([kind, o]) => {
    const { faces = [], bands = [], arrows = [], words } = kind === 'puddle' ? { faces: [[oval(o, o.r), 'rgba(96, 140, 170, .55)']] } : LOOKS[o.type](o);
    return { where: o.where, whole: whole(o.where, inside), rank: ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length, stands: !ORDER.includes(kind) || ORDER.indexOf(kind) > ORDER.indexOf('paint'), faces, bands, arrows, words };
  });
  const { x, z, yaw } = map.start, at = frame(map.start);
  all.push({ where: 'start', whole: 'start', rank: ORDER.length + 1, stands: true, faces: [[[at(1.5, 0), at(0.6, 0.7), at(-1.5, 0.45), at(-1.5, -0.45), at(0.6, -0.7)], '#ff6a2b']], bands: [], arrows: [[x, z, yaw, 2]] });
  return all.filter((f) => {
    const places = [...f.faces, ...f.bands].flatMap(([ring]) => ring), [x0, x1, z0, z1] = places.reduce(([a, b, c, d], [px, pz]) => [min(a, px), max(b, px), min(c, pz), max(d, pz)], [Infinity, -Infinity, Infinity, -Infinity]);
    Object.assign(f, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, far: hypot(x1 - x0, z1 - z0) / 2 });
    return places.every(([px, pz]) => Number.isFinite(px + pz));
  }).sort((a, b) => a.rank - b.rank);
}

// ---- what is under the pointer ----
const inRing = (ring, x, z) => { let odd = false; ring.forEach(([px, pz], i) => { const [qx, qz] = ring.at(i - 1); if (pz > z !== qz > z && x < (qx - px) * (z - pz) / (qz - pz) + px) odd = !odd; }); return odd; };
function near(points, closed, x, z) {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < points.length; i++) {
    const [ax, az] = points.at(i - 1), [bx, bz] = points[i], dx = bx - ax, dz = bz - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = min(best, hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
/** Whether a figure is at a place of the lot. reach: how many metres one may miss a small or a thin one by. */
export const touches = (f, x, z, reach) => hypot(x - f.x, z - f.z) < f.far + 1 + reach
  && (f.faces.some(([ring]) => inRing(ring, x, z) || (f.far < 3 * reach && near(ring, true, x, z) < reach)) || f.bands.some(([points, width, , closed]) => near(points, closed, x, z) < max(width / 2, reach)));
/** The topmost one there, or undefined. */
export const pick = (all, x, z, reach) => all.findLast((f) => touches(f, x, z, reach));

/** The picture. view: { x, z: the place in its middle, k: pixels a metre, left: pixels that something else covers }. */
export function createPlan(canvas) {
  let lot = LOT; // half the size of the one in the picture
  const view = { x: 0, z: 0, k: 3, left: 0 };
  let ctx;
  const least = () => 240 / lot, middle = () => [(canvas.clientWidth + view.left) / 2, canvas.clientHeight / 2];
  const at = (px, py) => { const [mx, my] = middle(); return [view.x - (px - mx) / view.k, view.z - (py - my) / view.k]; };
  const trace = (points, closed) => { ctx.beginPath(); for (const [x, z] of points) ctx.lineTo(x, z); if (closed) ctx.closePath(); };
  function write([text, x, z, yaw, size, color]) { ctx.save(); ctx.translate(x, z); ctx.rotate(PI - yaw); ctx.scale(size / 72, size / 72); ctx.fillStyle = color; ctx.fillText(text, 0, 0); ctx.restore(); }
  function paint(f, { chosen, over, wrong }) {
    const px = 1 / view.k, mine = f.whole === chosen, bad = wrong.has(f.whole);
    for (const [points, width, color, closed] of f.bands) { trace(points, closed); ctx.strokeStyle = color; ctx.lineWidth = max(width, px); ctx.stroke(); }
    for (const [ring, color] of f.faces) { trace(ring, true); ctx.fillStyle = color; ctx.fill(); }
    if (f.words) write(f.words);
    ctx.strokeStyle = 'rgba(20, 22, 25, .75)'; ctx.lineWidth = max(0.25, 1.5 * px);
    for (const [x, z, yaw, size] of f.arrows) { const to = frame({ x, z, yaw }), s = max(size, 9 * px); trace([to(s * 0.6, s * 0.35), to(s, 0), to(s * 0.6, -s * 0.35)]); ctx.stroke(); trace([to(0, 0), to(s, 0)]); ctx.stroke(); }
    if (!mine && !bad && f.whole !== over) return;
    if (f.far * view.k < 10) { ctx.beginPath(); ctx.arc(f.x, f.z, 12 * px, 0, TAU); ctx.strokeStyle = bad ? '#ff2d2d' : '#fff'; ctx.lineWidth = 2 * px; ctx.stroke(); } // or one would not find a cone
    for (const [color, wide] of [...(bad ? [['#ff2d2d', 4]] : []), ...(mine || f.whole === over ? [['#fff', mine ? 2 : 1]] : [])]) {
      ctx.strokeStyle = color; ctx.lineWidth = wide * px;
      for (const [points, , , closed] of f.bands) { trace(points, closed); ctx.stroke(); }
      for (const [ring] of f.faces) { trace(ring, true); ctx.stroke(); }
    }
    if (bad) { ctx.fillStyle = 'rgba(255, 45, 45, .35)'; for (const [ring] of f.faces) { trace(ring, true); ctx.fill(); } }
  }
  return {
    view, at,
    /** Zooms by a factor about a point of the page. */
    zoom(by, px, py) { const [x, z] = at(px, py); view.k = max(least(), min(60, view.k * by)); const [nx, nz] = at(px, py); view.x += x - nx; view.z += z - nz; },
    pan(dx, dy) { view.x = max(-lot, min(lot, view.x + dx / view.k)); view.z = max(-lot, min(lot, view.z + dy / view.k)); },
    /** Brings a figure into the picture. */
    show({ x, z }) { const [px, py] = [middle()[0] - (x - view.x) * view.k, middle()[1] - (z - view.z) * view.k]; if (px < view.left + 20 || px > canvas.clientWidth - 20 || py < 20 || py > canvas.clientHeight - 20) { view.x = x; view.z = z; } },
    /** Which of the places of a thing is under the pointer: { k, mid: true for a new one behind it }, or undefined. */
    grip({ spots, mids }, px, py) {
      const [mx, my] = middle(), near = (reach) => ([x, z]) => hypot(mx - (x - view.x) * view.k - px, my - (z - view.z) * view.k - py) < reach, k = spots.findIndex(near(10));
      if (k >= 0) return { k };
      const mid = mids.findIndex(near(8)); return mid < 0 ? undefined : { k: mid, mid: true };
    },
    /** The whole lot. */
    fit(half = lot) { lot = half; view.x = view.z = 0; view.k = max(least(), min((canvas.clientWidth - view.left) / (2 * lot + 20), canvas.clientHeight / (2 * lot + 20))); },
    /** state: { figures, lot: half its size, ground, fence, chosen, over: under the pointer, wrong: a Set of what stands wrong, shift: [x, z] the chosen one is pulled by, inside: an open group, spots, mids: places [x, z] of the chosen one that can be pulled, and between them, spot: the number of the chosen one }. */
    draw(state) {
      if (state.lot !== lot) this.fit(state.lot);
      const { clientWidth: w, clientHeight: h } = canvas, d = devicePixelRatio || 1, { k, x, z } = view, [mx, my] = middle(), px = 1 / k;
      if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
      ctx ??= canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#23282a'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(-k * d, 0, 0, -k * d, (mx + x * k) * d, (my + z * k) * d); // half a turn: nothing is mirrored
      ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '600 92px Bahnschrift, "Roboto Condensed", sans-serif'; // its capitals are 72 px high
      ctx.fillStyle = GROUND[state.ground]; ctx.fillRect(-lot, -lot, 2 * lot, 2 * lot);
      for (const [step, color] of [[10, 'rgba(255, 255, 255, .06)'], [50, 'rgba(255, 255, 255, .13)']]) for (let v = -floor((lot - 1) / step) * step; v < lot; v += step) { ctx.fillStyle = color; ctx.fillRect(v - px / 2, -lot, px, 2 * lot); ctx.fillRect(-lot, v - px / 2, 2 * lot, px); }
      ctx.strokeStyle = CONCRETE; ctx.lineWidth = max(1, 3 * px); ctx.strokeRect(-lot, -lot, 2 * lot, 2 * lot);
      for (const { side, from, to } of state.fence) { const e = side === 'north' || side === 'east' ? lot : -lot, along = side === 'north' || side === 'south'; trace(along ? [[from, e], [to, e]] : [[e, from], [e, to]]); ctx.strokeStyle = PAINTED.red; ctx.stroke(); ctx.setLineDash([3, 3]); ctx.strokeStyle = WHITE; ctx.stroke(); ctx.setLineDash([]); }
      const pulled = state.shift && (abs(state.shift[0]) || abs(state.shift[1])), last = [];
      for (const f of state.figures) if (f.whole === state.chosen) last.push(f); else { ctx.globalAlpha = state.inside && !f.where.startsWith(`${state.inside}.`) ? 0.3 : 1; paint(f, state); }
      ctx.globalAlpha = 1;
      if (pulled) { ctx.save(); ctx.translate(...state.shift); }
      for (const f of last) paint(f, state);
      if (pulled) ctx.restore(); else for (const [places, size] of [[state.mids, 4], [state.spots, 6]]) places.forEach(([x, z], i) => { ctx.beginPath(); ctx.arc(x, z, size * px, 0, TAU); ctx.fillStyle = size > 4 && i === state.spot ? ORANGE : size > 4 ? '#fff' : '#9aa0a6'; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 1.5 * px; ctx.stroke(); });
      const metres = k > 12 ? 5 : k > 5 ? 10 : 50, long = metres * k; // the scale
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(w - 24 - long, h - 26, long, 2); ctx.font = '14px Bahnschrift, "Roboto Condensed", sans-serif'; ctx.textAlign = 'right'; ctx.fillText(`${metres} m`, w - 24, h - 38);
    },
  };
}
