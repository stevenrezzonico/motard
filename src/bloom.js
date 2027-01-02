// Bloom: very bright light spills over its edges, and the sun over the whole picture, as in a lens and in the eye.
// In `photo` all light spills alike, as in a real lens: a small share of it over ever wider rings. What is left of the picture at the smallest size also measures the light, for the exposure.
import { BLOCKS, UNIT, screen, target } from './gl.js';
import { LIT_GLSL } from './blur.js';

const WIDER = 0.72; // in `photo`: how much of the light goes to each ring, against the one half as wide
const USUAL = '-2.65', LEAN = '.3'; // the usual light of a picture, as a logarithm to base 2, and how much of the way from any other to it the exposure makes up for

/** vec3 glow(vec2 uv): the light to add to the picture; in `photo` the picture itself, spread wide, with as much light as it has. */
export const GLOW_GLSL = ({ bloom, photo }) => (bloom ? `
uniform mediump sampler2D uGlow;
vec3 glow(vec2 uv) { return textureLod(uGlow, uv, 0.).rgb${photo ? ` * ${((1 - WIDER) / (1 - WIDER ** bloom)).toFixed(4)}` : ''}; }` : 'vec3 glow(vec2 uv) { return vec3(0); }');

// One step down: thirteen points of the bigger picture, at(x, y) in its pixels, make five boxes that overlap, so that nothing flickers on its way from pixel to pixel.
// In the first step a box counts the less the brighter it is: a glint one pixel wide must not flash.
const HALVE = (first, plain) => `
float peak(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec4 box(vec3 a, vec3 b, vec3 c, vec3 d, float share) {
  vec3 mean = (a + b + c + d) * .25;
  return vec4(mean, 1.) * share${first ? ' / (1. + peak(mean))' : ''};
}
void main() {${first && !plain ? '\n  lit(vUv);' : ''}
  vec3 a = at(-2., 2.), b = at(0., 2.), c = at(2., 2.), d = at(-2., 0.), e = at(0., 0.), f = at(2., 0.), g = at(-2., -2.), h = at(0., -2.), i = at(2., -2.);
  vec4 sum = box(at(-1., 1.), at(1., 1.), at(-1., -1.), at(1., -1.), .5) + box(a, b, d, e, .125) + box(b, c, e, f, .125) + box(d, e, g, h, .125) + box(e, f, h, i, .125);
  color = vec4(${first ? plain ? 'sum.rgb / sum.a' : 'spill(sum.rgb / sum.a)' : 'sum.rgb'}, 1.);
}`;
const FROM = (picture) => `
uniform mediump sampler2D ${picture};
out vec4 color;
vec3 at(float x, float y) { return textureLod(${picture}, vUv + vec2(x, y) / vec2(textureSize(${picture}, 0)), 0.).rgb; }`, FROM_WORK = FROM('uWork');

// How much of a disc a little wider than the sun nothing hides, 0 to 1: it fades behind a mast.
const SEEN = `
  vec3 sun = (uViewProj * vec4(uSun.xyz, 0.)).xyw;
  float seen = 0.;
  if (sun.z > 0.) for (float i = .5; i < 16.; i++)
    seen += step(1., textureLod(uDepth, sun.xy / sun.z * .5 + .5 + vec2(cos(i * 2.4) * uSize.y * uSize.z, sin(i * 2.4)) * sqrt(i) * .006, 0.).r) / 16.;`;

/** Draws uGlow from lit(); in `photo` from uSpare, which lens.js leaves, and into uSpare2 one pixel: x: stops of light to add or take, y: how much of the sun is seen. */
export function createBloom(gl, quality) {
  const { photo } = quality, levels = Array.from({ length: quality.bloom }, (_, i) => target(gl, [[i ? UNIT.uWork : UNIT.uGlow, gl.R11F_G11F_B10F]])); // each half the size of the one before
  // No threshold: the brighter the light, the larger the share that spills, or the sky would wash out what is black. The clamp keeps one broken or endless pixel from spreading.
  const first = screen(gl, photo ? FROM('uSpare') + HALVE(true, true) : `${BLOCKS}${LIT_GLSL(quality)}
out vec4 color;
float peak(vec3 c);
vec3 at(float x, float y) { return clamp(litBeside(vUv + vec2(x, y) * uSize.zw), 0., 300.); }
vec3 spill(vec3 c) { float p = peak(c); return c * (${(0.3 / quality.bloom).toFixed(4)} * p * p / (p * p + 9.)); }${HALVE(true)}`);
  const halve = screen(gl, FROM_WORK + HALVE(false));
  const widen = screen(gl, `${FROM_WORK}
void main() { color = vec4((at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.) + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(0., 0.) * 4.) / ${photo ? (16 / WIDER).toFixed(4) : '16.'}, 1.); }`);
  // The sun's glare falls off with the angle from it, also from a sun just out of the picture: then the nearest edge tells whether something hides it.
  const glare = !photo && screen(gl, `${BLOCKS}
uniform highp sampler2D uDepth;
out vec4 color;
void main() {${SEEN}
  seen *= smoothstep(.4, .8, dot(uAhead.xyz, uSun.xyz));
  color = vec4(uSunColor.rgb * seen * 1e-4 / (1.003 - dot(normalize(rayOf(vUv)), uSun.xyz)), 1.);
}`);
  // The exposure leans towards a middle grey, but only a little: shade stays darker than the sun. Logarithms, so that a small bright thing counts no more than a small dark one.
  const light = photo && target(gl, [[UNIT.uSpare2, gl.RGBA16F]]), measure = photo && screen(gl, `${BLOCKS}
uniform highp sampler2D uDepth;
uniform mediump sampler2D uWork;
out vec4 color;
void main() {${SEEN}
  float sum = 0., all = 0.;
  for (int i = 0; i < 144; i++) {
    vec2 at = (vec2(i % 16, i / 16) + .5) / vec2(16, 9), off = at * 2. - 1.;
    float k = exp(-1.5 * dot(off, off));
    sum += k * log2(clamp(dot(textureLod(uWork, at, 0.).rgb, vec3(.2126, .7152, .0722)), .002, 1.)); all += k;
  }
  color = vec4(clamp((${USUAL} - sum / all) * ${LEAN}, -.5, .5), seen, 0, 1);
}`);
  const read = (level) => gl.bindTexture(gl.TEXTURE_2D, level.textures[0]);
  return {
    resize(w, h) { const part = photo ? 4 : 2; levels.forEach((level, i) => level.resize(w / (part << i), h / (part << i))); if (photo) light.resize(1, 1); },
    /** dt: seconds since the last picture, jump: it was of another place. For `photo`. */
    draw(dt, jump) {
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork);
      levels[0].bind(); first.draw();
      for (let i = 1; i < levels.length; i++) { levels[i].bind(); read(levels[i - 1]); halve.draw(); }
      gl.enable(gl.BLEND);
      if (photo) { // what was there fades into the new: the exposure takes a second or two, the sun behind a mast a moment
        const t = dt || 1 / 60;
        gl.blendColor(jump ? 1 : 1 - Math.exp(-t / 1.2), jump ? 1 : 1 - Math.exp(-t / 0.06), 1, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE_MINUS_CONSTANT_COLOR);
        light.bind(); read(levels[levels.length - 1]); measure.draw();
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      if (!photo) glare.draw(); // into the smallest, and up from there with the rest
      for (let i = levels.length - 1; i--;) { levels[i].bind(); read(levels[i + 1]); widen.draw(); }
      gl.disable(gl.BLEND);
      if (photo) { gl.activeTexture(gl.TEXTURE0 + UNIT.uSpare2); read(light); }
    },
  };
}
