// The shape of the ground and what it is made of, worked out once from a map that asks for it: hills, jumps and banked corners as heights on a fine grid, and how far it is from there to the edge of the asphalt and of the dirt.
// map.js calls it while it reads the map; terrain.js answers questions about the one in play.
import { clamp, hypot } from './math.js';
import { frame } from './pieces.js';

const { abs, ceil, floor, max, min, sign, sqrt } = Math;
const CELL = 0.5; // metres from one place of the grid to the next; on a large lot without hills as many places do as on a small one, for only straight edges lie there
export const FAR = 4; // metres: beyond that it does not matter how far an edge is
export const TILE = 8; // places a side of the squares that know whether they are flat
const BANK = 0.8; // how steep the sides of a jump are: earth does not hold more
const SHOULDER = 1.2; // metres by which the dirt of a track is wider than its asphalt
/** Metres by which its kerbs reach beyond its asphalt; and whether it has them from one place of its line to the next: in corners, where they are paved. */
export const KERB = 0.95, kerbed = (p, q) => max(abs(p.bend), abs(q.bend)) > 0.028 && !p.dirt && !q.dirt;
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

/** Height of the side view of a jump at u metres from its foot, 0 before and behind it. */
function profileAt({ prims, length }, u) {
  if (u <= 0 || u >= length) return 0;
  const p = prims.find((q) => u <= q.u1);
  return p.R ? p.R - sqrt(max(0, p.R * p.R - u * u)) : p.y0 + (p.y1 - p.y0) * (u - p.u0) / (p.u1 - p.u0);
}

/** Along a lap, in metres: how deep in its dirt each place lies, below 0 on its asphalt. */
function depths(line, long) {
  const ends = line.filter((p, i) => p.dirt !== line.at(i - 1).dirt);
  return line.map((p) => { const far = min(1e3, ...ends.map((q) => { const d = abs(p.s - q.s); return min(d, long - d); })); return p.dirt ? far : -far; });
}

/** objects: laid out, jumps with their side view. ground: what lies where nothing else does. Returns { cell: metres from one place of the grid to the next, n: places a side, height, flat, paved, soil }, each of the last four null where the map has none of it, or null if it has nothing of the kind. */
export function relief({ objects, ground }, lot) {
  const all = (type) => objects.filter((o) => o.type === type), hills = all('hill'), mounds = all('mound'), areas = all('area'), tracks = all('track');
  const earthen = tracks.some(({ line }) => line.some((p) => p.dirt)), covered = ground === 'grass' || !!areas.length || !!mounds.length || earthen, raised = !!hills.length || !!mounds.length || tracks.some((t) => t.banks), cell = raised || tracks.length ? CELL : CELL * lot / 160, n = 2 * lot / cell + 1;
  if (!covered && !raised) return null;
  const field = (v = 0) => new Float32Array(n * n).fill(v), earth = field(), paved = field(ground === 'grass' ? -FAR : FAR), soil = field(-FAR);
  /** Calls visit(place of the grid, x, z) for all within a box. */
  const over = (x0, x1, z0, z1, visit) => {
    const first = (v) => max(0, ceil((v + lot) / cell)), last = (v) => min(n - 1, floor((v + lot) / cell));
    for (let j = first(z0); j <= last(z1); j++) for (let i = first(x0); i <= last(x1); i++) visit(j * n + i, i * cell - lot, j * cell - lot);
  };
  /** The same for all round something, with the way from it: ahead, and to its left. */
  const round = ({ x, z, yaw }, reach, visit) => { const s = Math.sin(yaw), c = Math.cos(yaw); over(x - reach, x + reach, z - reach, z + reach, (k, px, pz) => visit(k, (px - x) * s + (pz - z) * c, (px - x) * c - (pz - z) * s)); };

  for (const o of areas) {
    const [wide, long] = o.size;
    round(o, hypot(wide, long) / 2 + FAR, (k, u, v) => {
      const d = clamp(min(wide / 2 - abs(v), long / 2 - abs(u)), -FAR, FAR), [here, other] = o.ground === 'dirt' ? [soil, paved] : [paved, soil];
      here[k] = max(here[k], d); other[k] = min(other[k], max(-d, -FAR));
    });
  }
  for (const { line, long, width, banks } of tracks) {
    const half = width / 2, reach = half + 6, m = line.length, near = field(reach), place = field(), along = depths(line, long);
    const tight = line.map((p) => sign(p.bend) * smooth((abs(p.bend) - 0.028) / 0.04)), mean = tight.map((_, i) => { let sum = 0; for (let k = -4; k <= 4; k++) sum += tight[(i + k + m) % m] / 9; return sum; });
    line.forEach((p, i) => {
      const q = line[(i + 1) % m], dx = q.x - p.x, dz = q.z - p.z, square = dx * dx + dz * dz;
      over(min(p.x, q.x) - reach, max(p.x, q.x) + reach, min(p.z, q.z) - reach, max(p.z, q.z) + reach, (k, x, z) => {
        const t = clamp(((x - p.x) * dx + (z - p.z) * dz) / square, 0, 1), d = hypot(x - p.x - t * dx, z - p.z - t * dz);
        if (d < near[k]) { near[k] = d; place[k] = i + t; }
      });
    });
    over(-lot, lot, -lot, lot, (k, x, z) => {
      const d = near[k];
      if (d >= reach) return;
      const i = floor(place[k]) % m, t = place[k] - floor(place[k]), p = line[i], j = (i + 1) % m, deep = along[i] + (along[j] - along[i]) * t;
      const tar = clamp(min(half + (kerbed(p, line[j]) ? KERB : 0) - d, -deep), -FAR, FAR), dirt = clamp(min(half + SHOULDER - d, deep), -FAR, FAR); // the track lies over the areas, and a kerb holds a tyre as its asphalt does
      paved[k] = max(tar, min(paved[k], -dirt)); soil[k] = max(dirt, min(soil[k], -tar));
      const turn = mean[i] + (mean[j] - mean[i]) * t;
      if (!banks || deep <= 0 || !turn) return;
      const q = line[j], out = ((z - p.z - (q.z - p.z) * t) * p.tx - (x - p.x - (q.x - p.x) * t) * p.tz) * sign(turn), up = clamp((out - 0.1 * half) / (0.9 * half + 0.5), 0, 1); // a banked corner: ever steeper to the outside, and down again behind
      earth[k] = max(earth[k], banks * abs(turn) * min(1, deep / 6) * up * up * (1 - smooth((out - half - 1) / 3)));
    });
  }
  for (const o of mounds) {
    const { u1: length } = o.prims.at(-1), high = max(...o.prims.map((p) => p.y1)), wide = o.width / 2 + high / BANK;
    round(o, length + wide, (k, u, v) => { if (abs(v) < wide) earth[k] = max(earth[k], profileAt({ prims: o.prims, length }, u) - max(0, abs(v) - o.width / 2) * BANK); });
  }
  earth.forEach((h, k) => { if (h > 0.02) { soil[k] = max(soil[k], min(FAR, 3 * h)); paved[k] = min(paved[k], -soil[k]); } });
  if (!raised) return { cell, n, height: null, flat: null, paved, soil };

  for (const o of hills) {
    const [wide, long] = o.size;
    round(o, max(wide, long) / 2, (k, u, v) => { const r = 4 * ((u / long) ** 2 + (v / wide) ** 2); if (r < 1) earth[k] += o.height * (1 - r) ** 2; });
  }
  const across = ceil(n / TILE), flat = new Uint8Array(across * across).fill(1); // the way terrain.js reads it, a place is felt two further on
  earth.forEach((h, k) => { if (h) { const i = k % n, j = floor(k / n); for (const a of [i - 2, i + 2]) for (const b of [j - 2, j + 2]) flat[clamp(floor(b / TILE), 0, across - 1) * across + clamp(floor(a / TILE), 0, across - 1)] = 0; } });
  return { cell, n, height: earth, flat, paved: covered ? paved : null, soil: covered ? soil : null };
}
