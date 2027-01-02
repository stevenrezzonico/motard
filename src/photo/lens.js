// What a lens does to the light before it is graded: only what lies as far away as the bike is sharp, everything else a little less, as in a picture taken with an open aperture.
import { LIT_GLSL } from '../blur.js';
import { BLOCKS, UNIT, screen, target } from '../gl.js';
import { PHOTO_BLOCK, photo } from './block.js';

const STOP = 2; // f-number, on a sensor 24 mm high: with a wide lens hardly anything is soft, close up or with a long one much is
const MOST = 14; // the largest radius of a point that is out of focus, in pixels of the half picture at 1080 lines
const TAPS = 20; // per pixel; the last step puts nine pixels together, each with taps of its own

/** float unsharp(float depth): the radius a point spreads over, in pixels of a picture half the size; below 0 for what is nearer than the focus. Needs the blocks. */
export const UNSHARP_GLSL = `
float unsharp(float depth) {
  float near = 1. / distanceOf(depth);
  return clamp(uFilm.x * (max(uFilm.z - near, 0.) - max(near - uFilm.y, 0.)), -${MOST}., ${MOST}.) * uSize.y * ${(1 / 1080).toFixed(6)};
}`;

/** Sets uFilm. frame: the Frame block; the length of its uUp is half the height of the picture 1 m away. far: metres to what is to be sharp, along the way the camera looks; the whole bike is then. Nearer than half a metre, as for the cameras the rider wears, all is sharp. */
export function focusOn(frame, far) {
  photo[12] = far > 0.5 ? 0.0015 / STOP / (frame[40] ** 2 + frame[41] ** 2 + frame[42] ** 2) * 1080 : 0;
  far = Math.max(far, 0.5);
  const deep = Math.min(far * 0.22, 0.6);
  photo[13] = 1 / (far - deep); photo[14] = 1 / (far + deep);
}

// Half the size: the light, and in a how far it spreads. Of four pixels only the farthest count, so that the black bike does not get into the picture behind it.
const PART_FS = (quality) => `${BLOCKS}${PHOTO_BLOCK}${LIT_GLSL(quality)}${UNSHARP_GLSL}
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy) * 2, last = textureSize(uDepth, 0) - 1;
  lit(vUv);
  float wide[4], most = -99., all = 0.;
  for (int i = 0; i < 4; i++) { wide[i] = unsharp(texelFetch(uDepth, min(at + ivec2(i & 1, i >> 1), last), 0).r); most = max(most, wide[i]); }
  color = vec4(0);
  for (int i = 0; i < 4; i++) { float k = max(1. - 2. * (most - wide[i]), 0.); color.rgb += clamp(litBeside((vec2(at + ivec2(i & 1, i >> 1)) + .5) * uSize.zw), 0., 300.) * k; all += k; }
  color = vec4(color.rgb / all, most);
}`;

const ACROSS = 60; // tiles
// For every tile how far the nearest thing around it spreads: it may reach over what is sharp.
const TILE_FS = `
uniform mediump sampler2D uSpare;
out vec4 most;
void main() {
  most = vec4(0, 0, 0, 1);
  for (int i = 0; i < 64; i++) most.r = max(most.r, -textureLod(uSpare, vUv + (vec2(i & 7, i >> 3) - 3.5) * ${(2.4 / ACROSS / 8).toFixed(6)} * vec2(1, ${(16 / 9).toFixed(4)}), 0.).a);
}`;

// color.a: how much of the sharp picture is covered by what is nearer than the focus. Below 0 where nothing is out of focus.
const SPREAD_FS = `
uniform mediump sampler2D uSpare, uSpare2;
out vec4 color;
float covers(float wide) { return clamp(-wide * 1.3 - .2, 0., 1.); } // not all at once, or a line would cross the ground where it begins
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uSpare, 0) - 1;
  vec4 own = texelFetch(uSpare, at, 0), back = vec4(own.rgb, 1) * step(.1, own.a), front = vec4(0);
  float reach = max(abs(own.a), textureLod(uSpare2, vUv, 0.).r), over = covers(own.a), cover = 0.;
  color = vec4(own.rgb, back.a + over > 0. ? over : -1.);
  if (reach < .9) return;
  float turn = float((at.x % 3) * 3 + (at.y + at.x) % 3);
  for (int i = 0; i < ${TAPS}; i++) {
    float far = sqrt((float(i) + (turn + .5) / 9.) / ${TAPS}.) * reach, angle = float(i) * 2.39996 + turn * .698;
    vec4 c = texelFetch(uSpare, clamp(at + ivec2(round(vec2(cos(angle), sin(angle)) * far)), ivec2(0), last), 0);
    float wide = max(abs(c.a), .7), k = clamp(wide - far + 1., 0., 1.);
    if (c.a < -.1) { float w = k * reach * reach / (wide * wide + wide + .33); front += vec4(c.rgb, 1) * w; cover += w * covers(c.a) / ${TAPS}.; }
    if (own.a < 0. ? c.a > own.a * .5 : c.a > .1) back += vec4(c.rgb, 1) * (own.a < 0. ? 1. : k);
  }
  float share = back.a > 0. ? min(front.a / ${TAPS}., 1.) : 1.;
  color = back.a + front.a > 0. ? vec4(mix(back.rgb / max(back.a, 1e-3), front.rgb / max(front.a, 1e-3), share), max(min(cover, 1.), over)) : vec4(0, 0, 0, -1);
  if (over > 0.) color = mix(vec4(own.rgb, over), color, smoothstep(.9, 1.8, reach));
}`;

const JOIN_FS = `
uniform mediump sampler2D uWork;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uWork, 0) - 1;
  color = vec4(0);
  float all = 0.;
  for (int i = 0; i < 9; i++) {
    vec4 c = texelFetch(uWork, clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), last), 0);
    float there = step(0., c.a); // what is sharp lends no light, but takes some, for the picture is read between its pixels
    color += vec4(c.rgb * there, max(c.a, 0.)); all += there;
  }
  color = vec4(color.rgb / max(all, 1.), color.a / 9.);
}`;

/** Draws uLens from lit(): the picture out of focus, and in a how much of it lies before what is in focus. Leaves the half picture in uSpare, for the glow. */
export function createLens(gl, quality) {
  const part = target(gl, [[UNIT.uSpare, gl.RGBA16F]]), tiles = target(gl, [[UNIT.uSpare2, gl.R16F]]), rough = target(gl, [[UNIT.uWork, gl.RGBA16F]]), into = target(gl, [[UNIT.uLens, gl.RGBA16F]]);
  const take = screen(gl, PART_FS(quality)), find = screen(gl, TILE_FS), spread = screen(gl, SPREAD_FS), join = screen(gl, JOIN_FS);
  const show = (unit, { textures: [texture] }) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); };
  return {
    resize(w, h) { for (const t of [part, rough, into]) t.resize(w / 2, h / 2); tiles.resize(ACROSS, Math.min(ACROSS * h / w, 1024)); },
    draw() {
      part.bind(); take.draw(); show(UNIT.uSpare, part);
      if (!photo[12]) return; // all is sharp: nobody reads uLens
      tiles.bind(); find.draw(); show(UNIT.uSpare2, tiles);
      rough.bind(); spread.draw(); show(UNIT.uWork, rough);
      into.bind(); join.draw();
    },
  };
}
