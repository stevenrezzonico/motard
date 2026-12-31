// How paint and tyre rubber lie on the ground: thin strips blended over it, the later over the earlier. How worn they are is worked out per pixel.
import { ID, mm } from './builder.js';
import { DETAIL, strongest } from './look.js';
import { DECK, HOLES, inside } from './park.js';
import { HILLY, bends, rise } from './terrain.js';
import { LOT } from './world.js';

const { hypot, max, min, round } = Math;

/** Collects strips as vertices and triangles, the way gl.js wants them. Builder can do that too, but it also looks for equal vertices, and that alone would take longer than all of this. */
export function Strips() {
  let W = new Uint32Array(7 << 15), F = new Float32Array(W.buffer), I = new Uint32Array(3 << 15), n = 0, t = 0, M = ID; // seven words a vertex
  const beyond = ([x, z]) => max(Math.abs(x), Math.abs(z)) > LOT - 0.7; // where the fence stands
  /** The runs of a strip that have ground under them, or null if all of it has. */
  function runs(points) {
    const at = points.map(([x, z]) => [M[0] * x + M[8] * z + M[12], M[2] * x + M[10] * z + M[14]]), near = HOLES.filter((h) => [[0, h.x0, h.x1], [1, h.z0, h.z1]].every(([k, a, b]) => at.some((p) => p[k] > a - 2) && at.some((p) => p[k] < b + 2)));
    if (!near.length && !at.some(beyond)) return null;
    const all = [[]];
    points.forEach((p, i) => {
      const q = points[i + 1] ?? p, [a, b] = [at[i], at[i + 1] ?? at[i]], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.2) || 1;
      for (let k = 0; k < n; k++) {
        const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        if (beyond([x, z]) || near.some((h) => inside(h, x, z).d > -DECK[h.name] - 0.06)) { if (all.at(-1).length) all.push([]); } else all.at(-1).push(p.map((v, j) => v + (q[j] - v) * t));
      }
    });
    return all.filter((run) => run.length > 1);
  }
  /** On a hill a strip needs a place every metre or so, or it would run through the ground. */
  function follow(points) {
    const at = points.map(([x, z]) => [M[0] * x + M[8] * z + M[12], M[2] * x + M[10] * z + M[14]]);
    if (!at.some(([x, z], i) => bends(x, z, i ? hypot(x - at[i - 1][0], z - at[i - 1][1]) : 1))) return points;
    return points.flatMap((p, i) => { const q = points[i + 1], m = q ? Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / 1.2) : 1; return Array.from({ length: m }, (_, k) => (k ? p.map((v, j) => v + (q[j] - v) * k / m) : p)); });
  }
  const twice = (a) => { const b = new Uint32Array(a.length * 2); b.set(a); return b; };
  return {
    /** Runs fn inside a transform that keeps level what is level. */
    in(m, fn) { const before = M; M = mm(M, m); fn(); M = before; },
    /**
     * Lays a strip along points [x, z, how much is left of it (0..1), y, half its width], in a paint made by look.js mat().
     * What the shader needs lies in the vertices: the normal is the way out to the side, U how far that is (-1 to 1 m), V a number of its own, the shade what is left.
     */
    strip(paint, all, seed) { for (const points of runs(all) ?? [all]) this.lay(paint, HILLY ? follow(points) : points, seed); },
    lay({ surface, color }, points, seed) {
      const last = points.length - 1, tint = color >> 16 | color & 0xff00 | (color & 255) << 16, v = round(seed * 65535) << 16;
      while ((n + 2 * last + 2) * 7 > W.length) { W = twice(W); F = new Float32Array(W.buffer); I = twice(I); }
      for (let i = 0; i <= last; i++) {
        const [x, z, left, y, half] = points[i], a = points[max(0, i - 1)], b = points[min(last, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), ox = (b[1] - a[1]) / l, oz = (a[0] - b[0]) / l;
        for (const s of [1, -1]) {
          const o = n++ * 7, px = x + s * ox * half, pz = z + s * oz * half, away = 127 * s;
          F[o] = M[0] * px + M[8] * pz + M[12]; F[o + 2] = M[2] * px + M[10] * pz + M[14]; F[o + 1] = HILLY ? y + rise(F[o], F[o + 2]) : y;
          W[o + 3] = round((M[0] * ox + M[8] * oz) * away) & 255 | (round((M[2] * ox + M[10] * oz) * away) & 255) << 16;
          W[o + 4] = round((0.5 + s * half / 2) * 65535) | v;
          W[o + 5] = tint | round(max(0, min(1, left)) * 255) << 24; W[o + 6] = surface; // on bone 0, the world
        }
        if (i) for (const k of [4, 1, 2, 4, 3, 1]) I[t++] = n - k;
      }
    },
    mesh: () => ({ vertices: W.buffer.slice(0, n * 28), indices: I.slice(0, t) }),
  };
}

/** For shaders.js, the end of the vertex shader: aOut is the way out to the side, the normal is up. */
export const MARK_VS = `
  { // From afar a line is thinner than a pixel and would break up into dots: here it grows by most of a pixel each way, and the pixels work out their share of paint.
    vec4 away = uViewProj * vec4(aOut, 0.);
    float edge = aUv.x * 2. - 1., grow = gl_Position.w > .1 ? min(.75 / max(length((away.xy - gl_Position.xy * away.w / gl_Position.w) * uSize.xy) * .5 / gl_Position.w, 1e-6), 5.) : 0.;
    gl_Position += away * grow;
    vToEye -= aOut * grow;
    vSpot = aPos.xz;
    vMark = vec4(edge + sign(edge) * grow, abs(edge), aColor.a, aUv.y);
    vColor.a = 1.;
  }
`;

export const MARK_FS = `
in vec4 vMark; // metres from the middle of the strip, half its width, how much is left of it, and a number of its own
in vec2 vSpot; // the place on the ground, before the strip grew: always one on the paint
float soft(vec2 p) { // soft noise, 0 to 1
  vec2 i = floor(p), f = p - i;
  vec4 h = fract(sin((i.x + vec4(0, 1, 0, 1)) * 12.9898 + (i.y + vec4(0, 0, 1, 1)) * 78.233) * 43758.5453);
  f *= f * (3. - 2. * f);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
/** How much of the pixel is under paint, or under rubber. stone: what shaders.js opened() gave of the asphalt below. */
float marked(bool paint, vec4 stone, inout vec3 albedo) {
  vec2 p = vSpot;
  float s = vMark.x, w = vMark.y, left = vMark.z, wide = max(length(vec2(dFdx(s), dFdy(s))), 1e-4), size = max(length(dFdx(p)), length(dFdy(p)));
  float share = clamp((min(s + .5 * wide, w) - max(s - .5 * wide, -w)) / wide, 0., 1.), close = clamp(1.4 - size * 7., 0., 1.);
  float high = clamp((.96 - sqrt(sqrt(max(stone.w - (${(strongest(DETAIL.asphalt) ** 2).toFixed(4)} - dot(vTangent, vTangent)) * dot(stone.yz, stone.yz), 0.)))) * 4.2, 0., 1.), // the bumps counted into the roughness come off
    broad = soft(p * mat2(.9, .5, -.5, .9) + vMark.w * 90.);
  if (paint) { // it goes first at the edges, from the tops of the stones, and where the wheels pass
    left -= .3 * textureLod(uDetail, vec3(p * ${0.5 / LOT} + .5, ${DETAIL.lot}), 0.).r;
    float rim = clamp(1.4 - wide * 40., 0., 1.) * (1. - smoothstep(0., .022, w - abs(s))), blur = .09 + min(size, .45);
    float thick = .5 + 1.9 * (.42 * broad + .3 * mix(.5, soft(p * mat2(9., 7., -7., 9.)), close) + .28 * (1. - high) - .5) - .45 * rim;
    float there = smoothstep(-blur, blur, thick - 1.14 + left);
    albedo *= .78 + .22 * smoothstep(0., .5, thick - 1.12 + left) + .1 * (soft(p * 3.1) - .5) - .2 * rim;
    return share * there * (.8 + .2 * left);
  }
  float streaks = mix(.5, soft(vec2(s * 85. + vMark.w * 60., (p.x + p.y) * .5)), clamp(1.5 - wide * 60., 0., 1.)), body = mix(1. - smoothstep(.35, 1., abs(s) / w), .6, clamp(wide / w, 0., 1.));
  return min(share * left * body * (.5 + .8 * streaks) * (.5 + .8 * high) * (.65 + .6 * broad), .92);
}`;
