// The air: haze over distance, and what the shadows take out of it. haze() lights all air as if nothing stood in the sun, so every profile looks alike;
// the shafts then only take away the light of the air that lies in shadow, and nothing where there is none.
import { BLOCKS, UNIT, screen, target } from './gl.js';
import { FOG_DENSITY } from './look.js';
import { SHADOW_GLSL } from './shadows.js';

/** How much air lies before a point d metres away, near the ground: far * (near + deep * far * far), far = d * FOG_DENSITY. Light behind it is dimmed by its exponential. */
export const AIR = { near: 0.18, deep: 1.5 };

/**
 * vec3 haze(vec3 light, vec3 way, float distance): light that comes through the air. way: from the eye to the point, any length; distance: metres to it along uAhead, so 1 / gl_FragCoord.w. In every profile.
 * The dust near the ground shines in the sun: dust(d) is how much of it lies in the first d metres, sunlitAir(ahead) what each metre adds, ahead: cosine between the way of looking and the sun; 10 m up it is a third of that.
 */
export const HAZE_GLSL = `
float dust(float d) { return d * d / (d + 8. + d * d * .017); } // none on the nearest things, so black stays black; and it never outshines the sky
vec3 sunlitAir(float ahead) { float k = 1. - .7 * ahead; return uSunColor.rgb * (1.7e-4 / (k * k)); }
vec3 haze(vec3 light, vec3 way, float distance) {
  way *= distance / dot(way, uAhead.xyz);
  float d = length(way), ahead = dot(way, uSun.xyz) / d, far = d * ${FOG_DENSITY};
  float low = exp2(-.018 * max(abs(uEye.y) + uEye.y + way.y, 0.)), glow = max(1.8 * ahead - .8, 0.); // low: for the height halfway; the eye of the mirror picture is under the ground
  float clear = exp(-low * far * (${AIR.near} + ${AIR.deep} * far * far));
  vec3 through = clear + clear * (1. - clear) * vec3(.17, 0, -.2); // blue goes first: what is dark turns blue, what is white turns warm
  low *= low; glow *= glow;
  vec3 sky = uFog.rgb + vec3(1., .94, .76) * (1.7 * glow * glow); // what sky.js draws at the horizon, so that the land ends without an edge
  return mix(sky, light, through) + through * sunlitAir(ahead) * (low * low * dust(d));
}`;

/** vec3 scene(vec2 uv): the picture, with the shadows in the air if the profile has them. vec3 sceneBeside(vec2 uv): next to the place of the last scene(), with the air of that place. */
export const SCENE_GLSL = ({ fog }) => `
uniform highp sampler2D uScene;
${fog ? 'uniform mediump sampler2D uShafts;\nvec3 shaded = vec3(0);' : ''}
vec3 sceneBeside(vec2 uv) { return ${fog ? 'max(textureLod(uScene, uv, 0.).rgb - shaded, 0.)' : 'textureLod(uScene, uv, 0.).rgb'}; }
vec3 scene(vec2 uv) { ${fog ? 'shaded = textureLod(uShafts, uv, 0.).rgb; ' : ''}return sceneBeside(uv); }`;

// Steps along the ray, shorter ones near the eye. Each pixel of a square of 3 x 3 looks a ninth of a step further than the one before; the blur over 3 x 3 puts them together again.
const MARCH = (quality, { fog, cascades } = quality) => `${BLOCKS}${HAZE_GLSL}${SHADOW_GLSL(quality)}
uniform highp sampler2D uDepth;
out vec4 air; // dust in shadow, distance
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec3 ray = rayOf(vUv), from = sunPlace(uEye.xyz, ${cascades - 3}), along = sunPlace(uEye.xyz + ray, ${cascades - 3}) - from; // the wide map round the bike is sharp enough
  float far = distanceOf(texelFetch(uDepth, at, 0).r), end = min(far, 90.), size = length(ray), start = (float((at.x % 3) * 3 + (at.y + at.x) % 3) + .5) / 9., sum = 0., before = 0.;
  if (ray.y > 0.) end = min(end, 25. / ray.y); // no dust up there
  for (int i = 0; i < ${fog}; i++) {
    float s = (float(i) + start) * ${(1 / fog).toFixed(6)}, t = end * s * s, next = float(i + 1) * ${(1 / fog).toFixed(6)}, upto = dust(end * next * next * size);
    vec3 p = from + along * t;
    int c = ${cascades - 3};
    if (max(abs(p.x - .5), abs(p.y - .5)) > .49) { vec3 world = uEye.xyz + ray * t; c = stillAt(world); p = sunPlace(world, c); }
    sum += (1. - shadowTap(p, c, vec2(0))) * step(max(abs(p.x - .5), abs(p.y - .5)), .49) * exp2(-.144 * max(uEye.y + ray.y * t, 0.)) * (upto - before);
    before = upto;
  }
  air = vec4(sum, far, 0, 1);
}`;
// Along an outline the farther side counts, one pixel over it: read at full size, the air behind the black bike then reaches up to it without a pale seam.
const SMOOTH = `${BLOCKS}${HAZE_GLSL}
uniform highp sampler2D uWork;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(uWork, 0) - 1;
  vec2 air[9];
  float far = 0., sum = 0., all = 0.;
  for (int i = 0; i < 9; i++) { air[i] = texelFetch(uWork, clamp(at + ivec2(i % 3, i / 3) - 1, ivec2(0), last), 0).rg; far = max(far, air[i].g); }
  for (int i = 0; i < 9; i++) { float k = max(1. - 6. * (far - air[i].g) / air[i].g, .001); sum += air[i].r * k; all += k; }
  color = vec4(sunlitAir(dot(normalize(rayOf(vUv)), uSun.xyz)) * (sum / all), 1.);
}`;

/** Draws uShafts: the light that is missing from the picture because the air before it lies in shadow. */
export function createShafts(gl, quality) {
  const rough = target(gl, [[UNIT.uWork, gl.RG16F]]), into = target(gl, [[UNIT.uShafts, gl.R11F_G11F_B10F]]);
  const march = screen(gl, MARCH(quality)), smooth = screen(gl, SMOOTH);
  let found;
  return {
    resize(w, h) {
      rough.resize(w / 2, h / 2); into.resize(w / 2, h / 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rough.buffer);
      found = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    draw() {
      rough.bind(); march.draw();
      gl.activeTexture(gl.TEXTURE0 + UNIT.uWork); gl.bindTexture(gl.TEXTURE_2D, found); // the unit is shared: others have used it since
      into.bind(); smooth.draw();
    },
  };
}
