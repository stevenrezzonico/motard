// Bloom: very bright light spills over its edges, and the sun over the whole picture, as in a lens and in the eye.
import { BLOCKS, UNIT, screen, target } from './gl.js';
import { LIT_GLSL } from './blur.js';

/** vec3 glow(vec2 uv): the light to add to the picture. */
export const GLOW_GLSL = ({ bloom }) => (bloom ? `
uniform mediump sampler2D uGlow;
vec3 glow(vec2 uv) { return textureLod(uGlow, uv, 0.).rgb; }` : 'vec3 glow(vec2 uv) { return vec3(0); }');

// One step down: thirteen points of the bigger picture, at(x, y) in its pixels, make five boxes that overlap, so that nothing flickers on its way from pixel to pixel.
// In the first step a box counts the less the brighter it is: a glint one pixel wide must not flash.
const HALVE = (first) => `
float peak(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec4 box(vec3 a, vec3 b, vec3 c, vec3 d, float share) {
  vec3 mean = (a + b + c + d) * .25;
  return vec4(mean, 1.) * share${first ? ' / (1. + peak(mean))' : ''};
}
void main() {${first ? '\n  lit(vUv);' : ''}
  vec3 a = at(-2., 2.), b = at(0., 2.), c = at(2., 2.), d = at(-2., 0.), e = at(0., 0.), f = at(2., 0.), g = at(-2., -2.), h = at(0., -2.), i = at(2., -2.);
  vec4 sum = box(at(-1., 1.), at(1., 1.), at(-1., -1.), at(1., -1.), .5) + box(a, b, d, e, .125) + box(b, c, e, f, .125) + box(d, e, g, h, .125) + box(e, f, h, i, .125);
  color = vec4(${first ? 'spill(sum.rgb / sum.a)' : 'sum.rgb'}, 1.);
}`;
const FROM_WORK = `
uniform mediump sampler2D uWork;
out vec4 color;
vec3 at(float x, float y) { return textureLod(uWork, vUv + vec2(x, y) / vec2(textureSize(uWork, 0)), 0.).rgb; }`;

/** Draws uGlow from lit(). */
export function createBloom(gl, quality) {
  const levels = Array.from({ length: quality.bloom }, (_, i) => target(gl, [[i ? UNIT.uWork : UNIT.uGlow, gl.R11F_G11F_B10F]])); // each half the size of the one before
  // No threshold: the brighter the light, the larger the share that spills, or the sky would wash out what is black. The clamp keeps one broken or endless pixel from spreading.
  const first = screen(gl, `${BLOCKS}${LIT_GLSL(quality)}
out vec4 color;
float peak(vec3 c);
vec3 at(float x, float y) { return clamp(litBeside(vUv + vec2(x, y) * uSize.zw), 0., 300.); }
vec3 spill(vec3 c) { float p = peak(c); return c * (${(0.3 / quality.bloom).toFixed(4)} * p * p / (p * p + 9.)); }${HALVE(true)}`);
  const halve = screen(gl, FROM_WORK + HALVE(false));
  const widen = screen(gl, `${FROM_WORK}
void main() { color = vec4((at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.) + (at(-1., 0.) + at(1., 0.) + at(0., -1.) + at(0., 1.)) * 2. + at(0., 0.) * 4.) / 16., 1.); }`);
  // The sun's glare falls off with the angle from it, also from a sun just out of the picture: then the nearest edge tells whether something hides it.
  const glare = screen(gl, `${BLOCKS}
uniform highp sampler2D uDepth;
out vec4 color;
void main() {
  vec3 sun = (uViewProj * vec4(uSun.xyz, 0.)).xyw;
  float seen = 0.;
  if (sun.z > 0.) for (float i = .5; i < 16.; i++) // points in a disc a little wider than the sun: it fades behind a mast
    seen += step(1., textureLod(uDepth, sun.xy / sun.z * .5 + .5 + vec2(cos(i * 2.4) * uSize.y * uSize.z, sin(i * 2.4)) * sqrt(i) * .006, 0.).r) / 16.;
  seen *= smoothstep(.4, .8, dot(uAhead.xyz, uSun.xyz));
  color = vec4(uSunColor.rgb * seen * 1e-4 / (1.003 - dot(normalize(rayOf(vUv)), uSun.xyz)), 1.);
}`);
  const read = (level) => gl.bindTexture(gl.TEXTURE_2D, level.textures[0]);
  return {
    resize(w, h) { levels.forEach((level, i) => level.resize(w / (2 << i), h / (2 << i))); },
    draw() {
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork);
      levels[0].bind(); first.draw();
      for (let i = 1; i < levels.length; i++) { levels[i].bind(); read(levels[i - 1]); halve.draw(); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      glare.draw(); // into the smallest, and up from there with the rest
      for (let i = levels.length - 1; i--;) { levels[i].bind(); read(levels[i + 1]); widen.draw(); }
      gl.disable(gl.BLEND);
    },
  };
}
