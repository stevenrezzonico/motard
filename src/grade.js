// From light to colours on the screen: exposure, film curve and grading. The last step of every picture.
import { BLOCKS, screen } from './gl.js';
import { LIT_GLSL } from './blur.js';
import { GLOW_GLSL } from './bloom.js';
import { PHOTO_BLOCK } from './photo/block.js';
import { UNSHARP_GLSL } from './photo/lens.js';

/** vec3 grade(vec3 light): linear light to display colour, sRGB-coded, 0 to 1. `fast` runs it for every surface pixel, the others once per picture. */
export const GRADE_GLSL = `
vec3 grade(vec3 c) {
  c = max(c * uSunColor.w, 0.);
  float top = max(c.r, max(c.g, c.b)), calm = 1. / (1. + top);
  vec4 x = vec4(mix(vec3(top), c, .97 + .03 * calm), top); // the brighter, the closer to white, as on film
  vec4 k = (x + .085) / (x * (x + .231) + .153); // x * k is the film curve; its foot is soft, so that shade keeps something to see
  // The curve for each channel alone turns blue sky to cyan and orange to yellow, the same factor for all three turns them purple and pink: a mix of both keeps them.
  c = pow(x.rgb * mix(k.rgb, k.aaa, calm), vec3(1. / 2.4)) * 1.055 - .055;
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, .82 + .18 * smoothstep(0., .2, top)); // darks have less colour
  return clamp(c * (1. + vec3(.05, 0., -.09) * (l - .25) * (1. - l)), 0., 1.); // cool shadows, warm lights, white stays white
}`;

/** The same for `photo`, after a film: every layer takes in some of its neighbours' light, so that what is bright pales the way it does in a photo; black keeps its shapes, and white comes slowly. */
const FILM_GLSL = `
vec3 grade(vec3 c) {
  const vec3 SPILL = vec3(.0423, .0784, .0792);
  c = max(c * uSunColor.w * vec3(.75, .785, .81), 0.); // a camera finds the afternoon sun whiter than it is
  c = c * .8 + dot(c, SPILL);
  c = min(c * (24.91 * c + .97) / (c * (23.56 * c + 8.29) + 1.), 1.);
  c = mix(c * 12.92, pow(c, vec3(1. / 2.4)) * 1.055 - .055, step(.0031308, c));
  c = (c - dot(c, SPILL)) * 1.25;
  c = mix(c, c * c * (3. - 2. * c), .3 * smoothstep(0., .4, c)); // a little more contrast, as a camera gives, but black suits and black bikes keep their shapes
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, 1.17 - .32 * (1. - smoothstep(0., .35, l)));
  c.b -= max(c.b - max(c.r, c.g), 0.) * .5 * (1. - smoothstep(.15, .45, l)); // the blue of the sky lies in all shade: an eye does not see it, so a good photo shows half of it
  return clamp(c * (1. + vec3(1, 0, -1) * (.04 * smoothstep(.2, .7, l) * (1. - l) - .03 * (1. - smoothstep(0., .5, l)))), 0., 1.);
}`;

// What the sun does in the lens, if it is seen: a veil over all, and six faint rays from the blades of the aperture. off: from the middle, in heights of the picture.
const SUN_GLSL = `
vec3 sunInLens(vec2 off, float seen) {
  vec3 sun = (uViewProj * vec4(uSun.xyz, 0.)).xyw;
  seen *= smoothstep(.4, .8, dot(uAhead.xyz, uSun.xyz));
  if (seen < .001) return vec3(0);
  vec2 at = sun.xy / sun.z * .5 * vec2(uSize.x * uSize.w, 1.), to = off - at;
  float far = dot(to, to), rays = 0.;
  for (float i = 0.; i < 3.; i++) rays += exp(-abs(dot(to, vec2(cos(i * 1.0472 + .3), sin(i * 1.0472 + .3)))) * 260.);
  return uSunColor.rgb * seen * (1.3e-4 / (1.003 - dot(normalize(rayOf(vUv)), uSun.xyz)) + rays * 4e-4 / (far + .004));
}`;

const RANDOM = `
uniform mediump sampler2D uLens, uSpare2;
float random(uvec3 v) { // pcg3d
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z;
  return float(v.x >> 8u) / 16777215.;
}`;
const PLAIN = `
  c = c * (sharp * (1. - own) / (own * (1. - sharp))) + glow(vUv);
  vec2 off = (vUv - .5) * vec2(uSize.x * uSize.w, 1.);
  float lens = 1. + .1 * dot(off, off), noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  color = vec4(grade(c / (lens * lens)) + (noise - .5) / 255., 1.);
}`;
const PHOTO = `
  vec2 off = (vUv - .5) * vec2(uSize.x * uSize.w, 1.), aside = (vUv - .5) * dot(off, off) * .0006; // red and blue do not meet at the far corners
  c = vec3(litBeside(vUv + aside).r, c.g, litBeside(vUv - aside).b) * (sharp * (1. - own) / (own * (1. - sharp)));
  if (uFilm.x > 0.) { // where the outline of something sharp passes, it stays: no soft light from behind may lie on it
    vec4 soft = textureLod(uLens, vUv, 0.);
    c = mix(c, soft.rgb, max(clamp(unsharp(nearest) * 1.3 - .1, 0., 1.), soft.a));
  }
  vec2 measured = texelFetch(uSpare2, ivec2(0), 0).xy;
  c = mix(c, glow(vUv), .03) + sunInLens(off, measured.y);
  float lens = 1. + .1 * dot(off, off);
  c = grade(c * exp2(measured.x) / (lens * lens));
  // Grain: mostly in the middle tones, another in every picture. It also hides the steps between the colours of the screen.
  uvec3 place = uvec3(gl_FragCoord.xy, uTurn.x);
  float l = dot(c, vec3(.3, .6, .1)), grain = random(place) + random(place + 1000u) - 1.;
  color = vec4(c + grain * (1. + 10. * l * (1. - l)) / 255., 1.);
}`;

/** Draws the finished picture on the page: sharpened, a little darker to the corners, graded, and with noise of half a step, so that the sky shows no bands. In `photo` also with what the lens did to it: see lens.js and bloom.js. */
export function createGrade(gl, quality) {
  const { photo } = quality, last = screen(gl, `${BLOCKS}${photo ? PHOTO_BLOCK + UNSHARP_GLSL : ''}${LIT_GLSL(quality)}${GLOW_GLSL(quality)}${photo ? FILM_GLSL + SUN_GLSL + RANDOM : GRADE_GLSL}
out vec4 color;
float bright(vec3 c) { float v = max(dot(c, vec3(.3, .6, .1)), 0.); return v / (1. + v); } // below 1, so that the sun leaves no ring
float beside(float x, float y) { return bright(litBeside(vUv + vec2(x, y) * uSize.zw)); }
void main() {
  // Joining the samples of a pixel softens fine detail. Sharpen where the contrast is low, and never past the darkest and the brightest neighbour.
  vec3 c = lit(vUv);
  vec4 near = vec4(beside(1., 0.), beside(-1., 0.), beside(0., 1.), beside(0., -1.));
  float own = max(bright(c), 1e-4), low = min(own, min(min(near.x, near.y), min(near.z, near.w))), high = max(own, max(max(near.x, near.y), max(near.z, near.w)));
  float w = -.1 * sqrt(min(low, 1. - high) / high), sharp = clamp((own + w * dot(near, vec4(1))) / (1. + 4. * w), low, high);${photo ? PHOTO : PLAIN}`);
  return { draw() { last.draw(); } };
}
