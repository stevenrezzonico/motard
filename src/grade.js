// From light to colours on the screen: exposure, film curve and grading. The last step of every picture.
import { BLOCKS, screen } from './gl.js';
import { LIT_GLSL } from './blur.js';
import { GLOW_GLSL } from './bloom.js';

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

/** Draws the finished picture on the page: sharpened, a little darker to the corners, graded, and with noise of half a step, so that the sky shows no bands. */
export function createGrade(gl, quality) {
  const last = screen(gl, `${BLOCKS}${LIT_GLSL(quality)}${GLOW_GLSL(quality)}${GRADE_GLSL}
out vec4 color;
float bright(vec3 c) { float v = max(dot(c, vec3(.3, .6, .1)), 0.); return v / (1. + v); } // below 1, so that the sun leaves no ring
float beside(float x, float y) { return bright(litBeside(vUv + vec2(x, y) * uSize.zw)); }
void main() {
  // Joining the samples of a pixel softens fine detail. Sharpen where the contrast is low, and never past the darkest and the brightest neighbour.
  vec3 c = lit(vUv);
  vec4 near = vec4(beside(1., 0.), beside(-1., 0.), beside(0., 1.), beside(0., -1.));
  float own = max(bright(c), 1e-4), low = min(own, min(min(near.x, near.y), min(near.z, near.w))), high = max(own, max(max(near.x, near.y), max(near.z, near.w)));
  float w = -.1 * sqrt(min(low, 1. - high) / high), sharp = clamp((own + w * dot(near, vec4(1))) / (1. + 4. * w), low, high);
  c = c * (sharp * (1. - own) / (own * (1. - sharp))) + glow(vUv);
  vec2 off = (vUv - .5) * vec2(uSize.x * uSize.w, 1.);
  float lens = 1. + .1 * dot(off, off), noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  color = vec4(grade(c / (lens * lens)) + (noise - .5) / 255., 1.);
}`);
  return { draw() { last.draw(); } };
}
