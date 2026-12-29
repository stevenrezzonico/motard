// The Motard 450's paint: bodywork graphics, front number plate and tyres, drawn with strokes and polygons. No fonts, no image files.

/** "Petrol on marigold". Everything on the bike takes its colour from here. */
export const LIVERY = {
  body: 0x0c5560, accent: 0xf1eee4, dark: 0x101418, light: 0xf7f5ee,
  frame: 0xd6d8da, ano: 0xc4c8cc, rim: 0x15161a, spring: 0xf0a818, outer: 0x24262b, seat: 0x17191c,
};

// Each glyph is a few polylines, cap height 1, baseline at 0, about 0.65 wide.
const GLYPH = {
  0: ['.12,0 .5,0 .62,.14 .62,.86 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0'], 1: ['.08,.80 .30,1 .30,0'], 2: ['0,.80 0,.88 .12,1 .5,1 .62,.88 .62,.66 0,.12 0,0 .64,0'],
  4: ['.48,0 .48,1 .40,1 0,.36 0,.24 .68,.24'], 5: ['.60,1 0,1 0,.58 .48,.58 .62,.46 .62,.13 .48,0 .12,0 0,.12'],
  6: ['.60,.88 .48,1 .13,1 0,.86 0,.14 .13,0 .49,0 .62,.13 .62,.45 .49,.58 0,.58'], 7: ['0,1 .62,1 .62,.90 .22,0'],
  M: ['0,0 0,1 .05,1 .40,.40 .75,1 .80,1 .80,0'], O: ['.12,0 .5,0 .62,.14 .62,.86 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0'], T: ['0,1 .64,1', '.32,1 .32,0'], A: ['0,0 .32,1 .36,1 .68,0', '.12,.26 .56,.26'],
  R: ['0,0 0,1 .5,1 .62,.88 .62,.60 .5,.48 0,.48', '.34,.48 .62,0'], D: ['0,0 0,1 .44,1 .62,.82 .62,.18 .44,0 0,0 0,.5'], '/': ['0,0 .42,1'], '-': ['0,.46 .36,.46'],
};
/** One character as polylines of [x, y]. */
export const strokes = (char) => GLYPH[char].map((line) => line.split(' ').map((p) => p.split(',').map(Number)));

const SIZE = 2048, K = 1480, PAD = 16; // K: pixels per metre of bodywork
// Where each picture lies: x, y, width, height in pixels. The paint runs on PAD pixels past every edge, so neighbours stay out of the smaller mip levels.
const BODY = { x: 0.04, y: 0.955, w: 1.12, h: 0.3 }, PLATE = { z: 0.108, y: 0.165, w: 0.216, h: 0.29 }; // what they cover, in the drawing's metres
const ROW = BODY.h * K + 2 * PAD, BAND = SIZE / 2 - ROW;
const CELL = {
  right: [PAD, PAD, BODY.w * K, BODY.h * K], left: [PAD, ROW + PAD, BODY.w * K, BODY.h * K], plate: [BODY.w * K + 3 * PAD, PAD, PLATE.w * K, PLATE.h * K],
  front: [0, 2 * ROW + PAD, SIZE, BAND - 2 * PAD], rear: [0, 2 * ROW + BAND + PAD, SIZE, BAND - 2 * PAD],
};
const inside = (t) => Math.min(Math.max(t, 0), 1);
const uv = ([x, y, w, h], a, b) => [(x + inside(a) * w) / SIZE, (y + inside(b) * h) / SIZE];

/** Shrouds and side panels, from the drawing's x (forward) and y (up). */
export const bodyUV = (x, y, right) => uv(right ? CELL.right : CELL.left, (x - BODY.x) / BODY.w, (BODY.y - y) / BODY.h);
/** The front plate, from the drawing's z (to the rider's right) and y (up) in the steering's own space. */
export const plateUV = (z, y) => uv(CELL.plate, (PLATE.z - z) / PLATE.w, (PLATE.y - y) / PLATE.h);
/** Tyres. turn: 0..1 round the wheel, from forward to up; across: 0..1 along the section, from the bead on the rider's left to the one on the right. */
export const tyreUV = (turn, across, front) => uv(front ? CELL.front : CELL.rear, turn, across);

/** Draws text on a 2D canvas, centred on x with its baseline at y. h: cap height, w: stroke width as a share of it, skew: slant. */
export function lettering(c, text, x, y, h, w, skew) {
  const glyphs = [...text].map(strokes), wide = glyphs.map((lines) => Math.max(...lines.flat().map((p) => p[0]))), s = h * (1 - w);
  let left = w / 2 - (wide.reduce((sum, a) => sum + a + w * 1.55, 0) - w * 0.55) / 2;
  c.save();
  c.transform(s, 0, skew * s, -s, x, y);
  c.beginPath(); // all of it in one path: strokes that overlap must not count twice
  glyphs.forEach((lines, i) => {
    for (const line of lines) line.forEach(([px, py], k) => (k ? c.lineTo(left + px, w / 2 + py) : c.moveTo(left + px, w / 2 + py)));
    left += wide[i] + w * 1.55;
  });
  c.lineWidth = w; c.miterLimit = 3; c.stroke();
  c.restore();
}

const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const RACE = '45', TYRE = '#19191a', GROOVE = '#090909', MARK = '#585858';

/** The art texture, 2048 x 2048. Colour as seen; alpha is relief height, 0.5 flat, the whole range about 7 mm. Its two tyre bands are half a turn long and repeat in U. */
export function createArt() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), c = canvas.getContext('2d');
  c.fillStyle = `${css(LIVERY.body)}80`; c.fillRect(0, 0, SIZE, 2 * ROW);
  c.fillStyle = `${TYRE}80`; c.fillRect(0, 2 * ROW, SIZE, 2 * BAND);
  c.globalCompositeOperation = 'source-atop'; // from here on paint changes the colour and leaves the height

  for (const side of [1, -1]) {
    const [x, y, w, h] = side > 0 ? CELL.right : CELL.left;
    const area = (color, ...points) => { c.fillStyle = css(color); c.beginPath(); for (const [px, py] of points) c.lineTo(px, -py); c.fill(); };
    const text = (t, px, py, size, width, skew) => { c.save(); c.transform(side, 0, 0, 1, px, -py); lettering(c, t, 0, 0, size, width, skew); c.restore(); }; // the left side is seen from behind
    c.save();
    c.beginPath(); c.rect(0, y - PAD, w + 2 * PAD, h + 2 * PAD); c.clip();
    c.transform(K, 0, 0, K, x - BODY.x * K, y + BODY.y * K); // now in the drawing's metres
    // shroud: accent fold along the lower lip, then two slashes into a dark tail
    area(LIVERY.accent, [1.2, 0.79], [1.15, 0.789], [1.002, 0.794], [0.832, 0.818], [0.692, 0.84], [0.5, 0.86], [0.5, 0.55], [1.2, 0.55]);
    area(LIVERY.light, [0.842, 0.97], [0.79, 0.74], [0.772, 0.74], [0.824, 0.97]);
    area(LIVERY.dark, [0.812, 0.97], [0.76, 0.74], [0.5, 0.74], [0.5, 0.97]);
    // side panel: accent slash behind a light race-number field, body-colour tail
    area(LIVERY.dark, [0.665, 0.6], [0.665, 0.845], [0.4, 0.845], [0.4, 0.6]);
    area(LIVERY.accent, [0.3, 0.97], [0.37, 0.6], [0.316, 0.6], [0.244, 0.97]);
    area(LIVERY.light, [0.634, 0.6], [0.606, 0.97], [0.268, 0.97], [0.34, 0.6]);
    c.strokeStyle = css(LIVERY.dark); text(RACE, 0.492, 0.762, 0.076, 0.23, 0.18);
    c.strokeStyle = css(LIVERY.light); text('MOTARD', 0.958, 0.812, 0.044, 0.21, side > 0 ? 0.3 : 0.1);
    c.restore();
  }

  const [x, y, w, h] = CELL.plate;
  c.fillStyle = css(LIVERY.light); c.fillRect(x - PAD, 0, SIZE, h + 2 * PAD);
  c.fillStyle = css(LIVERY.accent); c.fillRect(x - PAD, y + (PLATE.y + 0.0727) * K, SIZE, (PLATE.h - PLATE.y - 0.0727) * K + PAD);
  c.strokeStyle = css(LIVERY.dark); lettering(c, RACE, x + (PLATE.z - 0.0076) * K, y + (PLATE.y + 0.0361) * K, 0.1018 * K, 0.23, 0.12);

  // Paints a shape in a colour and lifts (or sinks) it to a height.
  const emboss = (color, height, draw) => {
    c.globalCompositeOperation = height > 0.5 ? 'lighter' : 'destination-out';
    c.fillStyle = c.strokeStyle = `rgba(0,0,0,${height > 0.5 ? height - 0.5 : 1 - height * 2})`; draw();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = c.strokeStyle = color; draw();
  };
  // grooves: how many per side in half a turn, and how far each leans on its way out from the crown
  for (const [[, top, , high], grooves, lean, size] of [[CELL.front, 14, -1.35, '120/70-17'], [CELL.rear, 13, 1.15, '160/60-17']]) {
    const row = (out) => top + (0.5 + out / 2) * high; // out: -1 left bead, 0 crown, 1 right bead
    emboss(GROOVE, 0.2, () => {
      c.beginPath();
      for (const side of [1, -1]) for (const [from, to, shift, width] of [[0.12, 0.515, 0, 0.085], [0.335, 0.595, 0.5, 0.068]]) for (let i = -2; i < grooves + 2; i++) {
        const at = (go, out, edge) => c[go]((i + shift + side / 4 - out * lean + edge * width * (1 - 0.58 * out)) / grooves * SIZE, row(side * out));
        at('moveTo', from, -1); at('lineTo', to, -1); at('lineTo', to, 1); at('lineTo', from, 1);
      }
      if (grooves === 14) c.rect(0, row(-0.018), SIZE, 0.018 * high); // only the front one has a groove round the crown
      c.fill();
    });
    emboss(TYRE, 0.6, () => { for (const out of [-0.953, -0.655, 0.635, 0.937]) c.fillRect(0, row(out), SIZE, 0.009 * high); }); // ribs round the sidewall
    for (const side of [1, -1]) {
      // the drawing's own pixels, 1500 x 92 for half a turn; the letters stand on the tread side, so each sidewall is mirrored its own way
      c.setTransform(side * SIZE / 1500, 0, 0, -side * 0.135 * high / 92, side > 0 ? 0 : SIZE, row(side * 0.93));
      emboss(MARK, 0.6, () => { lettering(c, 'MOTARD', 220, 82, 70, 0.19, 0.2); for (let i = 0; i < 6; i++) c.fillRect(440 + i * 24, 32, 10, 30); lettering(c, size, 756, 70, 44, 0.17, 0); });
    }
    c.resetTransform();
  }
  return canvas;
}
