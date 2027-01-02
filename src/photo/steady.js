// A steady picture: each one is moved by a part of a pixel and put together with those before it, so that no edge and no glint flickers.
import { EARLY_GLSL } from '../early.js';
import { BLOCKS, UNIT, screen, target } from '../gl.js';
import { PHOTO_BLOCK, photo } from './block.js';

const ROUND = 8; // pictures until the places within a pixel come again
const radical = (i, base) => { let sum = 0; for (let k = 1 / base; i; i = Math.floor(i / base), k /= base) sum += i % base * k; return sum; };
const PLACES = Array.from({ length: ROUND }, (_, i) => [2, 3].map((base) => radical(i + 1, base) - 0.5)); // Halton's points, in pixels from the middle

const JOIN_FS = `${BLOCKS}${PHOTO_BLOCK}${EARLY_GLSL}
uniform highp sampler2D uScene, uBefore;
uniform float uLeast; // the share the new picture has at least
out vec4 steady; // light, 1 / distance
// Put together as it will look on the screen: a glint a hundred times as bright as white counts as white, or it would come and go with every picture. Brightness, orange to blue, green to purple.
vec3 toned(vec3 c) { c = clamp(c, 0., 500.); c /= 1. + uSunColor.w * max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(.25, .5, .25)), (c.r - c.b) * .5, dot(c, vec3(-.25, .5, -.25))); }
vec3 light(vec3 t) { float k = t.x - t.z; vec3 c = max(vec3(k + t.y, t.x + t.z, k - t.y), 0.); return c / max(1. - uSunColor.w * max(c.r, max(c.g, c.b)), 1e-3); }
vec3 before(float x, float y) { return toned(textureLod(uBefore, vec2(x, y) * uSize.zw, 0.).rgb); }
const float K = -.75;
/** Catmull and Rom's curve through the middles of the pixels: sharp again after any number of moves. */
vec3 sharpBefore(vec2 uv) {
  vec2 at = uv * uSize.xy, mid = floor(at - .5) + .5, f = at - mid, a = K * f * (1. - f) * (1. - f), d = K * f * f * (1. - f), b = 1. + f * f * ((K + 2.) * f - K - 3.), c = 1. - a - b - d, bc = b + c;
  vec2 low = mid - 1., high = mid + 2., in2 = mid + c / bc;
  vec4 side = vec4(bc.x * a.y, a.x * bc.y, d.x * bc.y, bc.x * d.y);
  float own = bc.x * bc.y;
  return (before(in2.x, in2.y) * own + before(in2.x, low.y) * side.x + before(low.x, in2.y) * side.y + before(high.x, in2.y) * side.z + before(in2.x, high.y) * side.w) / (own + side.x + side.y + side.z + side.w);
}
vec2 curve(vec2 x) { x = abs(x); return mix(K * (((x - 5.) * x + 8.) * x - 4.), ((K + 2.) * x - K - 3.) * x * x + 1., lessThan(x, vec2(1))); } // the same curve, by the distance
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy), last = ivec2(uSize.xy) - 1, nearest = here;
  float own = texelFetch(uDepth, here, 0).r, depth = own, all = 0.;
  vec3 now = vec3(0), mean = vec3(0), square = vec3(0), least = vec3(9), most = vec3(-9);
  for (int i = 0; i < 9; i++) {
    ivec2 o = ivec2(i % 3, i / 3) - 1, at = clamp(here + o, ivec2(0), last);
    vec3 c = toned(texelFetch(uScene, at, 0).rgb);
    vec2 w = curve(vec2(o) - uJitter.xy * uSize.xy); // what stands there belongs so far from the middle of this pixel
    now += c * w.x * w.y; all += w.x * w.y; mean += c; square += c * c; least = min(least, c); most = max(most, c);
    float d = texelFetch(uDepth, at, 0).r;
    if (d < depth) { depth = d; nearest = at; }
  }
  now = clamp(now / all, least, most); mean /= 9.; // the curve swings over at hard edges
  if (distanceOf(own) < 1.1 * distanceOf(depth)) { depth = own; nearest = here; }
  // where it was: at an edge the nearer thing tells, so that its soft rim goes with it
  vec2 uv = (vec2(nearest) + .5) * uSize.zw;
  float far = distanceOf(depth);
  vec4 was = uLastViewProj * vec4(rayOf(uv) * (depth < 1. ? far : 1.) + (depth < 1. ? uEye.xyz : vec3(0)), depth < 1. ? 1. : 0.);
  vec2 moved = uv - .5 - was.xy / was.w * .5, told = texelFetch(uEarly, nearest, 0).zw;
  if (depth < 1. && length((told - moved) * uSize.xy) > .5) moved = told; // it moves by itself; for the rest the way from its depth is the finer one
  vec2 from = vUv - moved;
  float fast = length(moved * uSize.xy), share = mix(.06, .25, smoothstep(0., 2., fast));
  // what was there is believed as far as it fits to what stands around now
  vec3 old = sharpBefore(from), wide = sqrt(max(square / 9. - mean * mean, 0.)) * mix(1.75, 1., smoothstep(0., 4., fast)) + 1e-4, low = mean - wide, high = mean + wide;
  float moving = smoothstep(0., .1, fast);
  low = mix(low, max(low, least), moving); high = mix(high, min(high, most), moving);
  vec3 middle = (low + high) * .5, off = old - middle, beyond = abs(off) / ((high - low) * .5 + 1e-4);
  float bent = max(beyond.x, max(beyond.y, beyond.z));
  old = middle + off / max(bent, 1.);
  // It counts little if it had to be bent much for that, or is still far from what is here: a leaf or a blade in the wind has no way and no depth of its own.
  share = mix(share, .8, min(max(bent - 1., smoothstep(.4, .8, abs(now.x - old.x) / (most.x - least.x + .02))), 1.));
  // new in the picture: from beyond its rim, or from behind something, if all that was there is nearer than what is here now and where that was
  ivec2 at = ivec2(floor(from * uSize.xy - .5));
  float there = 1e3;
  for (int i = 0; i < 4; i++) there = min(there, texelFetch(uBefore, clamp(at + ivec2(i & 1, i >> 1), ivec2(0), last), 0).a);
  bool hidden = 1. / there < .85 * min(far, depth < 1. ? was.w : far);
  if (hidden || from != clamp(from, 0., 1.)) share = 1.;
  steady = vec4(light(mix(old, now, max(share, uLeast))), 1. / distanceOf(own));
}`;

const SHOW_FS = `${BLOCKS}${EARLY_GLSL}
uniform highp sampler2D uBefore;
out vec4 color;
float bright(ivec2 at) { float v = dot(texelFetch(uBefore, clamp(at, ivec2(0), ivec2(uSize.xy) - 1), 0).rgb, vec3(.3, .6, .1)) * uSunColor.w; return v / (1. + v); }
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uBefore, here, 0).rgb;
  // Averages take from the finest detail, and more where it moves and was read between the pixels again and again: give that back, but not at hard edges.
  vec4 near = vec4(bright(here + ivec2(1, 0)), bright(here - ivec2(1, 0)), bright(here + ivec2(0, 1)), bright(here - ivec2(0, 1)));
  float own = max(bright(here), 1e-4), low = min(own, min(min(near.x, near.y), min(near.z, near.w))), high = max(own, max(max(near.x, near.y), max(near.z, near.w)));
  float much = mix(.07, .2, smoothstep(0., 2., length(texelFetch(uEarly, here, 0).zw * uSize.xy))) * (1. - smoothstep(.3, .7, (high - low) / (high + low)));
  float sharp = clamp(own + much * (own * 4. - dot(near, vec4(1))), low * .85, min(high * 1.15, .999));
  c *= sharp * (1. - own) / (own * (1. - sharp));
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; // hides the steps of the format of uScene, 1.5 %, as in sky.js
  color = vec4(c + c * noise * vec3(.0156, .0156, .0312), 1.);
}`;

/** Works on uScene, right after the samples of its pixels are joined, and leaves the same, not yet sharpened, in uBefore for the next picture, in linear light: see bounce.js and probe.js. uBefore.a is 1 / distance, as in uShade. */
export function createSteady(gl) {
  const pair = [0, 1].map(() => target(gl, [[UNIT.uBefore, gl.RGBA16F]])), join = screen(gl, JOIN_FS), show = screen(gl, SHOW_FS);
  let width = 1, height = 1, count = 0, since = 0; // pictures in all, and since the last jump or change of size
  const read = (from) => { gl.activeTexture(gl.TEXTURE0 + UNIT.uBefore); gl.bindTexture(gl.TEXTURE_2D, from.textures[0]); };
  return {
    resize(w, h) { width = w; height = h; since = 0; for (const one of pair) one.resize(w, h); },
    /**
     * Before anything is drawn: moves the picture, by changing the Frame block. The matrix of the picture before gets the same move, so that the way from there to here has none of it;
     * and with uAhead rayOf() goes through what a pixel shows. Only what reads a picture by a direction has to add uJitter.xy itself.
     */
    move(frame, jump) {
      const place = PLACES[count = (count + 1) % ROUND], x = place[0] / width, y = place[1] / height, lastX = jump ? 0 : photo[0], lastY = jump ? 0 : photo[1];
      for (let i = 0; i < 16; i += 4) {
        frame[i] += 2 * x * frame[i + 3]; frame[i + 1] += 2 * y * frame[i + 3];
        frame[i + 16] += 2 * (x - lastX) * frame[i + 19]; frame[i + 17] += 2 * (y - lastY) * frame[i + 19];
      }
      for (let i = 0; i < 3; i++) frame[44 + i] -= 2 * (x * frame[36 + i] + y * frame[40 + i]);
      photo[2] = lastX; photo[3] = lastY; photo[0] = x; photo[1] = y;
    },
    draw(picture, jump) {
      since = jump ? 1 : since + 1;
      const old = pair[1], into = pair.reverse()[1];
      read(old); into.bind(); join.use(); gl.uniform1f(join.at.uLeast, 1 / since); join.draw();
      read(into); picture.bind(); show.draw();
    },
  };
}
