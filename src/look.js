// How things look, as data: the light, and what each surface is made of. Colours come from the vertices, not from here.
import { LIVERY } from './livery.js';
import { Vector3 } from './math.js';

export const SUN = new Vector3(-0.52, 0.62, -0.5).normalize(); // towards the sun
export const SUN_COLOR = 0xfff0d9, SUN_POWER = 3.6, ENV_POWER = 0.85, EXPOSURE = 0.95;
export const FOG = 0xcdd8df, FOG_DENSITY = 0.0026; // squared exponential

/** Layers of the detail texture: R tone, G and B the normal's x and y, A roughness. */
export const DETAIL = { asphalt: 0, concrete: 1, rubber: 2, metal: 3, anodized: 4 };

// layer + tile: detail texture and the metres one tile covers; bump: strength of its normals; tone: how much of its tone and roughness count.
// env: share of the sky light; 1 everywhere, because three.js ignored the envMapIntensity the old materials asked for.
// art: 1 takes the colour from the art atlas through the vertex UVs, whose U is multiplied by `repeat`. bias: drawn just above what it lies on.
const plain = { layer: 0, tile: 1, bump: 0, tone: 0, rough: 0.5, metal: 0, coat: 0, env: 1, art: 0, repeat: 1, bias: 0 };
const TABLE = {
  // bike and rider
  paint: { rough: 0.42, coat: 1 },
  livery: { rough: 0.42, coat: 1, art: 1 },
  tyre: { rough: 0.78, art: 1, repeat: 2 },
  anod: { layer: DETAIL.anodized, tile: 0.22, bump: 1, tone: 1, rough: 1, metal: 0.9 },
  metal: { layer: DETAIL.metal, tile: 0.3, bump: 1, tone: 1, rough: 1, metal: 0.85 },
  cast: { layer: DETAIL.anodized, tile: 0.12, bump: 0.45, tone: 1, rough: 1.3, metal: 0.82 },
  bright: { rough: 0.27, metal: 1 },
  chrome: { rough: 0.08, metal: 1 },
  chain: { rough: 0.34, metal: 0.9 },
  rubber: { layer: DETAIL.rubber, tile: 0.16, bump: 1, tone: 1, rough: 1 },
  cloth: { layer: DETAIL.rubber, tile: 0.05, bump: 1, rough: 0.82 },
  leather: { layer: DETAIL.rubber, tile: 0.09, bump: 0.7, tone: 0.8, rough: 0.68 },
  matt: { rough: 0.6 },
  satin: { rough: 0.38 },
  // playground
  asphalt: { layer: DETAIL.asphalt, tile: 1.5, bump: 0.55, tone: 1, rough: 1 },
  concrete: { layer: DETAIL.concrete, tile: 2.6, bump: 1, tone: 1, rough: 1 },
  barrier: { layer: DETAIL.concrete, tile: 1.7, bump: 1, tone: 1, rough: 1 },
  facade: { layer: DETAIL.concrete, tile: 7.8, bump: 1, tone: 1, rough: 1 },
  steel: { layer: DETAIL.metal, tile: 0.6, bump: 1, tone: 1, rough: 1, metal: 0.9 },
  line: { layer: DETAIL.asphalt, tile: 2.2, bump: 1, rough: 0.62, bias: 1 },
  cone: { rough: 0.55 },
  wall: { rough: 0.8, metal: 0.2 },
  container: { layer: DETAIL.concrete, tile: 2.9, bump: 0.3, tone: 1, rough: 0.8 },
};
export const SURFACE = Object.fromEntries(Object.keys(TABLE).map((name, i) => [name, i]));
export const SURFACE_COUNT = Object.keys(TABLE).length;

/** The table for the shader, three vec4 per surface: (layer, 1 / tile, bump, tone) (rough, metal, coat, env) (art, repeat, bias, 0). */
export function surfaceData() {
  return new Float32Array(Object.values(TABLE).flatMap((row) => {
    const s = { ...plain, ...row };
    return [s.layer, 1 / s.tile, s.bump, s.tone, s.rough, s.metal, s.coat, s.env, s.art, s.repeat, s.bias, 0];
  }));
}

/** What Builder.set() takes: a surface and a colour. A colour named in LIVERY is looked up each time, because the player may change it. */
export const mat = (surface, color = 0xffffff) => {
  if (!(surface in SURFACE)) throw new Error(`no surface called ${surface}`);
  if (typeof color === 'string' && !(color in LIVERY)) throw new Error(`no colour called ${color}`);
  return { surface: SURFACE[surface], get color() { return typeof color === 'string' ? LIVERY[color] : color; } };
};
