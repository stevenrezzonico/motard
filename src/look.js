// How things look, as data: the light, and what each surface is made of. Colours come from the vertices, not from here.
import { PARTS, paintOf } from './livery.js';
import { Vector3 } from './math.js';
import { evening } from './stored.js';

export const SUN = new Vector3(-0.52, evening ? 0.14 : 0.45, -0.5).normalize(); // towards the sun
export const SUN_COLOR = evening ? 0xffa050 : 0xffe5c2, SUN_POWER = evening ? 3 : 5, ENV_POWER = evening ? 1 : 0.75, EXPOSURE = evening ? 1.45 : 0.95;
export const SKY_POWER = evening ? 0.33 : 1, GLARE = evening ? 'vec3(.6, .3, .11)' : 'vec3(1., .94, .76)'; // the sky and its clouds, against those of the day; the haze round the sun
export const FOG = evening ? 0xa07a6c : 0xb9cbd9, FOG_DENSITY = 0.0017; // the haze: also the colour of the sky at the horizon; squared exponential

/** Layers of the detail texture: R tone, G and B the normal's x and y, A roughness; in the last two, which are full of holes, A is what is there. lot and cracks are read by ground-look.js, litter.js and marks.js, puddles by water.js; they say what the channels mean. Each is made in detail/<name>.js. */
export const DETAIL = Object.fromEntries(['asphalt', 'concrete', 'grass', 'cladding', 'wood', 'metal', 'anodized', 'paint', 'sheet', 'rubber', 'leather', 'cloth', 'jersey', 'tread', 'lot', 'cracks', 'puddles', 'dirt', 'cover', 'leaves', 'wire'].map((name, i) => [name, i]));

// layer + tile: detail texture and the metres one tile covers; bump: strength of its normals; tone: how much of its tone and roughness count.
// fuzz: how much light the fibres of cloth, or the grain of leather, catch at the edges.
// art: 1 takes the colour from the art atlas through the vertex UVs, whose U is multiplied by `repeat`. bias: drawn just above what it lies on.
// ground: 1 for what lies flat under the wheels: it gets the marks of ground-look.js and the puddles of water.js. Below 0: cloth in the wind; its UVs say how, see WIND in shaders.js.
// cut: 1 for sheets with holes, like leaves and wire mesh: their detail lies along the vertex UVs, both times `repeat`, and its A is what is there and what is a hole.
const plain = { layer: 0, tile: 1, bump: 0, tone: 0, rough: 0.5, metal: 0, coat: 0, fuzz: 0, art: 0, repeat: 1, bias: 0, ground: 0, cut: 0 };
const TABLE = {
  // bike and rider
  paint: { layer: DETAIL.paint, tile: 0.3, bump: 1, tone: 1, rough: 1, coat: 1 },
  livery: { layer: DETAIL.paint, tile: 0.3, bump: 1, tone: 1, rough: 1, coat: 1, art: 1 },
  tyre: { layer: DETAIL.rubber, tile: 0.11, bump: 0.6, tone: 1, rough: 1.06, art: 1, repeat: 2 },
  anod: { layer: DETAIL.anodized, tile: 0.13, bump: 0.14, tone: 1, rough: 0.62, metal: 0.7, coat: 0.5 }, // the dye lies in a clear, hard skin
  metal: { layer: DETAIL.metal, tile: 0.13, bump: 0.35, tone: 1, rough: 1, metal: 0.85 },
  cast: { layer: DETAIL.anodized, tile: 0.12, bump: 0.7, tone: 1, rough: 1, metal: 0.75 },
  bright: { layer: DETAIL.metal, tile: 0.2, bump: 0.4, tone: 1, rough: 0.7, metal: 1 },
  chrome: { layer: DETAIL.paint, tile: 0.2, bump: 0.3, tone: 1, rough: 0.25, metal: 1 },
  chain: { layer: DETAIL.metal, tile: 0.08, bump: 1, tone: 1, rough: 0.9, metal: 0.9 },
  rubber: { layer: DETAIL.rubber, tile: 0.16, bump: 1, tone: 1, rough: 0.92 },
  plastic: { layer: DETAIL.rubber, tile: 0.09, bump: 0.4, tone: 1, rough: 0.66 }, // moulded, not painted
  // the rider alone: leather, where it is polished by wear, and what is printed on it; stretch cloth, webbing and foam; bare and lacquered plastic
  leather: { layer: DETAIL.leather, tile: 0.26, bump: 1, tone: 0.12, rough: 0.85, fuzz: 0.04 },
  worn: { layer: DETAIL.leather, tile: 0.26, bump: 0.8, tone: 0.12, rough: 0.62 },
  print: { layer: DETAIL.leather, tile: 0.26, bump: 1, tone: 1, rough: 1.4, bias: 8 },
  cloth: { layer: DETAIL.cloth, tile: 0.044, bump: 1, tone: 1, rough: 1, fuzz: 0.35 },
  matt: { layer: DETAIL.paint, tile: 0.3, bump: 1, tone: 1, rough: 2 },
  satin: { layer: DETAIL.paint, tile: 0.3, bump: 1, tone: 1, rough: 1.15 },
  lens: { rough: 0.07, metal: 1 },
  // and in clothes.js: jersey, denim, bare skin
  cotton: { layer: DETAIL.cloth, tile: 0.05, bump: 0.45, tone: 0.7, rough: 1.1, fuzz: 0.22 },
  denim: { layer: DETAIL.cloth, tile: 0.07, bump: 1, tone: 1, rough: 1, fuzz: 0.12 },
  skin: { layer: DETAIL.leather, tile: 0.13, bump: 0.3, tone: 0.05, rough: 0.72, fuzz: 0.12 },
  // ground.js, lines.js, horizon.js
  asphalt: { layer: DETAIL.asphalt, tile: 1.5, bump: 0.55, tone: 1, rough: 1, ground: 1 },
  line: { layer: DETAIL.asphalt, tile: 1.5, bump: 0.4, rough: 0.6, bias: 1, ground: 1 },
  scuff: { layer: DETAIL.asphalt, tile: 1.5, bump: 0.4, rough: 0.7, bias: 1, ground: 0.5 }, // tyre rubber; with half a ground it does not count as paint
  grass: { layer: DETAIL.grass, tile: 4, bump: 1, tone: 1, rough: 1 },
  // ramps.js, and everything of plain concrete or steel
  concrete: { layer: DETAIL.concrete, tile: 2.6, bump: 1, tone: 1, rough: 1 },
  steel: { layer: DETAIL.metal, tile: 0.9, bump: 0.2, tone: 1, rough: 1.2, metal: 0.75 },
  slab: { layer: DETAIL.concrete, tile: 3.4, bump: 0.4, tone: 0.9, rough: 1 }, // concrete one rides on: smoothed by hand, its joints are in the mesh
  plate: { layer: DETAIL.metal, tile: 0.6, bump: 1, tone: 1, rough: 1.4, metal: 0.55 }, // zinc and steel that stay outside
  mark: { layer: DETAIL.concrete, tile: 0.9, bump: 0.5, tone: 1, rough: 0.9, bias: 1 }, // stencils and stripes on it
  wood: { layer: DETAIL.wood, tile: 1.25, bump: 1, tone: 1, rough: 1 }, // the tile is one sheet of it: ramps.js counts on that
  film: { layer: DETAIL.wood, tile: 1.5, bump: 0.7, tone: 0.8, rough: 0.8 }, // with a brown skin
  // barriers.js, cones.js
  barrier: { layer: DETAIL.jersey, tile: 1.6, bump: 1, tone: 1, rough: 1 },
  tread: { layer: DETAIL.tread, tile: 0.57, bump: 1, tone: 1, rough: 1 }, // three tyres of world.js high, from the ground up
  cone: { layer: DETAIL.rubber, tile: 0.3, bump: 0.5, tone: 0.5, rough: 0.6 },
  // buildings.js, stands.js
  facade: { layer: DETAIL.asphalt, tile: 5, bump: 0.15, tone: 0.5, rough: 1 }, // washed concrete, brick, render: grain without lines, as buildings.js draws the joints
  cladding: { layer: DETAIL.cladding, tile: 8, bump: 1, tone: 1, rough: 1 },
  wall: { rough: 0.8, metal: 0.2 },
  glass: { rough: 0.08, metal: 0.7 },
  flag: { rough: 0.9, fuzz: 0.2, ground: -1 }, // and what is tied to the fences
  wire: { layer: DETAIL.wire, repeat: 12, bump: 1, tone: 1, rough: 0.5, metal: 0.6, cut: 1 },
  // containers.js
  container: { layer: DETAIL.sheet, tile: 2.6, bump: 0.3, tone: 1, rough: 0.8 },
  stencil: { layer: DETAIL.sheet, tile: 2.6, bump: 0.3, tone: 1, rough: 0.8, bias: 1 }, // numbers, labels and dark holes on them
  // trees.js
  bark: { layer: DETAIL.leaves, tone: 1, rough: 1, metal: 0.01, cut: 1 }, // and needles; the trace of metal tells the shader that no light comes through
  leaves: { layer: DETAIL.leaves, bump: 1, tone: 1, rough: 1, cut: 1 },
  // rider-body.js
  ink: { layer: DETAIL.cloth, tile: 0.05, bump: 0.45, tone: 0.7, rough: 1.1, bias: 8 }, // number and name on a shirt: they do not crack as `print` does on leather
};
export const SURFACE = Object.fromEntries(Object.keys(TABLE).map((name, i) => [name, i]));
export const SURFACE_COUNT = Object.keys(TABLE).length;
/** For the mesh builder: which surfaces read their UVs, and which have holes. */
export const USES_UV = Object.values(TABLE).map((s) => !!(s.art || s.cut || s.ground < 0)), HAS_HOLES = Object.values(TABLE).map((s) => !!s.cut);

/** The table for the shader, three vec4 per surface: (layer, 1 / tile, bump, tone) (rough, metal, coat, fuzz) (art, repeat, bias, ground). */
export function surfaceData() {
  return new Float32Array(Object.values(TABLE).flatMap((row) => {
    const s = { ...plain, ...row };
    return [s.layer, 1 / s.tile, s.bump, s.tone, s.rough, s.metal, s.coat, s.fuzz, s.art, s.repeat, s.bias, s.ground];
  }));
}

/** The strongest bump any surface gives this layer; textures.js counts bumps that strong into the layer's roughness. */
export const strongest = (layer) => Math.max(0, ...Object.values(TABLE).filter((s) => s.layer === layer && s.tone).map((s) => s.bump));

const OWNER = Object.fromEntries(PARTS.map((part, i) => [part, i + 1]));
/** What Builder.set() takes: a surface, a colour and the part of the bike or the rider it belongs to. The name of a part is its colour too; where one more colour is given, it is the piece's own until the player paints the part.
 *  The colours of parts are looked up each time, because the player may change them. Surfaces that take their colour from the art keep it. */
export const mat = (surface, color = 0xffffff, part = color in OWNER ? color : undefined) => {
  if (!(surface in SURFACE)) throw new Error(`no surface called ${surface}`);
  if (part !== undefined && !(part in OWNER)) throw new Error(`no part called ${part}`);
  if (typeof color === 'string' && color !== part) throw new Error(`no colour called ${color}`);
  const own = color === part ? undefined : color, dyed = part && !TABLE[surface].art;
  return { surface: SURFACE[surface], part: OWNER[part] ?? 0, get color() { return dyed ? paintOf(part, own) : color; } };
};
