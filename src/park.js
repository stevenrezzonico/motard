// The stunt park: bowls, pools, banked and high walls, loops, corkscrews, full pipes and pits, as the map has them, plus exact contact queries like those of world.js. No DOM, no rendering.
import { MAP } from './map.js';
import { clamp, hypot } from './math.js';
import { POOL_R, along, inside, poolFloor, poolFoot } from './pieces.js';

export * from './pieces.js';
const { sin, cos, abs, min, max, atan2, sqrt, round, PI, sign } = Math, TAU = 2 * PI;

/** pieces: what one rides on. holes: in the ground. posts: upright, one can run into them. feet: blocks of concrete. All as pieces.js makes them. */
export const { pieces: PARK, holes: HOLES, posts: POSTS, feet: FEET } = MAP;
/** Where one rides in: { x, z, yaw, width of the lane, text on it }. */
export const LANES = MAP.objects.filter((o) => o.type === 'lane');

/** Height of a part that is no steeper than upright. */
const rise = (p, u) => (p.R ? p.cy - p.k * sqrt(max(0, p.R * p.R - (u - p.cu) ** 2)) : p.y0 + p.ty / p.tu * (u - p.u0));

// ---- queries ----
let U = 0, V = 0, SX = 0, SZ = 1; // of `place`: where a point is in the space of a piece, and the world's x and z of the way along its u. Across, v grows along (SZ, -SX).
function place(p, x, z) {
  const dx = x - p.x, dz = z - p.z;
  if (!p.out) { SX = p.sin; SZ = p.cos; U = dx * SX + dz * SZ; V = dx * SZ - dz * SX; return; }
  const far = hypot(dx, dz);
  if (far < 1e-6) { SX = p.sin; SZ = p.cos; } else { SX = p.out * dx / far; SZ = p.out * dz / far; }
  U = p.out * (far - p.r);
  const turn = atan2(dx, dz) - p.yaw;
  V = p.out * (turn - TAU * round(turn / TAU)) * p.r;
}

const near = { d: 0, s: 0, nu: 0, ny: 1, past: 0 };
/** The nearest point of one part to (U, y): signed distance, where on the profile, the normal, and by how much the point lies past an end (< 0: before the start). */
function nearest(q, y) {
  if (q.R) {
    const du = U - q.cu, dy = y - q.cy, far = hypot(du, dy) || 1e-9, mid = (q.a0 + q.a1) / 2, half = abs(q.a1 - q.a0) / 2;
    let a = atan2(q.k * du, -q.k * dy);
    a += TAU * round((mid - a) / TAU);
    const over = abs(a - mid) - half;
    if (over > 0) {
      near.past = (a - mid) * q.k > 0 ? over * q.R : -over * q.R;
      a = mid + sign(a - mid) * half;
    } else near.past = 0;
    near.nu = -sin(a); near.ny = cos(a);
    near.d = near.past ? (du + q.k * q.R * near.nu) * near.nu + (dy + q.k * q.R * near.ny) * near.ny : q.k * (q.R - far);
    near.s = q.s0 + (a - q.a0) * q.k * q.R;
  } else {
    const du = U - q.u0, dy = y - q.y0, t = du * q.tu + dy * q.ty;
    near.past = t < 0 ? t : t > q.l ? t - q.l : 0;
    near.nu = -q.ty; near.ny = q.tu;
    near.d = du * near.nu + dy * near.ny;
    near.s = q.s0 + clamp(t, 0, q.l);
  }
}
/** Height of a solid piece above the ground at U, -Infinity beside it. */
function top(p) {
  if (abs(V) > p.width / 2 || U < p.u0 || U > p.u1) return -Infinity;
  for (const q of p.prims) if (U <= (q.R ? q.cu + q.k * q.R * sin(q.a1) : q.u0 + q.tu * q.l)) return rise(q, U);
  return p.y1;
}

/** The nearest place on the wall or the floor of a pool to a point d metres inside its edge; (ix, iz): the way inwards. */
function basin(h, x, y, z, d, ix, iz, out) {
  const R = POOL_R, { depth, slope } = poolFloor(h, x, z), rise = R - depth, foot = poolFoot(depth), a = foot - d, b = rise - y;
  if (a > 0) {
    if (a * rise > b * foot) { // beyond the end of the bend: the edge itself, which is no piece of the park, as at the bowl: a wheel that rolls over it must not take the bike round with it
      const gap = hypot(d, y) || 1e-9;
      out.d = gap; out.x = ix * d / gap; out.y = y / gap; out.z = iz * d / gap;
      return;
    }
    const far = hypot(a, b) || 1e-9, across = a / far, up = b / far, tilt = slope * (up - across * rise / foot); // the bend moves with the floor
    out.x = across * ix + tilt * h.sin; out.y = up; out.z = across * iz + tilt * h.cos;
    const long = hypot(hypot(out.x, up), out.z);
    out.d = (R - far) / long; out.x /= long; out.y /= long; out.z /= long;
  } else { const l = hypot(1, slope); out.d = (y + depth) / l; out.x = slope / l * h.sin; out.y = 1 / l; out.z = slope / l * h.cos; }
  out.on = h.on; out.fx = out.x; out.fy = out.y; out.fz = out.z;
}

/** Goes on where `contact` of world.js ends: out holds the nearest surface so far, `best` metres away. Adds out.on, the piece, and with it fx, fy, fz: which way its face looks there, on its edge too, where the normal turns round the edge. */
export function parkContact({ holes, pieces }, x, y, z, out, best) {
  for (const h of holes) {
    if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) continue;
    const { d, x: ix, z: iz } = inside(h, x, z);
    if (d <= 0) continue;
    if (h.name === 'pool') { basin(h, x, y, z, d, ix, iz, out); return out; }
    out.d = y - h.floor; out.x = 0; out.y = 1; out.z = 0; best = abs(out.d); // the ground is gone; what is left of it is its edge
    const gap = hypot(d, y);
    if (y > 0.05 * gap && gap < best) { best = out.d = gap; out.x = ix * d / gap; out.y = y / gap; out.z = iz * d / gap; }
  }
  for (const p of pieces) {
    place(p, x, z);
    if (!p.thin && top(p) > 0) best = Infinity; // the flat ground is buried here
    for (const q of p.prims) {
      nearest(q, y);
      let { d, nu, ny } = near, gap = abs(d);
      if (abs(V - p.slope * near.s) > p.width / 2 * (p.slope ? sqrt(1 + p.slope * p.slope) : 1)) continue;
      if (d < 0 && (p.thin ? d < -p.thin : y > 0 && U > p.u1)) continue; // on the far side of a shell, or behind the back wall, there is air
      if (near.past) { // past an end: push away from the edge itself
        if (d < 0) continue;
        const e = along(q, near.past > 0 ? q.l : 0);
        gap = hypot(U - e.u, y - e.y);
        const eu = (U - e.u) / gap, ey = (y - e.y) / gap;
        if (eu * nu + ey * ny < 0.05) continue;
        d = gap; nu = eu; ny = ey;
      }
      if (d < 0 && p.thin) gap = -1; // within the shell nothing else counts
      if (gap >= best) continue;
      best = gap;
      out.d = d; out.x = nu * SX; out.y = ny; out.z = nu * SZ; out.on = p; out.fx = near.nu * SX; out.fy = near.ny; out.fz = near.nu * SZ;
    }
  }
  return out;
}

/** Top of what stands at (x, z), or the floor of the hole there; h: what world.js found. Shells overhead do not count. */
export function parkHeight({ holes, pieces }, x, z, h) {
  for (const hole of holes) {
    const { d } = inside(hole, x, z);
    if (d <= 0) continue;
    h = hole.floor;
    if (hole.name === 'pool') { const { depth } = poolFloor(hole, x, z); h = POOL_R - depth - sqrt(POOL_R ** 2 - max(0, poolFoot(depth) - d) ** 2); }
  }
  for (const p of pieces) if (!p.thin) { place(p, x, z); h = max(h, top(p)); }
  return h;
}

/** No body gets further than this into the ground from above, m; what lies deeper came through an upright face, and `parkWalls` pushes it back out. */
export const DEEPEST = 0.4;

/** The outsides of shells, the sides of solid pieces and the cliffs against a sphere: calls hit(nx, ny, nz, depth) for each overlap. */
export function parkWalls({ holes, pieces }, x, y, z, r, hit) {
  if (y < 0) for (const h of holes) if (h.cliff) { const { d, x: ix, z: iz } = inside(h, x, z); if (d > (y < -DEEPEST ? -1 : 0) && d < r) hit(ix, 0, iz, r - d); } // what is deep behind the cliff came through it
  for (const p of pieces) {
    place(p, x, z);
    if (p.thin) {
      const wide = p.slope ? sqrt(1 + p.slope * p.slope) : 1;
      for (const q of p.prims) {
        nearest(q, y);
        if (abs(near.past) > r || near.d > r || near.d < -p.thin - r) continue;
        const beside = (V - p.slope * near.s) / wide, over = max(0, abs(beside) - p.width / 2);
        if (near.d > (over ? min(r - 0.1, 0.1) : 0)) continue; // on the side one rides on, the tyres deal with it; they roll over a low step
        const out = near.d - clamp(near.d, -p.thin, 0), l = Math.hypot(out, over);
        if (l >= r) continue;
        const nu = near.nu, ny = near.ny;
        if (l < 1e-6) { hit(-nu * SX, -ny, -nu * SZ, r); continue; }
        const kn = out / l, kv = sign(beside) * over / l;
        hit((kn * nu * SX + kv * SZ), kn * ny, (kn * nu * SZ - kv * SX), r - l);
      }
      continue;
    }
    const half = p.width / 2, sx = SX, sz = SZ, v = V, u = U;
    if (u < p.u0 || u > p.u1 + r || abs(v) > half + r) continue;
    U = clamp(u, p.u0, p.u1); V = 0;
    if (top(p) < y + 0.1 || y < 0) continue; // the wall of the bowl has only earth behind it
    const side = half + r - abs(v), back = p.u1 + r - u;
    if (min(side, back) > r + 0.3) continue; // so deep inside it came through the surface
    if (side <= back) hit(sign(v) * sz, 0, -sign(v) * sx, side); else hit(sx, 0, sz, back);
  }
}
