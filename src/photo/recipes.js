// The surfaces that `photo` has in two or four times the sharpness, by their name in DETAIL of look.js, each in recipes/<name>.js. A recipe:
// tile: metres one tile covers. The same as of the surface it is mainly for: where look.js gives another, it stands for that.
// deep: millimetres from height 0 to height 1.
// side: texels, 2048 or 1024. Each of 2048 costs 22 MB and makes one of the first pictures 20 to 40 ms longer, one of 1024 a quarter; 1024 is enough where that makes texels of 0.15 mm on a bike, or 1 mm on the ground.
// steep: the steepest slope it has, 1 if left out. Smooth things need less: normals are kept in 8 bits, whose steps show in what a smooth surface mirrors.
// cut: true for a sheet with holes.
// flat: true where nobody looks into its relief, which then only shades: it covers much of a picture, or its look reads the details elsewhere.
// scatter: how the pieces may be shifted about so that nobody sees it repeat: 1 anywhere, 2 by half tiles, left out: asphalt and grass 1, concrete 2, others not at all.
// glsl: vec4 recipe(vec2 uv), with the tools of noise.js; uv runs from 0 to 1 over the tile. Out of it come
//   height (0 to 1), tone (0 to 1, an sRGB-coded multiplier of the surface's colour, as R of the detail texture), roughness (0 to 1) and what is there (1) or a hole (0; only for sheets that are cut).
import { COVERED } from '../terrain.js';
import anodized from './recipes/anodized.js';
import asphalt from './recipes/asphalt.js';
import cladding from './recipes/cladding.js';
import cloth from './recipes/cloth.js';
import concrete from './recipes/concrete.js';
import cracks from './recipes/cracks.js';
import dirt from './recipes/dirt.js';
import grass from './recipes/grass.js';
import leather from './recipes/leather.js';
import leaves from './recipes/leaves.js';
import lot from './recipes/lot.js';
import metal from './recipes/metal.js';
import paint from './recipes/paint.js';
import rubber from './recipes/rubber.js';
import sheet from './recipes/sheet.js';
import tread from './recipes/tread.js';
import wear from './recipes/wear.js';
import wire from './recipes/wire.js';
import wood from './recipes/wood.js';

// wear is none of DETAIL: it says itself what its channels mean. Those with holes come first: see ready() of renderer.js.
export const RECIPES = { leaves, wire, asphalt, metal, anodized, paint, rubber, leather, cloth, tread, sheet, cladding, concrete, wood, wear, cracks, lot, grass, ...(COVERED && { dirt }) };
