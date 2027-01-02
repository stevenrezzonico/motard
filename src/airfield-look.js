// The look of what stands on an airfield: planes, hangars, control towers and windsocks. Their solid boxes are in airfield.js; each is built here with its nose or its doors along +z, and +x to its left.
import { Ry, Rz, Tr, TAU, blend, circle, clamp, dim, mix, mm, steps } from './builder.js';
import { TOWER } from './airfield.js';
import { mat } from './look.js';
import { MAP } from './map.js';
import { letters } from './rider-skin.js';

const { PI, abs, cos, max, min, pow, sign, sin } = Math;
const WHITE = 0xe9ebec, BELLY = 0xa9afb4, DARK = 0x20252b, PANE = 0x18222b, STEEL = 0x9aa2a8, TYRE = 0x1a1a1b, ORANGE = 0xd0602a;

/** Bodies as rows from the tail to the nose: [metres ahead, height of the middle, half the width, half the height]. square: 1 for round ones, less the more they are a box. */
const JET = { square: 1, rows: [[-18, 5.15, 0.2, 0.3], [-16.5, 4.98, 0.62, 0.72], [-13.5, 4.62, 1.25, 1.35], [-10, 4.22, 1.78, 1.84], [-7, 4, 1.97, 2], [-3, 3.97, 1.98, 2.03], [10, 3.97, 1.98, 2.03], [13, 3.95, 1.92, 1.96], [15, 3.84, 1.65, 1.68], [16.6, 3.62, 1.16, 1.14], [17.6, 3.42, 0.62, 0.6], [18, 3.32, 0.05, 0.05]] };
const LIGHT = { square: 0.72, rows: [[-5.6, 1.5, 0.05, 0.16], [-4.2, 1.44, 0.16, 0.24], [-2.2, 1.44, 0.34, 0.42], [-0.9, 1.5, 0.5, 0.64], [0.2, 1.5, 0.55, 0.72], [1.3, 1.46, 0.55, 0.7], [1.75, 1.3, 0.53, 0.54], [2.3, 1.2, 0.5, 0.42], [2.7, 1.17, 0.4, 0.34], [2.85, 1.17, 0.16, 0.16]] };

export function addAirfield(g, { fine }) {
  const use = (surface, color) => g.set(mat(surface, color));
  const box = (surface, color, [x0, x1], [y0, y1], [z0, z1]) => use(surface, color).in(Tr(0, 0, (z0 + z1) / 2), () => g.ext([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z1 - z0));
  const wheel = (x, r, z, wide) => use('rubber', TYRE).in(mm(Tr(x - wide / 2, r, z), Ry(PI / 2)), () => { g.lathe([[r * 0.55, 0], [r * 0.92, 0], [r, wide * 0.2], [r, wide * 0.8], [r * 0.92, wide], [r * 0.55, wide]], fine ? 18 : 9); use('metal', STEEL).lathe([[0, wide * 0.1], [r * 0.56, wide * 0.1]], 9); g.lathe([[r * 0.56, wide * 0.9], [0, wide * 0.9]], 9); });

  // ---- planes ----
  /** The place on a body `u` metres ahead at angle a, 0 on its left and a quarter turn on top, `out` metres off it. */
  function on({ rows, square }, u, a, out = 0) {
    const i = clamp(rows.findIndex((row) => row[0] >= u), 1, rows.length - 1), p = rows[i - 1], q = rows[i], t = clamp((u - p[0]) / (q[0] - p[0]), 0, 1), [y, w, h] = [1, 2, 3].map((k) => mix(p[k], q[k], t)), c = cos(a), s = sin(a);
    return [sign(c) * pow(abs(c), square) * (w + out), y + sign(s) * pow(abs(s), square) * (h + out), u];
  }
  const hull = (body, color) => { const us = body.rows.flatMap(([u], i, all) => (i ? [1 / 3, 2 / 3, 1].map((t) => mix(all[i - 1][0], u, t)) : [u])); use('paint', color).surf(us.length - 1, fine ? 32 : 16, (i, j) => on(body, us[Math.round(i * (us.length - 1))], j * TAU), { solid: true, wrapV: true }); };
  /** A piece of its skin in another colour, from u0 to u1 and from angle a0 to a1. */
  const patch = (body, surface, color, u0, u1, a0, a1, out = 0.012) => { const us = [u0, ...body.rows.map((row) => row[0]).filter((u) => u > u0 && u < u1), u1]; use(surface, color).surf(us.length - 1, max(1, Math.ceil(abs(a1 - a0) / (fine ? 0.06 : 0.15))), (i, j) => on(body, us[Math.round(i * (us.length - 1))], mix(a0, a1, j), out), { flip: a1 > a0 }); }; // it bends where the body does, or the body would come through
  const both = (fn) => { fn((a) => a, 1); fn((a) => PI - a, -1); }; // an angle on the left side, and the same on the right one
  const FOIL = [[1, 0.02], [0.45, 0.92], [0.2, 1], [0.04, 0.55], [0, 0], [0.03, -0.4], [0.15, -0.6], [0.45, -0.5], [1, 0.02]]; // round its front edge; the back edge is sharp, so its two sides share nothing there
  /** A wing through stations [metres out, metres ahead of its front edge, height, how deep, how thick]. up: one that stands, whose first numbers are heights. */
  const wing = (surface, color, stations, s = 1, up) => use(surface, color).surf(stations.length - 1, FOIL.length - 1, (i, j) => {
    const [out, front, y, deep, thick] = stations[Math.round(i * (stations.length - 1))], [back, high] = FOIL[Math.round(j * (FOIL.length - 1))], z = front - back * deep, h = high * thick / 1.5;
    return up ? [h, out, z] : [s * out, y + h, z];
  }, { solid: true });

  function jet({ color }) {
    const glass = mat('glass', PANE);
    g.casts(true); hull(JET, WHITE);
    patch(JET, 'paint', BELLY, -15, 14.5, PI + 0.5, TAU - 0.5); // the grey of its belly, and the stripe under its windows
    both((a) => { patch(JET, 'paint', color, -17, 15.5, a(-0.05), a(0.06)); patch(JET, 'paint', color, -18, -11, a(-0.3), a(1.35), 0.01); });
    g.casts(false);
    both((a) => {
      for (let u = -11.5; u < 11.6; u += fine ? 0.72 : 1.44) if (abs(u - 0.6) > 0.3) patch(JET, 'glass', PANE, u, u + (fine ? 0.3 : 0.7), a(0.26), a(0.45), 0.014);
      for (const u of [12.4, -12.9]) { patch(JET, 'paint', 0x8d949a, u, u + 0.95, a(-0.28), a(0.72), 0.008); patch(JET, 'paint', WHITE, u + 0.05, u + 0.9, a(-0.25), a(0.69), 0.014); } // doors
      for (const [u0, u1, a0, a1] of [[15.75, 16.45, 0.62, 1.02], [15.45, 16.2, 0.24, 0.52], [15.85, 16.6, 0.98, 1.5]]) patch(JET, 'glass', PANE, u0, u1, a(a0), a(a1), 0.02);
      const s = a(0) ? -1 : 1;
      g.casts(true);
      wing('paint', BELLY, [[1.2, 5.6, 2.9, 8, 0.95], [5.6, 2.4, 3.1, 4.7, 0.6], [16, -4.2, 3.65, 1.7, 0.22], [16.5, -4.9, 4.1, 1.1, 0.12], [16.75, -5.7, 5.4, 0.6, 0.06]], s);
      wing('paint', WHITE, [[0.4, -13.4, 5, 3.6, 0.36], [5.8, -16.4, 5.5, 1.5, 0.14]], s);
      use('paint', WHITE).in(Tr(s * 5.7, 1.72, 1.1), () => { g.lathe([[0.72, 0], [0.95, 0.9], [1.09, 2.4], [1.1, 3.6], [1.02, 4.3], [0.93, 4.42], [0.86, 4.3], [0.84, 3.7]], fine ? 28 : 14); }); // engine: its cowl, the fan in it, the hot end
      use('metal', 0x2b2f33).in(Tr(s * 5.7, 1.72, 4.7), () => g.lathe([[0.86, 0], [0.3, 0.05], [0, 0.45]], fine ? 28 : 14));
      use('cast', 0x5a5550).in(mm(Tr(s * 5.7, 1.72, 1.2), Ry(PI)), () => g.lathe([[0.72, 0], [0.5, 0.35], [0.34, 1], [0, 1.4]], fine ? 20 : 10));
      box('paint', BELLY, [s * 5.7 - 0.16, s * 5.7 + 0.16], [2.5, 3.05], [0.4, 4.2]);
      use('metal', STEEL).tube([[s * 3.4, 0.6, -1.6], [s * 3.2, 3.1, -1.6]], 0.13, { seg: 8 }); g.tube([[s * 3.3, 1.9, -1.6], [s * 1.9, 2.9, -1.5]], 0.07, { seg: 6 });
      for (const x of [3.1, 3.7]) wheel(s * x, 0.58, -1.6, 0.4);
    });
    wing('paint', color, [[5.2, -11.2, 0, 6.2, 0.4], [6.3, -12.9, 0, 4.9, 0.36], [11.6, -16.7, 0, 2.1, 0.2]], 1, true);
    use('metal', STEEL).tube([[0, 0.4, 12.6], [0, 2.3, 12.8]], 0.09, { seg: 8 });
    for (const x of [-0.24, 0.24]) wheel(x, 0.38, 12.6, 0.22);
    g.casts(false).set(glass);
  }

  function light({ color }) {
    g.casts(true); hull(LIGHT, WHITE);
    wing('paint', WHITE, [[0, 1.45, 2.28, 1.5, 0.24], [2.6, 1.45, 2.3, 1.5, 0.24], [5.3, 1.3, 2.36, 1.15, 0.18], [5.5, 1.1, 2.37, 0.8, 0.08]]);
    wing('paint', WHITE, [[0, 1.45, 2.28, 1.5, 0.24], [2.6, 1.45, 2.3, 1.5, 0.24], [5.3, 1.3, 2.36, 1.15, 0.18], [5.5, 1.1, 2.37, 0.8, 0.08]], -1);
    for (const s of [-1, 1]) wing('paint', WHITE, [[0, -4.4, 1.5, 1.1, 0.1], [1.7, -4.65, 1.5, 0.7, 0.07]], s);
    wing('paint', color, [[1.5, -3.5, 0, 2, 0.14], [1.85, -4.3, 0, 1.35, 0.13], [2.75, -4.95, 0, 0.75, 0.08]], 1, true);
    for (const s of [-1, 1]) {
      use('paint', WHITE).tube([[s * 0.5, 1.05, 0.6], [s * 2.4, 2.24, 0.75]], 0.035, { seg: 6 });
      use('metal', STEEL).tube([[s * 0.4, 0.95, 0], [s * 1.15, 0.25, -0.1]], 0.05, { seg: 6 });
      wheel(s * 1.22, 0.21, -0.1, 0.15);
    }
    use('metal', STEEL).tube([[0, 0.2, 2.1], [0, 0.9, 2]], 0.04, { seg: 6 }); wheel(0, 0.18, 2.1, 0.13);
    use('paint', color).in(Tr(0, 1.17, 2.82), () => g.lathe([[0.16, 0], [0.14, 0.12], [0, 0.3]], 14)); // and the propeller
    use('paint', DARK).in(mm(Tr(0, 1.17, 2.95), Rz(0.5)), () => g.ext([[-0.95, -0.04], [-0.5, -0.07], [0.5, -0.05], [0.95, -0.03], [0.95, 0.04], [0.5, 0.07], [-0.5, 0.05], [-0.95, 0.03]], 0.03));
    g.casts(false);
    patch(LIGHT, 'glass', PANE, 1.25, 1.72, 0.5, PI - 0.5);
    both((a) => { patch(LIGHT, 'paint', color, -5.3, 1.9, a(-0.16), a(0.04)); patch(LIGHT, 'glass', PANE, 0.35, 1.2, a(0.28), a(0.85)); patch(LIGHT, 'glass', PANE, -0.55, 0.25, a(0.28), a(0.85)); });
  }

  // ---- buildings ----
  function hangar({ size: [w, l], height: h, color, text }) {
    const eaves = h * 0.6, arc = steps(0, PI, fine ? 24 : 12).map((a) => [w / 2 * cos(a), eaves + (h - eaves) * sin(a)]), front = l / 2, doors = max(4, 2 * Math.round(w / 9)), gate = w * 0.84, high = eaves * 0.97, one = gate / doors, pale = blend(color, 0xffffff, 0.35);
    g.casts(true).shade((x, y) => 0.55 + 0.45 * min(1, y / 2));
    use('cladding', color).ext([[w / 2, 0], ...arc, [-w / 2, 0]], l);
    g.casts(false);
    box('facade', 0x8d8b84, [-w / 2 - 0.12, w / 2 + 0.12], [0, 0.5], [-l / 2 - 0.12, front - 0.05]);
    for (let i = 0; i < doors; i++) { // doors that slide behind each other, a row of panes in each
      const x = -gate / 2 + i * one, z = front + (i % 2 ? 0.1 : 0.24);
      box('cladding', i % 2 ? dim(pale, 0.93) : pale, [x, x + one], [0.05, high], [front, z]);
      if (fine) for (let k = 0; k < 3; k++) box('glass', PANE, [x + one * (0.1 + k * 0.28), x + one * (0.34 + k * 0.28)], [high * 0.6, high * 0.74], [z, z + 0.02]);
      box('wall', DARK, [x - 0.03, x + 0.03], [0.05, high], [z, z + 0.012]);
    }
    box('wall', DARK, [-gate / 2 - 0.3, gate / 2 + 0.3], [high, high + 0.25], [front, front + 0.42]); // the rail they hang on
    const ribs = Math.round(l / 6);
    if (fine) for (let i = 0; i <= ribs; i++) { const z = mix(-l / 2 + 0.3, l / 2 - 0.3, i / ribs); use('wall', dim(color, 0.8)).tube([[w / 2 + 0.03, 0, z], ...arc.map(([x, y]) => [x * 1.003, y + 0.03, z]), [-w / 2 - 0.03, 0, z]], 0.09, { seg: 4, n: 1, caps: false }); }
    use('wall', 0xe6e6e0); letters(g, text, min(1.9, (h - eaves) * 0.5), 0.24, (x, y) => [[x, high + 0.25 + (h - high) * 0.16 + y, front + 0.05], [0, 0, 1]], 4);
    g.shade(1);
  }

  function tower({ height: h }) {
    const { shaft, cab, house } = TOWER, seg = 8, wide = (r) => r / cos(PI / seg), ring = (from, to, surface, color) => use(surface, color).in(mm(Ry(PI / seg), Tr(0, 0, 0), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]), () => g.lathe([from, to].map(([r, y]) => [wide(r), y]), seg)), top = h - 4.2;
    const plate = (r, y0, y1, surface, color) => use(surface, color).in(Ry(PI / seg), () => g.vext(circle(0, 0, wide(r), seg), y0, y1));
    g.casts(true);
    box('facade', 0xd6d3ca, [-7, 7], [0, house], [-4.5, 4.5]); box('wall', 0x4d5459, [-7.15, 7.15], [house, house + 0.3], [-4.65, 4.65]);
    plate(shaft, 0, top, 'facade', 0xd9d6cd); plate(cab, top - 0.5, top, 'wall', 0x4d5459); plate(cab - 0.7, top, top + 0.9, 'facade', 0xd9d6cd);
    ring([cab - 0.72, top + 0.9], [cab - 0.15, top + 3.3], 'glass', PANE); plate(cab + 0.25, top + 3.3, top + 3.7, 'wall', 0xe2e3e0); plate(1, top + 3.7, top + 4.2, 'wall', 0x8f969b);
    use('steel', STEEL).tube([[0.4, top + 4, 0], [0.4, h + 4, 0]], 0.05, { seg: 5 }); g.tube([[-0.5, top + 4, 0.3], [-0.5, h + 2, 0.3]], 0.04, { seg: 5 });
    g.casts(false);
    for (let i = 0; i < seg; i++) { const a = i * TAU / seg + PI / seg, at = (r, y) => [wide(r) * sin(a), y, wide(r) * cos(a)], b = a + TAU / seg, rail = (y) => [[wide(cab - 0.1) * sin(a), y, wide(cab - 0.1) * cos(a)], [wide(cab - 0.1) * sin(b), y, wide(cab - 0.1) * cos(b)]];
      use('wall', 0x4d5459).tube([at(cab - 0.7, top + 0.9), at(cab - 0.13, top + 3.3)], 0.07, { seg: 5 });
      if (fine) { use('steel', STEEL); for (const y of [top + 0.5, top + 1]) g.tube(rail(y), 0.025, { seg: 4 }); g.tube([at(cab - 0.1, top), at(cab - 0.1, top + 1)], 0.03, { seg: 4 }); }
    }
    for (let y = house + 2.5; y < top - 2; y += 4) box('glass', PANE, [-0.5, 0.5], [y, y + 1.3], [shaft, shaft + 0.03]);
    for (let x = -6; x < 5; x += 2.2) if (abs(x + 0.6) > 1) box('glass', PANE, [x, x + 1.5], [1.3, 2.9], [4.5, 4.53]);
    box('wall', 0x3a4e63, [-0.6, 0.6], [0, 2.4], [4.5, 4.55]);
  }

  function windsock({ yaw }) {
    g.casts(true); use('steel', 0xd8dad8).tube([[0, 0, 0], [0, 6.5, 0]], [0.08, 0.05], { seg: 8 });
    g.in(mm(Tr(0, 6.3, 0), Ry(0.5 - yaw), Rz(-0.3)), () => { // the wind comes from where the flags of stands.js feel it
      for (let i = 0; i < 5; i++) { const r = (k) => 0.42 - k * 0.046; use('cone', i % 2 ? WHITE : ORANGE).tube([[0.1 + i * 0.62, 0, 0], [0.1 + (i + 1) * 0.62, 0, 0]], [r(i), r(i + 1)], { seg: fine ? 14 : 8, caps: false }); }
      use('wall', DARK).tube([[0.14, 0, 0], [0.15, 0, 0]], 0.4, { seg: 10 });
    });
    g.casts(false);
    if (fine) use('concrete', 0xb9b6ac).vext(circle(0, 0, 0.5, 12), 0, 0.06);
  }

  const build = { jet, light, hangar, tower, windsock };
  for (const o of MAP.objects) { const make = build[o.type === 'plane' ? o.size : o.type]; if (make) g.in(mm(Tr(o.x, 0, o.z), Ry(o.yaw)), () => make(o)); }
}
