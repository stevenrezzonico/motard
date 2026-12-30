// What a day of turns and wheelies leaves on a tyre, drawn on a quarter turn of the art texture: a band worn smooth and dusty round the crown, shoulders scrubbed
// into fine ridges, rubber rolled up into crumbs towards the edge, and a dusty sidewall.
import { rng } from './noise.js';

/** row(out): the pixel row at -1 (left bead) .. 0 (crown) .. 1 (right bead). emboss(colour, height, draw) and tone(red, green, blue), the rubber's colour with so much more of each: see createArt(). wide: pixels round the quarter turn. */
export function wearTyre(c, wide, row, emboss, tone, seed) {
  const rand = rng(seed), high = row(1) - row(0), side = () => (rand() < 0.5 ? -1 : 1);
  const film = (color, from, to) => { c.fillStyle = color; for (const s of [-1, 1]) { const a = row(s * from), b = row(s * to); c.fillRect(0, Math.min(a, b), wide, Math.abs(b - a)); } };
  /** A way to draw many small pieces, each about `long` by `thick` pixels at a place from `near` to `far` across; they run on over the seam. */
  const scatter = (count, near, far, long, thick) => {
    const list = Array.from({ length: count }, () => [rand() * wide, row(side() * (near + (far - near) * rand() ** 0.7)), long * (0.3 + rand()), thick * (0.5 + rand())]);
    return () => { for (const [x, y, l, t] of list) { c.fillRect(x, y, l, t); if (x + l > wide) c.fillRect(x - wide, y, l, t); } };
  };
  film(tone(5, 5, 5), 0, 0.36); film(tone(10, 10, 10), 0, 0.29); film(tone(15, 15, 14), 0, 0.20); // thickest on the crown; opaque, for thin films pile up rounding errors, which turn brown
  film('rgba(12,12,13,0.3)', 0.585, 0.625); // the last centimetre has never touched the ground
  film(tone(3, 2, 0), 0.70, 1); film(tone(6, 5, 2), 0.78, 1); film(tone(9, 7, 4), 0.86, 1);
  c.fillStyle = 'rgba(108,119,142,0.06)'; scatter(350, 0, 0.38, 90, 1)();
  c.fillStyle = 'rgba(8,8,9,0.12)'; scatter(250, 0, 0.42, 70, 1.2)();
  emboss('rgba(20,20,21,0.5)', 0.46, scatter(550, 0.30, 0.59, 26, 1.6)); // ridges that sideways grip tears into the shoulders
  emboss('rgba(70,70,71,0.35)', 0.54, scatter(400, 0.32, 0.59, 20, 1.4));
  emboss(tone(-11, -15, -22), 0.62, scatter(260, 0.42, 0.65, 4, 2.2)); // crumbs
  emboss(tone(28, 24, 17), 0.58, scatter(150, 0.38, 0.64, 3, 1.8));
  emboss('rgba(0,0,0,0)', 0.56, () => { for (const s of [-1, 1]) for (let x = 0; x < wide; x += 8) c.fillRect(x, row(s * 0.665) - high * 0.012, 4, high * 0.024); }); // a knurled edge above the lettering
}
