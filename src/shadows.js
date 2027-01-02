// The sun's shadows: a stack of maps, each a box in sunlight. The last two share the whole world that never moves and are drawn once;
// the others go with the bike and are drawn for every picture, a small sharp one inside a wide one. `photo` has more of both kinds, see TIGHT, and reads them for the picture in photo/sun.js; sunlight() is then only for what has no place in that pass.
import { BLOCK, UNIT } from './gl.js';
import { SUN } from './look.js';
import { WIDER } from './map.js';
import { Vector3 } from './math.js';

const WORLD = 340 * WIDER, ASIDE = 150 * WIDER, BOXES = { 3: [30, WORLD, WORLD], 4: [14, 70, WORLD, WORLD] }; // metres a side, per number of cascades; the halves of the world lie ASIDE to either side of its middle. shortcut: on a lot WIDER times as wide the shadows beyond 14 to 30 m are as many times coarser, one more cascade when that shows
/** `photo`: the cascade that fits tightly round the bike and its rider, the last. */
export const BIKE = 8;
const TILE = 212 * WIDER, STEP = 207 * WIDER, NEXT = 2; // `photo` cuts the world into 3 x 2 smaller boxes that overlap a little, cascades 2 to 7
const TIGHT = [BOXES[4][0], BOXES[4][1], ...Array(BIKE - NEXT).fill(TILE), 3.2];
const BACK = 320 * WIDER, RANGE = 2 * BACK; // the sun's camera stands so many metres from the middle of its boxes
const right = new Vector3(0, 1, 0).cross(SUN).normalize(), up = new Vector3().crossVectors(SUN, right);
/** n points spread over a disc of radius 1, as GLSL: x, y, distance from the middle. power: 0.5 spreads them evenly, more draws them to the middle. */
export const disc = (n, power) => `vec3[](${Array.from({ length: n }, (_, k) => { const r = ((k + 0.5) / n) ** power, a = k * 2.39996 + 0.5; return `vec3(${[r * Math.cos(a), r * Math.sin(a), r].map((v) => v.toFixed(4))})`; })})`;

/** Real sunlight: search for what is in the way, then blur by how far away it is. sure: only 0 or 1 count, where nothing else is around; all between is .5. */
const SOFT = (soft, search, sure, texels = (k) => (k * Math.sqrt(soft)).toFixed(1)) => ` // texels: how wide a disc the samples fill without gaps
const vec3 LOOK[${search}] = ${disc(search, 0.7)}, BLUR[${soft}] = ${disc(soft, 0.5)};
/** Adds to found: how many of the places within \`reach\` texels are in the way of a part of the sun, and their distances. */
void search(vec3 p, int i, vec2 lean, float texel, float reach, inout vec2 found) {
  for (int k = 0; k < ${search}; k++) {
    vec3 o = LOOK[k] * reach;
    float far = (p.z - textureLod(uShadowRaw, vec3(p.xy + o.xy * TEXEL, i), 0.).r) * ${RANGE}. + dot(o.xy, lean) * texel;
    if (far > max(o.z - 2.5, 0.) * texel / SUN_WIDTH) found += vec2(1, far); // nearer things at this place leave the sun free
  }
}
float lightIn(int i, vec3 world, vec2 lean) {
  float texel, all = ${search}.;
  vec3 p = readAt(world, i, lean, texel);
  vec2 found = vec2(0);
  search(p, i, lean, texel, i == 1 ? ${texels(2)} : ${texels(1.4)}, found);
  float reach = texel * (i == 1 ? ${texels(2)} : ${texels(1.4)});
  if (i == 0) { // high things blur further than that: look for them in the wider map
    float wide;
    vec3 q = readAt(world, 1, lean, wide);
    search(q, 1, lean, wide, ${texels(2)}, found);
    reach = wide * ${texels(2)}; all *= 2.;
  }
  if (found.x == 0.) return 1.;
  float radius = found.y / found.x * SUN_WIDTH;
  if (found.x == all && radius < reach) return 0.;
  ${sure ? 'return .5;' : `if (i == 0 && radius > ${texels(1.4)} * texel) p = readAt(world, i = 1, lean, texel); // a wide blur needs no sharp map, and leaves no gaps between its samples in a coarse one
  radius = clamp(radius / texel, 1.5, ${texels(3)});
  float open = 0.;
  for (int k = 0; k < ${soft}; k++) { vec2 o = BLUR[k].xy * radius; open += tapAlong(p, i, lean, texel, o); }
  return clamp(open * ${(1 / soft).toFixed(6)}, .01, .99); // 0 and 1 are for places with nothing else around: see ao.js`}
}`;

/** A tent five texels wide, from nine filtered samples: edges without steps, the same at every place. */
const TENT = `
float lightIn(int i, vec3 world, vec2 lean) {
  float texel;
  vec3 p = readAt(world, i, lean, texel);
  vec2 at = p.xy / TEXEL + .5, f = fract(at), a = 4. - 3. * f, c = 1. + 3. * f;
  vec2 x[3] = vec2[](vec2(-2. + (3. - 2. * f.x) / a.x, a.x), vec2((3. + f.x) / 7., 7.), vec2(2. + f.x / c.x, c.x)), y[3] = vec2[](vec2(-2. + (3. - 2. * f.y) / a.y, a.y), vec2((3. + f.y) / 7., 7.), vec2(2. + f.y / c.y, c.y));
  float open = 0.;
  for (int j = 0; j < 3; j++) for (int k = 0; k < 3; k++) { vec2 o = vec2(x[k].x, y[j].x) - f; open += x[k].y * y[j].y * tapAlong(p, i, lean, texel, o); }
  return open / 144.;
}`;

/** From the sharp cascade into the wide one and on into the still ones; from one half of the world to the other nothing shows, as their texels lie on one grid. */
const BLEND = `
float sunlight(vec3 world, vec3 normal) {
  vec2 lean = leanOf(normal);
  int i = 0, side = stillAt(world);
  float edge = edgeOf(world, 0);
  if (edge > .48) {
    i = 1; edge = edgeOf(world, 1);
    float rim = edgeOf(world, side);
    if (edge > .48 && rim > .49) return 1.; // far hills need no search in a map that ends before them
    if (edge > .48) return mix(lightIn(side, world, lean), 1., smoothstep(.45, .49, rim));
  }
  float open = lightIn(i, world, lean);
  return edge > .42 ? mix(open, lightIn(i == 0 ? 1 : side, world, lean), smoothstep(.42, .48, edge)) : open;
}`;

/** The cheapest that shows no steps: one cascade and four filtered samples on a turned square. */
const FOUR = (cascades, photo) => `
float sunlight(vec3 world, vec3 normal) {
  int i = edgeOf(world, 0) < .48 ? 0 : ${cascades > 3 ? 'edgeOf(world, 1) < .48 ? 1 : ' : ''}stillAt(world);
  float texel;
  vec2 lean = leanOf(normal);
  vec3 p = readAt(world, i, lean, texel);
  float open = (tapAlong(p, i, lean, texel, vec2(.46, 1.38)) + tapAlong(p, i, lean, texel, vec2(1.38, -.46)) + tapAlong(p, i, lean, texel, vec2(-.46, -1.38)) + tapAlong(p, i, lean, texel, vec2(-1.38, .46))) * .25;
  return i > ${cascades - 3} ? mix(open, 1., ${photo ? 'rimOf(world)' : 'smoothstep(.45, .49, edgeOf(world, i))'}) : open; // beyond the map its last texels would reach on to the hills
}`;

/**
 * float sunlight(vec3 world, vec3 normal): how much of the sun reaches a point, 0 to 1. normal: the plain one of the surface.
 * vec3 sunPlace(vec3 world, int cascade): its place in a cascade's box, all three 0 to 1 inside.
 * float shadowTap(vec3 place, int cascade, vec2 texels): one filtered look into the map at a place from sunPlace, moved by some texels: 0 behind something, 1 free.
 * soft: samples, see quality.js; sure: for a pass that only wants to know where it is all sun or all shade: sunlight() is something between everywhere else.
 */
export const SHADOW_GLSL = ({ cascades, shadow, soft, sure, photo }) => `
layout(std140) uniform Shadows {
  vec4 uSunRight, uSunUp; // axes of the sun's camera
  vec4 uBox[${photo ? TIGHT.length : 4}];           // per cascade: offset of x, y and depth; 1 / its size
};
uniform highp sampler2DArrayShadow uShadow;
uniform highp sampler2DArray uShadowRaw;
const float TEXEL = ${(1 / shadow).toFixed(8)}, SUN_WIDTH = .009; // twice the real sun, in metres of blur either side per metre
vec3 sunPlace(vec3 world, int i) {
  return vec3(dot(world, uSunRight.xyz) * uBox[i].w + uBox[i].x, dot(world, uSunUp.xyz) * uBox[i].w + uBox[i].y, uBox[i].z - dot(world, uSun.xyz) * ${(1 / RANGE).toFixed(8)});
}
float shadowTap(vec3 p, int i, vec2 texels) { return textureGrad(uShadow, vec4(p.xy + texels * TEXEL, i, p.z), vec2(TEXEL, 0), vec2(0, TEXEL)); } // one texel a pixel: Macs with an AMD card take the logarithm of it
/** sunPlace, one texel's slope nearer to the sun so that a surface does not shade itself; close by not more than 3 texels, or a hood would throw no shadow on the shoulder it lies on. lean: how fast it falls away from the sun, m per m along both axes of the map. */
vec3 readAt(vec3 world, int i, vec2 lean, out float texel) {
  texel = TEXEL / uBox[i].w;
  vec3 p = sunPlace(world, i);
  float off = abs(lean.x) + abs(lean.y) + .3;
  p.z -= (i == 0${photo ? ` || i == ${BIKE}` : ''} ? min(off, 3.) : off) * texel * ${(1 / RANGE).toFixed(8)};
  return p;
}
/** shadowTap for a neighbour in the same sloping surface. */
float tapAlong(vec3 p, int i, vec2 lean, float texel, vec2 texels) { return shadowTap(p + vec3(0, 0, dot(texels, lean) * texel * ${(1 / RANGE).toFixed(8)}), i, texels); }
${photo ? `/** Which of the still cascades holds a place. */
int stillAt(vec3 world) { return ${NEXT + 1} + int(clamp(floor(dot(world, uSunRight.xyz) * ${(1 / STEP).toFixed(8)} + .5), -1., 1.)) + (dot(world, uSunUp.xyz) > 0. ? 3 : 0); }
/** 0 where the still cascades hold a place, 1 beyond them all. */
float rimOf(vec3 world) { return smoothstep(.96, .99, max(abs(dot(world, uSunRight.xyz)) / ${STEP + TILE / 2}., abs(dot(world, uSunUp.xyz)) / ${(STEP + TILE) / 2})); }` : `/** Which of the two still cascades holds a place: the odd one lies towards uSunRight. */
int stillAt(vec3 world) { return dot(world, uSunRight.xyz) > 0. ? ${cascades > 3 ? 3 : 1} : 2; }`}
/** How far out in its box, 0 to 0.5 at the rim. */
float edgeOf(vec3 world, int i) { vec2 from = abs(sunPlace(world, i).xy - .5); return max(from.x, from.y); }
vec2 leanOf(vec3 normal) { return vec2(dot(normal, uSunRight.xyz), dot(normal, uSunUp.xyz)) / max(dot(normal, uSun.xyz), .12); }
${soft > 4 && !photo ? (soft > 9 ? SOFT(soft, soft * 2 / 3 | 0, sure) : TENT) + BLEND : FOUR(cascades, photo)}`;

export function createShadows(gl, { cascades, shadow, photo }) {
  const sizes = photo ? TIGHT : BOXES[cascades], layers = sizes.length;
  const map = gl.createTexture(), raw = gl.createSampler();
  gl.activeTexture(gl.TEXTURE0 + UNIT.uShadow);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, shadow, shadow, layers);
  for (const [name, value] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE], ['COMPARE_MODE', gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl[`TEXTURE_${name}`], value);
  gl.activeTexture(gl.TEXTURE0 + UNIT.uShadowRaw); // the same map, read as plain depth
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, map);
  for (const name of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.samplerParameteri(raw, gl[name], gl.NEAREST);
  for (const name of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T']) gl.samplerParameteri(raw, gl[name], gl.CLAMP_TO_EDGE);
  gl.bindSampler(UNIT.uShadowRaw, raw);

  const data = new Float32Array(photo ? 8 + layers * 4 : 24), block = gl.createBuffer(), middle = new Vector3(), box = new Float32Array(16);
  box[15] = 1;
  data.set([...right.toArray(), 0, ...up.toArray(), 0]);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, BLOCK.Shadows, block);
  gl.bufferData(gl.UNIFORM_BUFFER, data, gl.DYNAMIC_DRAW);
  const boxes = sizes.map((size, i) => {
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, map, 0, i);
    return { size, buffer, still: size > 99 };
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let first = true;

  return {
    /** focus: what the camera looks after; ahead: the way it looks. programs: [solid, with holes], drawing with sunPlace(world, uCascade). casters(programs, box, close): draws all that throws a shadow into the box, a matrix as a camera has it, or without one only what never moves; close: with all the small parts of the bike. */
    draw(focus, ahead, programs, casters) {
      for (let i = 0; i < layers; i++) {
        const { size, still } = boxes[i], texel = size / shadow, o = 8 + i * 4;
        if (still && photo) { const row = i < NEXT + 3 ? -0.5 : 0.5; middle.copy(up).multiplyScalar(row * STEP).addScaledVector(right, ((i - NEXT) % 3 - 1) * STEP); }
        else if (still) middle.copy(right).setLength(i % 2 ? ASIDE : -ASIDE);
        else if (i === BIKE) { middle.copy(focus); middle.y += 0.3; } // from the ground to the helmet
        else middle.set(ahead.x, 0, ahead.z).setLength(size * (i ? 0.36 : 0.23)).add(focus);
        data[o] = 0.5 - Math.round(middle.dot(right) / texel) / shadow; // the boxes move in whole texels, so shadows do not crawl
        data[o + 1] = 0.5 - Math.round(middle.dot(up) / texel) / shadow;
        data[o + 2] = (middle.dot(SUN) + BACK) / RANGE;
        data[o + 3] = 1 / size;
      }
      gl.bindBuffer(gl.UNIFORM_BUFFER, block);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, data);
      gl.viewport(0, 0, shadow, shadow);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(0.5, 4);
      for (let i = 0; i < layers; i++) {
        const { buffer, still } = boxes[i];
        if (still && !first) continue;
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        for (const p of programs) if (p) { p.use(); gl.uniform1i(p.at.uCascade, i); }
        if (still) { casters(programs); continue; }
        const o = 8 + i * 4;
        for (let row = 0; row < 2; row++) { for (let k = 0; k < 3; k++) box[row + k * 4] = data[row * 4 + k] * 2 * data[o + 3]; box[12 + row] = data[o + row] * 2 - 1; }
        casters(programs, box, i === BIKE);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      first = false;
    },
  };
}
