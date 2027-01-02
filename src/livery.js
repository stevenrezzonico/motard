// The Motard 450's paint: bodywork graphics, front number plate and tyres, drawn with strokes and polygons. No fonts, no image files.
import { BOTTOMS, FEET, HANDS, HELMETS, TOPS } from './clothes.js';
import { EXHAUSTS, MASKS, PLASTICS, STYLES } from './styles.js';
import { wearTyre } from './tyre-wear.js';

/** The race number and the name, and what the player changed on the bike and the rider: paint, a colour for each part of BIKE and RIDER that has another than its own; shape, one for each piece of SHAPES that has another than its first (settings.js). */
export const LIVERY = { number: '45', name: 'MOTARD', paint: {}, shape: {} };
const LIGHT = 0xf2f1ec; // numbers and letters, on the rider and the bike
const BODY = 0x0c0d0f, DARK = 0x050506, BLACK = 0x131415, CARBON = 0x141517, CAST = 0x26282b, ANO = 0x2a2c30, TRIM = 0x54575b;
/** Every part of the bike that takes a colour, as the editor lists them: [what it is called, its own colour]. Black on black: gloss, grain and a few shades of grey keep the shapes apart. */
export const BIKE = {
  Plastics: { fender: ['Front fender', BODY], shroud: ['Shrouds', BODY], blade: ['Lower blades', 0x101113], side: ['Side panels', BODY], tail: ['Tail', BODY], guards: ['Fork guards', BODY], plate: ['Number plate', DARK], lamp: ['Headlight', BLACK], belly: ['Belly pan', CARBON], inside: ['Insides', BLACK] },
  Graphics: { stripes: ['Stripes', 0x2c2f34], line: ['Thin line', LIGHT], end: ['Shroud ends', DARK], field: ['Number field', DARK], number: ['Number', LIGHT], name: ['Name', LIGHT] },
  'Tank and seat': { tank: ['Tank', 0x141518], caps: ['Filler caps', ANO], seat: ['Seat', 0x0d0e0f], seams: ['Seams', BLACK] },
  Frame: { frame: ['Frame', 0x17181b], subframe: ['Subframe', TRIM], frameGuards: ['Frame guards', BLACK], swingarm: ['Swingarm', CAST], blocks: ['Axle blocks', ANO], sliders: ['Axle sliders', BODY], chainGuide: ['Chain guide', BLACK] },
  Suspension: { fork: ['Fork tubes', 0x131417], stanchions: ['Inner tubes', 0xc4c6c9], forkCaps: ['Fork caps', ANO], clamps: ['Fork clamps', ANO], forkFeet: ['Fork feet', CAST], spring: ['Spring', 0x1c1d20], shock: ['Shock', ANO] },
  Wheels: { frontRim: ['Front rim', 0x0d0e10], frontSpokes: ['Front spokes', 0x74777a], frontHub: ['Front hub', TRIM], rearRim: ['Rear rim', 0x0d0e10], rearSpokes: ['Rear spokes', 0x74777a], rearHub: ['Rear hub', TRIM], tyres: ['Tyres', 0x272b33], letters: ['Tyre letters', 0x43464b], discs: ['Brake discs', 0xb9bcbf], carriers: ['Disc centres', ANO], sprocket: ['Sprockets', ANO], chain: ['Chain', 0x3b3d40] },
  Engine: { cases: ['Cases', 0x6d6f72], covers: ['Covers', 0x34353a], radiators: ['Radiators', 0x222427], louvres: ['Grilles', BLACK], hoses: ['Hoses', 0x111112], intake: ['Throttle', TRIM] },
  Exhaust: { header: ['Header', 0x7b6f63], shield: ['Heat shield', CARBON], can: ['Silencer', 0x3a3c40], canEnds: ['Silencer ends', CARBON] },
  Controls: { bar: ['Handlebar', 0x131417], barPad: ['Bar pad', 0x18191a], grips: ['Grips', 0x141415], levers: ['Levers', TRIM], switches: ['Switches', BLACK], calipers: ['Calipers', ANO], pegs: ['Foot pegs', ANO], pedals: ['Pedals', TRIM], bolts: ['Bolts, axles', 0xa3a6a9] },
};
const LEATHER = 0x191a1d, PANEL = 0x303338, STRETCH = 0x292b30, PIPING = 0x4a4d53, ARMOUR = 0x111214, SHELL = 0x232427, SLIDER = 0x44474c, METAL = 0x6c7074, RUBBER = 0x101113;
const PEAKED = { helmet: ['cross', 'enduro'] }, GOGGLES = { helmet: ['cross', 'open'] };
const JACKET = { top: ['suit'] }, SHIRT = { top: ['tshirt', 'hoodie'] }, HOODIE = { top: ['hoodie'] }, LEATHERS = { legs: ['suit'] }, GLOVED = { hands: ['race', 'light'] }, BOOTS = { feet: ['boots'] }, SNEAKERS = { feet: ['high', 'low'] };
/** And every part of the rider; last, where not every shape has it: { piece: [the shapes that do] }. */
export const RIDER = {
  Helmet: { shell: ['Shell', SHELL], peak: ['Peak', SHELL, PEAKED], fields: ['Fields', PIPING], chin: ['Chin shield', PIPING, { helmet: ['cross'] }], helmetLines: ['Thin lines', LIGHT], helmetTrim: ['Edges', ARMOUR], padding: ['Padding', STRETCH], screws: ['Screws', METAL], glass: ['Lens or visor', 0x3a78ff], goggles: ['Goggle frame', SHELL, GOGGLES], strap: ['Goggle strap', STRETCH, GOGGLES], strapName: ['Name on it', LIGHT], scarf: ['Scarf', 0x5d6167, { helmet: ['open'] }] },
  Top: { jacket: ['Main colour', LEATHER], hood: ['Hood', LEATHER, HOODIE], pocket: ['Pocket', LEATHER, HOODIE], ribs: ['Edges', STRETCH, SHIRT], cords: ['Cords', 0x8f9196, HOODIE], jacketPanels: ['Panels', PANEL, JACKET], jacketStretch: ['Stretch parts', STRETCH, JACKET], jacketSeams: ['Seams', PIPING, JACKET], jacketArmour: ['Armour', ARMOUR, JACKET], elbows: ['Elbow sliders', SLIDER, JACKET], plates: ['Back plates', ARMOUR, JACKET], zip: ['Zip', METAL, JACKET], backNumber: ['Number', LIGHT], backName: ['Name', LIGHT] },
  Legs: { trousers: ['Main colour', LEATHER], trouserPanels: ['Panels', PANEL, LEATHERS], trouserStretch: ['Stretch parts', STRETCH, LEATHERS], trouserSeams: ['Seams', PIPING, { legs: ['suit', 'jeans'] }], kneeArmour: ['Knee armour', ARMOUR, LEATHERS], kneeSliders: ['Knee sliders', SLIDER, LEATHERS] },
  Gloves: { gloves: ['Main colour', LEATHER, GLOVED], glovePanels: ['Panels', PANEL, GLOVED], gloveArmour: ['Armour', ARMOUR, GLOVED], palms: ['Palms', RUBBER, GLOVED] },
  Shoes: { boots: ['Main colour', 0x1b1c1f], bootPanels: ['Panels', PANEL], bootPlates: ['Plates, toe caps', ARMOUR], straps: ['Straps', RUBBER, BOOTS], buckles: ['Buckles', METAL, BOOTS], gaiters: ['Gaiters', LEATHER, BOOTS], laces: ['Laces', LIGHT, SNEAKERS], socks: ['Socks', LIGHT, SNEAKERS], soleSides: ['Sides of soles', LIGHT, SNEAKERS], soles: ['Soles', 0x141516], welts: ['Welts', PIPING] },
  Skin: { skin: ['Tone', 0xcf9a76, { top: ['tshirt', 'hoodie'], legs: ['shorts'], hands: ['bare'], helmet: ['open'] }] },
};
const WHEELS = { wire: 'Wire spokes', five: 'Five spokes', three: 'Three spokes', fork: 'Y spokes', disc: 'Closed disc' };
/** The pieces that come in several shapes, by the group they are listed with: [what the piece is called, the part to look at, its shapes]. The first shape is the bike's own, or the race suit. */
export const SHAPES = {
  Plastics: { fender: ['Front fender', 'fender', STYLES], plate: ['Number plate', 'plate', { ...STYLES, ...MASKS }], shroud: ['Shrouds', 'shroud', STYLES], side: ['Side panels', 'side', STYLES], tail: ['Tail', 'tail', STYLES] },
  Wheels: { frontWheel: ['Front wheel', 'frontRim', WHEELS], rearWheel: ['Rear wheel', 'rearRim', WHEELS] },
  Exhaust: { exhaust: ['Kind', 'can', EXHAUSTS] },
  Helmet: { helmet: ['Kind', 'shell', HELMETS] },
  Top: { top: ['Kind', 'jacket', TOPS] },
  Legs: { legs: ['Kind', 'trousers', BOTTOMS] },
  Gloves: { hands: ['Kind', 'gloves', HANDS] },
  Shoes: { feet: ['Kind', 'boots', FEET] },
};
const FIRST = Object.fromEntries(Object.values(SHAPES).flatMap(Object.entries).map(([piece, [, , shapes]]) => [piece, Object.keys(shapes)[0]]));
/** The shape of a piece. */
export const shapeOf = (piece) => LIVERY.shape[piece] ?? FIRST[piece];
const ONLY = Object.assign({}, ...Object.values(RIDER).map((parts) => Object.fromEntries(Object.entries(parts).map(([part, [, , when]]) => [part, when]))));
/** Whether a part is there with the shapes chosen. */
export const worn = (part) => !ONLY[part] || Object.entries(ONLY[part]).some(([piece, shapes]) => shapes.includes(shapeOf(piece)));
const OWN = Object.fromEntries([BIKE, RIDER].flatMap(Object.values).flatMap(Object.entries).map(([part, [, color]]) => [part, color]));
/** Their names. The mesh builder's owners count from 1 in this order. */
export const PARTS = Object.keys(OWN);
/** The colour of a part. own: where a piece of it is not the colour of the rest, until the player paints the part. */
export const paintOf = (part, own = OWN[part]) => LIVERY.paint[part] ?? (CASTING[part] && shapeOf(`${CASTING[part]}Wheel`) !== 'wire' ? paintOf(`${CASTING[part]}Rim`) : own);
const CASTING = { frontSpokes: 'front', frontHub: 'front', rearSpokes: 'rear', rearHub: 'rear' }; // one piece with the rim in a cast wheel

// Each glyph is a few polylines, cap height 1, baseline at 0, about 0.65 wide.
const GLYPH = {
  0: ['.12,0 .5,0 .62,.14 .62,.86 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0'], 1: ['.08,.80 .30,1 .30,0'], 2: ['0,.80 0,.88 .12,1 .5,1 .62,.88 .62,.66 0,.12 0,0 .64,0'],
  3: ['0,1 .62,1 .62,.90 .30,.58 .48,.58 .62,.45 .62,.13 .48,0 .12,0 0,.12'],
  4: ['.48,0 .48,1 .40,1 0,.36 0,.24 .68,.24'], 5: ['.60,1 0,1 0,.58 .48,.58 .62,.46 .62,.13 .48,0 .12,0 0,.12'],
  6: ['.60,.88 .48,1 .13,1 0,.86 0,.14 .13,0 .49,0 .62,.13 .62,.45 .49,.58 0,.58'], 7: ['0,1 .62,1 .62,.90 .22,0'],
  8: ['.13,0 .49,0 .62,.13 .62,.40 .49,.53 .13,.53 0,.40 0,.13 .13,0 .49,0', '.13,.53 .02,.64 .02,.88 .14,1 .48,1 .60,.88 .60,.64 .49,.53'], 9: ['.02,.12 .14,0 .49,0 .62,.14 .62,.86 .49,1 .13,1 0,.87 0,.55 .13,.42 .62,.42'],
  M: ['0,0 0,1 .05,1 .40,.40 .75,1 .80,1 .80,0'], O: ['.12,0 .5,0 .62,.14 .62,.86 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0'], T: ['0,1 .64,1', '.32,1 .32,0'], A: ['0,0 .32,1 .36,1 .68,0', '.12,.26 .56,.26'],
  R: ['0,0 0,1 .5,1 .62,.88 .62,.60 .5,.48 0,.48', '.34,.48 .62,0'], D: ['0,0 0,1 .44,1 .62,.82 .62,.18 .44,0 0,0 0,.5'],
  B: ['0,0 0,1 .46,1 .58,.89 .58,.64 .47,.53 0,.53', '.47,.53 .62,.40 .62,.13 .49,0 0,0 0,.53'], C: ['.62,.84 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0 .62,.16'], E: ['.60,1 0,1 0,0 .60,0', '0,.52 .48,.52'],
  F: ['.60,1 0,1 0,0', '0,.50 .48,.50'], G: ['.62,.84 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0 .62,.14 .62,.46 .34,.46'], H: ['0,0 0,1', '.62,0 .62,1', '0,.52 .62,.52'], I: ['0,0 0,1'],
  J: ['.54,1 .54,.14 .42,0 .12,0 0,.14 0,.24'], K: ['0,0 0,1', '.60,1 .08,.50 .64,0'], L: ['0,1 0,0 .56,0'], N: ['0,0 0,1 .05,1 .59,0 .64,0 .64,1'], P: ['0,0 0,1 .5,1 .62,.88 .62,.56 .5,.44 0,.44'],
  Q: ['.12,0 .5,0 .62,.14 .62,.86 .5,1 .12,1 0,.86 0,.14 .12,0 .5,0', '.36,.26 .66,-.04'], S: ['.60,.88 .48,1 .12,1 0,.88 0,.66 .12,.54 .5,.46 .62,.34 .62,.12 .5,0 .12,0 0,.12'],
  U: ['0,1 0,.14 .12,0 .5,0 .62,.14 .62,1'], V: ['0,1 .32,0 .36,0 .68,1'], W: ['0,1 .18,0 .23,0 .44,.66 .48,.66 .69,0 .74,0 .92,1'], X: ['0,1 .64,0', '.64,1 0,0'], Y: ['0,1 .33,.46 .66,1', '.33,.46 .33,0'],
  Z: ['0,1 .62,1 .62,.93 0,.07 0,0 .64,0'], ' ': ['.3,0'], '/': ['0,0 .42,1'], '-': ['0,.46 .36,.46'],
};
/** One character as polylines of [x, y]. */
export const strokes = (char) => GLYPH[char].map((line) => line.split(' ').map((p) => p.split(',').map(Number)));

/** How wide each character of a text is, cap height 1. */
export const widths = (text) => [...text].map((char) => Math.max(...strokes(char).flat().map((p) => p[0])));
const long = (text) => widths(text).reduce((sum, w) => sum + w + 0.35, 0);
/** How much smaller a text must be to take no more room than the one its place was made for, or `more` times that. */
export const fit = (text, model, more = 1) => Math.min(1, more * long(model) / long(text));

const SIZE = 2048, K = 1310, PAD = 16; // K: pixels per metre of bodywork
// Where each picture lies: x, y, width, height in pixels. The paint runs on PAD pixels past every edge, so neighbours stay out of the smaller mip levels.
const SHROUD = { x: 0.54, y: 0.955, w: 0.64, h: 0.3 }, SIDE = { x: 0.03, y: 0.955, w: 0.63, h: 0.3 }, PLATE = { z: 0.108, y: 0.165, w: 0.216, h: 0.29 }; // what they cover, in the drawing's metres
const ROW = SHROUD.h * K + 2 * PAD, BAND = 548, TREAD = SIZE - 2 * BAND, SECOND = SHROUD.w * K + 3 * PAD;
const CELL = {
  shroud: [[PAD, PAD], [PAD, ROW + PAD]], side: [[SECOND, PAD], [SECOND, ROW + PAD]], // the right one, the left one
  plate: [SECOND + SIDE.w * K + 2 * PAD, PAD, PLATE.w * K, PLATE.h * K],
  front: [0, TREAD + PAD, SIZE, BAND - 2 * PAD], rear: [0, TREAD + BAND + PAD, SIZE, BAND - 2 * PAD],
};
const inside = (t) => Math.min(Math.max(t, 0), 1);
const uv = ([x, y, w, h], a, b) => [(x + inside(a) * w) / SIZE, (y + inside(b) * h) / SIZE];

const panelUV = (cells, of) => (x, y, right) => uv([...cells[right ? 0 : 1], of.w * K, of.h * K], (x - of.x) / of.w, (of.y - y) / of.h);
/** Shrouds and side panels, from the drawing's x (forward) and y (up). */
export const shroudUV = panelUV(CELL.shroud, SHROUD), sideUV = panelUV(CELL.side, SIDE);
/** The front plate, from the drawing's z (to the rider's right) and y (up) in the steering's own space. */
export const plateUV = (z, y) => uv(CELL.plate, (PLATE.z - z) / PLATE.w, (PLATE.y - y) / PLATE.h);
/** Tyres. turn: 0..1 round the wheel, from forward to up; across: 0..1 along the section, from the bead on the rider's left to the one on the right. */
export const tyreUV = (turn, across, front) => uv(front ? CELL.front : CELL.rear, turn, across);

/** Draws text on a 2D canvas, centred on x with its baseline at y. h: cap height, w: stroke width as a share of it, skew: slant. */
export function lettering(c, text, x, y, h, w, skew) {
  const glyphs = [...text].map(strokes), wide = widths(text), s = h * (1 - w);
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

export const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

/** The art texture, 2048 x 2048. fine: of quality.js; above 1 the tyres are drawn to be seen from close by. Colour as seen; alpha is relief height, 0.5 flat, the whole range about 7 mm. Its two tyre bands are half a turn long and repeat in U. */
export function createArt(fine = 0) {
  const { name, number } = LIVERY, small = fit(name, 'MOTARD'), paint = (part) => css(paintOf(part)), MARK = paint('letters');
  const rubber = paintOf('tyres'), tone = (...more) => css(more.reduce((all, m, i) => all * 256 + Math.min(Math.max((rubber >> (16 - 8 * i) & 255) + m, 0), 255), 0)), TYRE = css(rubber), GROOVE = tone(-14, -18, -25);
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), c = canvas.getContext('2d');
  c.fillStyle = `${paint('shroud')}80`; c.fillRect(0, 0, SIZE, 2 * ROW);
  c.fillStyle = `${TYRE}80`; c.fillRect(0, TREAD, SIZE, 2 * BAND);
  c.globalCompositeOperation = 'source-atop'; // from here on paint changes the colour and leaves the height

  for (const side of [1, -1]) {
    const area = (part, ...points) => { c.fillStyle = paint(part); c.beginPath(); for (const [px, py] of points) c.lineTo(px, -py); c.fill(); };
    const text = (part, t, px, py, size, width, skew) => { c.strokeStyle = paint(part); c.save(); c.transform(side, 0, 0, 1, px, -py); lettering(c, t, 0, 0, size, width, skew); c.restore(); }; // the left side is seen from behind
    /** Runs draw() in the drawing's metres, on one panel's picture alone. */
    const panel = (cells, of, draw) => {
      const [x, y] = cells[side > 0 ? 0 : 1];
      c.save();
      c.beginPath(); c.rect(x - PAD, y - PAD, of.w * K + 2 * PAD, of.h * K + 2 * PAD); c.clip();
      c.transform(K, 0, 0, K, x - of.x * K, y + of.y * K);
      draw();
      c.restore();
    };
    const { art, name: [nx, ny, high, ...slant] } = PLASTICS[shapeOf('shroud')].shroud, { art: more, number: [qx, qy, tall, lean] } = PLASTICS[shapeOf('side')].side;
    panel(CELL.shroud, SHROUD, () => { for (const a of art) area(...a); text('name', name, nx, ny, high * small, 0.21, slant[side > 0 ? 0 : 1]); });
    panel(CELL.side, SIDE, () => { area('side', [0, 1], [0.7, 1], [0.7, 0.6], [0, 0.6]); for (const a of more) area(...a); text('number', number, qx, qy, tall, 0.23, lean); });
  }

  const [x, y, , h] = CELL.plate;
  c.fillStyle = paint('plate'); c.fillRect(x - PAD, 0, SIZE, h + 2 * PAD);
  c.fillStyle = paint('stripes'); c.fillRect(x - PAD, y + (PLATE.y + 0.0727) * K, SIZE, (PLATE.h - PLATE.y - 0.0727) * K + PAD);
  if (!PLASTICS[shapeOf('plate')].plate.lamp) { c.strokeStyle = paint('number'); lettering(c, number, x + (PLATE.z - 0.0076) * K, y + (PLATE.y + 0.0361) * K, 0.1018 * fit(number, '45', 1.25) * K, 0.23, 0.12); }

  // Paints a shape in a colour and lifts (or sinks) it to a height.
  const emboss = (color, height, draw) => {
    c.globalCompositeOperation = height > 0.5 ? 'lighter' : 'destination-out';
    c.fillStyle = c.strokeStyle = `rgba(0,0,0,${height > 0.5 ? height - 0.5 : 1 - height * 2})`; draw();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = c.strokeStyle = color; draw();
  };
  // the wear: drawn on a quarter turn of the front tyre, then copied to the next quarter and to the rear one, for it is thousands of pieces
  const [, y0, , h0] = CELL.front, [, y1, , h1] = CELL.rear, half = SIZE / 2;
  wearTyre(c, half, (out) => y0 + (0.5 + out / 2) * h0, emboss, tone, 14, fine > 1);
  c.globalCompositeOperation = 'source-over';
  for (const [w, x, y, h] of [[half, half, y0, h0], [SIZE, 0, y1, h1]]) { c.clearRect(x, y, w, h); c.drawImage(canvas, 0, y0, w, h0, x, y, w, h); }
  // grooves: how many per side in half a turn, and how far each leans on its way out from the crown
  for (const [[, top, , high], grooves, lean, size] of [[CELL.front, 14, -1.35, '120/70-17'], [CELL.rear, 13, 1.15, '160/60-17']]) {
    const row = (out) => top + (0.5 + out / 2) * high; // out: -1 left bead, 0 crown, 1 right bead
    const cut = (more) => {
      c.beginPath();
      for (const side of [1, -1]) for (const [from, to, shift, width] of [[0.12, 0.515, 0, 0.085], [0.335, 0.595, 0.5, 0.068]]) for (let i = -2; i < grooves + 2; i++) {
        const place = (out, edge, bow = 0) => [(i + shift + side / 4 - out * lean + bow + edge * (width * (1 - 0.58 * out) + more)) / grooves * SIZE, row(side * out)], at = (go, out, edge) => c[go](...place(out, edge));
        if (fine > 1) { // bent, and round at both ends
          const middle = (from + to) / 2, bow = 0.16 * lean, [a, b] = [from - more * 0.16, to + more * 0.16];
          at('moveTo', a, -1); c.quadraticCurveTo(...place(middle, -1, bow), ...place(b, -1)); c.quadraticCurveTo(...place(b + 0.022, 0), ...place(b, 1)); c.quadraticCurveTo(...place(middle, 1, bow), ...place(a, 1)); c.quadraticCurveTo(...place(a - 0.022, 0), ...place(a, -1));
        } else { at('moveTo', from, -1); at('lineTo', to, -1); at('lineTo', to, 1); at('lineTo', from, 1); }
      }
      if (grooves === 14) c.rect(0, row(-0.018 - more * 0.12), SIZE, (0.018 + more * 0.12) * high); // only the front one has a groove round the crown
      c.fill();
    };
    if (fine > 1) emboss(tone(-7, -9, -12), 0.42, () => cut(0.022)); // its edges are worn round
    emboss(GROOVE, 0.2, () => cut(0));
    emboss(TYRE, 0.6, () => { for (const out of [-0.868, -0.632, 0.612, 0.848]) c.fillRect(0, row(out), SIZE, 0.009 * high); }); // ribs round the sidewall
    if (fine > 1) emboss(tone(3, 3, 2), 0.55, () => { for (const out of [-0.97, -0.955, -0.94, -0.675, 0.66, 0.925, 0.94, 0.955]) c.fillRect(0, row(out), SIZE, 0.004 * high); });
    for (const side of [1, -1]) {
      // the drawing's own pixels, 1500 x 92 for half a turn; the letters stand on the tread side, so each sidewall is mirrored its own way
      c.setTransform(side * SIZE / 1500, 0, 0, -side * 0.105 * high / 92, side > 0 ? 0 : SIZE, row(side * 0.85));
      emboss(MARK, 0.6, () => { lettering(c, name, 220, 82, 70 * small, 0.19, 0.2); for (let i = 0; i < 6; i++) c.fillRect(440 + i * 24, 32, 10, 30); lettering(c, size, 756, 70, 44, 0.17, 0); });
    }
    c.resetTransform();
  }
  return canvas;
}
