// The sun and its shadows in `photo`, worked out once for every pixel of the early pass: sharp where a thing stands, softer the further away it is from its shadow.
import { EARLY_GLSL } from '../early.js';
import { BLOCKS, UNIT, screen, target } from '../gl.js';
import { BIKE, SHADOW_GLSL, disc } from '../shadows.js';
import { PHOTO_BLOCK } from './block.js';

const LOOKS = 12, TAPS = 16;

/**
 * float sunAt(vec3 world, vec3 normal, float wide): how much of the sun reaches a point of the picture, 0 to 1. To paste after SHADOW_GLSL. wide: how far it is to the next pixel, as a share of the distance.
 * uSunlit is r: that light, g: 1 / distance, 0 where the surface itself is turned away. At an edge the point goes by the neighbour that lies as far away as itself; a thing too thin to have one asks the map.
 */
export const SUN_GLSL = `
uniform highp sampler2D uSunlit;
float sunAt(vec3 world, vec3 normal, float wide) {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec2 best = texelFetch(uSunlit, here, 0).rg;
  float off = abs(best.g / gl_FragCoord.w - 1.);
  if (off < .002 + .6 * wide) return best.r;
  for (int i = 0; i < 4; i++) {
    vec2 s = texelFetch(uSunlit, here + (i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5)), 0).rg;
    float far = abs(s.g / gl_FragCoord.w - 1.);
    if (far < off) { off = far; best = s; }
  }
  return off < .003 + 1.6 * wide ? best.r : sunlight(world, normal);
}`;

/** uWork: the light, 1 / distance, and how much of it SMOOTH may take from the neighbours: nothing where the edge of a shadow is sharp. */
const LOOK = (quality) => `${BLOCKS}${PHOTO_BLOCK}${EARLY_GLSL}${SHADOW_GLSL(quality)}
out vec4 sun;
const float WIDTH = .0047; // half the sun's disc: metres of blur either side, per metre between a thing and its shadow
const vec3 LOOK[${LOOKS}] = ${disc(LOOKS, 1.2)}, SPOT[${TAPS}] = ${disc(TAPS, 0.5)};
vec2 inPixel(int k, vec2 dice) { return fract(vec2(.7549, .5698) * float(k) + dice) - .5; }
/** Adds to found: how many of the places within reach, in metres, hide a part of the sun, and how far away they are. */
void search(vec3 world, int i, vec2 lean, float reach, mat2 turn, mat2 pixel, vec2 dice, inout vec2 found) {
  float texel, size = uBox[i].w;
  vec3 p = readAt(world, i, lean, texel);
  for (int k = 0; k < ${LOOKS}; k++) {
    vec2 o = turn * LOOK[k].xy * reach + pixel * inPixel(k, dice);
    float far = (p.z - textureLod(uShadowRaw, vec3(p.xy + o * size, i), 0.).r) * 640. + dot(o, lean);
    if (far > max(LOOK[k].z * reach - 1.5 * texel, 0.) / WIDTH) found += vec2(1, far); // nearer things at this place leave the sun free
  }
}
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy), k = here & 3;
  float depth = texelFetch(uDepth, here, 0).r, d = distanceOf(depth);
  sun = vec4(1, 0, 0, 1);
  if (depth == 1.) return;
  vec3 ray = rayOf(vUv), n = unpackNormal(texelFetch(uEarly, here, 0).xy), world = uEye.xyz + ray * d;
  sun = vec4(0, 1. / d, 0, 1);
  if (dot(n, uSun.xyz) < -.1) { sun.g = 0.; return; }

  // Each pixel of a 4 x 4 block looks at places of its own, others in every picture.
  float cell = (float(((k.x + k.y & 3) << 2) + k.x) + .5) / 16., dice = fract(cell + uTurn.x * .618034), a = dice * 6.2832;
  vec2 dice2 = fract(vec2(cell, cell * 4.) + uTurn.x * vec2(.7549, .5698));
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a)), pixel; // pixel: what one covers of the surface, as the sun sees it, in metres
  vec2 lean = leanOf(n);
  float level = min(dot(n, ray), -.03);
  for (int i = 0; i < 2; i++) {
    vec3 step1 = (i == 0 ? uRight.xyz * uSize.z : uUp.xyz * uSize.w) * 2., on = d * (step1 - ray * (dot(n, step1) / level));
    pixel[i] = vec2(dot(on, uSunRight.xyz), dot(on, uSunUp.xyz));
  }

  // From one map to the next some pixels change over before the others.
  int i = edgeOf(world, ${BIKE}) < .48 - .05 * dice ? ${BIKE} : edgeOf(world, 0) < .49 - .05 * dice ? 0 : edgeOf(world, 1) < .49 - .03 * dice ? 1 : stillAt(world);
  float texel = TEXEL / uBox[i].w;
  if (i == ${BIKE}) world += n * .0025; // the flat faces of a round thing lie that deep under its smooth shape
  vec2 found = vec2(0);
  search(world, i, lean, texel * (i == ${BIKE} ? 24. : i == 0 ? 20. : 8.), turn, pixel, dice2, found);
  if (i == ${BIKE} || i == 0) search(world, 1, lean, .4, turn, pixel, dice2, found); // high things blur further than that
  sun.r = 1.;
  if (found.x > 0.) {
    float radius = found.y / found.x * WIDTH;
    if (i == ${BIKE} && radius > 14. * texel) { i = 0; texel = TEXEL / uBox[i].w; } // a wide blur needs no sharp map, and would leave gaps between its samples in one
    if (i == 0 && radius > 14. * texel) i = 1;
    vec3 p = readAt(world, i, lean, texel);
    radius = max(radius, texel);
    float open = 0.;
    for (int k = 0; k < ${TAPS}; k++) {
      vec2 o = turn * SPOT[k].xy * radius + pixel * inPixel(k, dice2);
      open += shadowTap(p + vec3(o * uBox[i].w, dot(o, lean) * ${(1 / 640).toFixed(8)}), i, vec2(0));
    }
    sun.r = mix(open * ${(1 / TAPS).toFixed(6)}, 1., rimOf(world)); // as in sunlight()
    sun.b = smoothstep(1.5, 4., radius / max(length(pixel[0]), length(pixel[1])));
  }

  // What is too small for the map, and the foot of things, where the map must leave a gap: a few steps towards the sun through the picture itself.
  float fine = 2. * d * length(uUp.xyz) * uSize.w, reach = clamp(texel * 5., .03, .5);
  if (sun.r == 0. || reach < 3. * fine) return;
  vec4 from = uViewProj * vec4(world + n * (fine + .002), 1.), to = uViewProj * vec4(uSun.xyz * reach, 0.);
  for (int k = 0; k < 8; k++) {
    float t = (float(k) + dice) / 8.;
    vec4 at = from + to * t;
    float over = at.w - distanceOf(textureLod(uDepth, at.xy / at.w * .5 + .5, 0.).r);
    if (over > .001 * d && over < reach * .7) { sun.r *= smoothstep(.5, 1., t); break; }
  }
}`;

const SMOOTH = `${BLOCKS}${EARLY_GLSL}
uniform highp sampler2D uWork;
out vec4 sunlit;
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec3 own = texelFetch(uWork, here, 0).rgb;
  sunlit = vec4(own.rg, 0, 1);
  if (own.g == 0.) return;
  float d = 1. / own.g;
  vec3 n = unpackNormal(texelFetch(uEarly, here, 0).xy);
  vec2 size = vec2(textureSize(uWork, 0)), uv;
  vec3 sum = vec3(own.r, 1, own.b) * .01, s;
  float level = dot(n, rayOf(vUv)) * d, thick = .01 + .01 * d;
  for (int i = 0; i < 4; i++) { // the whole 4 x 4 block round the pixel, without what lies far from the plane of the point
    uv = vec2(here + ivec2(i & 1, i >> 1) * 2 - 1) / size; s = textureLod(uWork, uv, 0.).rgb;
    sum += vec3(s.r, 1, s.b) * max(1. - abs(dot(n, rayOf(uv)) / max(s.g, 1e-5) - level) / thick, 0.);
  }
  sunlit.r = mix(own.r, sum.x / sum.y, max(own.b, sum.z / sum.y)); // the neighbours count too: in a thin shadow some pixels found nothing in the way
}`;

/** Draws uSunlit, after the early pass and the shadow maps. */
export function createSun(gl, quality) {
  const raw = target(gl, [[UNIT.uWork, gl.RGBA16F]]), into = target(gl, [[UNIT.uSunlit, gl.RG16F]]), look = screen(gl, LOOK(quality)), smooth = screen(gl, SMOOTH);
  return {
    resize(w, h) { raw.resize(w, h); into.resize(w, h); },
    draw() {
      raw.bind(); look.draw();
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, raw.textures[0]);
      into.bind(); smooth.draw();
    },
  };
}
