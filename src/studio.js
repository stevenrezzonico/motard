// The bike on show for its editor, upright at the start place and without its rider, or the rider on it for the other one: turned and zoomed by hand, with every part to point at.
import { createBikeModel } from './bike.js';
import { bones, BONE } from './bones.js';
import { LIVERY, PARTS, paintOf } from './livery.js';
import { SUN } from './look.js';
import { createBike } from './physics.js';

const { atan2, cos, exp, hypot, max, min, sign, sin, tan, PI } = Math;
const clamp = (x, lo, hi) => min(max(x, lo), hi);
const PAINTED_ON = { stripes: 'shroud', end: 'shroud', name: 'shroud', line: 'side', field: 'side', number: 'side', letters: 'tyres', seams: 'seat', lamp: 'plate' }; // parts that are no shape of their own, or not on every bike, and where one sees them then
const WHOLE = { bike: { x: 0, y: 0, z: 0, size: 1.1 }, rider: { x: 0, y: 0.32, z: -0.1, size: 1.1 } }, SETTLED = 90; // pictures until the rider sits still
const FAR = [0.7, 4.5], TILT = [-0.12, 1.45], FOV = 40; // m from the middle of the bike; m; rad; degrees
const FLASH = 0xff5a14, OTHER = 0xffffff, SHINE = 260; // ms a part lights up when it is chosen

/** Every corner of the mesh where its bones have it now: { mesh, at }, three numbers a vertex. */
export function posed(mesh) {
  const p = new Float32Array(mesh.vertices), ids = new Uint8Array(mesh.vertices), n = p.length / 7, at = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = p[i * 7], y = p[i * 7 + 1], z = p[i * 7 + 2], k = i * 28 + 25, share = ids[k + 2] / 255;
    for (let b = 0; b < (share ? 2 : 1); b++) {
      const o = ids[k + b] * 12, much = b ? share : 1 - share;
      for (let r = 0; r < 3; r++) at[i * 3 + r] += much * (bones[o + r * 4] * x + bones[o + r * 4 + 1] * y + bones[o + r * 4 + 2] * z + bones[o + r * 4 + 3]);
    }
  }
  return { mesh, at };
}

/** The part a ray meets first, or undefined. from, way: [x, y, z]. */
export function hit({ mesh: { indices, owners }, at }, from, way) {
  let near = Infinity, owner = 0;
  for (let t = 0; t < owners.length; t++) {
    const a = indices[t * 3] * 3, b = indices[t * 3 + 1] * 3, c = indices[t * 3 + 2] * 3;
    const ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[c] - at[a], vy = at[c + 1] - at[a + 1], vz = at[c + 2] - at[a + 2];
    const px = way[1] * vz - way[2] * vy, py = way[2] * vx - way[0] * vz, pz = way[0] * vy - way[1] * vx, det = ux * px + uy * py + uz * pz;
    if (det < 1e-12) continue; // seen from behind
    const x = from[0] - at[a], y = from[1] - at[a + 1], z = from[2] - at[a + 2], u = x * px + y * py + z * pz;
    if (u < 0 || u > det) continue;
    const qx = y * uz - z * uy, qy = z * ux - x * uz, qz = x * uy - y * ux, v = way[0] * qx + way[1] * qy + way[2] * qz, far = (vx * qx + vy * qy + vz * qz) / det;
    if (v < 0 || u + v > det || far < 0 || far >= near) continue;
    near = far; owner = owners[t];
  }
  return PARTS[owner - 1];
}

/** Where a part lies: { x, y, z, size, out }, its middle, half its length (Infinity for one that is not there), and the way it looks: [x, y, z], 1 long for a flat piece and 0 for one that is the same all round. */
export function place({ mesh: { indices, owners }, at }, part) {
  const drawn = PARTS.indexOf(part) + 1, owner = owners.includes(drawn) ? drawn : PARTS.indexOf(PAINTED_ON[part]) + 1, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], out = [0, 0, 0];
  let area = 0;
  owners.forEach((o, t) => {
    if (o !== owner) return;
    const [a, b, c] = [0, 1, 2].map((i) => at.subarray(indices[t * 3 + i] * 3, indices[t * 3 + i] * 3 + 3));
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); }
    const n = [0, 1, 2].map((k) => { const i = (k + 1) % 3, j = (k + 2) % 3; return (b[i] - a[i]) * (c[j] - a[j]) - (b[j] - a[j]) * (c[i] - a[i]); });
    area += hypot(...n); n.forEach((v, k) => { out[k] += v; });
  });
  const [x, y, z] = lo.map((a, i) => (a + hi[i]) / 2);
  return { x, y, z, size: hypot(...lo.map((a, i) => hi[i] - a)) / 2, out: out.map((v) => v / area) };
}

/** model: of the bike that is ridden, which goes back to its place when the show is over. */
export function createStudio(scene, model) {
  const bike = createBike(), still = createBikeModel(), { x: X, y: Y, z: Z } = bike.pos, home = 2 * atan2(bike.quat.y, bike.quat.w); // which way it stands
  const goal = { x: 0, y: 0, z: 0, turn: sin(atan2(SUN.x, SUN.z) - home) < 0 ? -0.95 : 0.95, tilt: 0.16, far: 3.3 }, now = { ...goal };
  let on = '', bare, seen; // bare: the mesh `seen` was made from
  const mesh = () => { if (bare !== scene.movers) seen = posed(bare = scene.movers); return seen; };

  return {
    get on() { return !!on; },
    /** what: 'bike', 'rider', or '' to give the place back to the one that is ridden. */
    show(what, ridden) {
      if (on === what) return;
      on = what;
      if (on) { for (let i = 0; i < SETTLED; i++) still.update(bike, 1 / 60); Object.assign(goal, WHOLE[on]); seen = bare = undefined; } else model.update(ridden, 0);
      scene.bare(on === 'bike');
    },
    turn(around, up) { goal.turn += around; goal.tilt = clamp(goal.tilt + up, ...TILT); },
    zoom(by) { goal.far = clamp(goal.far * by, ...FAR); },
    /** Goes to where one sees these parts. */
    look(parts) {
      const whole = WHOLE[on || 'bike'], own = (x, z) => [x * cos(home) - z * sin(home), x * sin(home) + z * cos(home)]; // from the world into the bike's own directions
      const { x: px, y: py, z: pz, size, out } = place(mesh(), parts[0]);
      if (parts.length > 1 || size === Infinity) return void Object.assign(goal, whole, { far: 3.3, tilt: 0.16 }); // Infinity: covered by the clothes
      const [x, z] = own(px - X, pz - Z), y = py - Y, [ox, oz] = own(out[0], out[2]);
      const share = clamp(1.25 - size, 0, 0.9), side = Math.abs(x) > 0.03 ? sign(x) : sign(sin(goal.turn)) || 1, to = (a, b) => b + (a - b) * share;
      Object.assign(goal, { x: to(x, whole.x), y: to(y, whole.y), z: to(z, whole.z), far: clamp(size * 3.2 + 0.7, 1.1, 3.3), tilt: 0.16 });
      let turn = atan2(side, clamp(z * 1.4, -1, 1));
      if (on === 'rider' && hypot(ox, oz) > 0.25) { turn = atan2(ox, oz); goal.tilt = clamp(out[1] * 0.7, 0.05, 0.6); } // to a number on the back from behind
      goal.turn += atan2(sin(turn - goal.turn), cos(turn - goal.turn)); // the short way round
    },
    /** Lights parts up for a moment. */
    flash(parts) {
      const own = LIVERY.paint, color = (paintOf(parts[0]) >> 16) > 0xb0 ? OTHER : FLASH;
      LIVERY.paint = { ...own, ...Object.fromEntries(parts.map((part) => [part, color])) };
      scene.repaint();
      LIVERY.paint = own;
      setTimeout(scene.repaint, SHINE);
    },
    /** The part under a point of the page, 0 to 1 from the left and from the top. */
    pick(x, y) {
      const { position: { x: ex, y: ey, z: ez }, quaternion: { x: a, y: b, z: c, w }, fov, aspect } = scene.camera, h = tan(fov * PI / 360), p = (2 * x - 1) * h * aspect, q = (1 - 2 * y) * h;
      const tx = 2 * (-b - c * q), ty = 2 * (c * p + a), tz = 2 * (a * q - b * p); // turns (p, q, -1) the way the camera is
      return hit(mesh(), [ex, ey, ez], [p + w * tx + b * tz - c * ty, q + w * ty + c * tx - a * tz, -1 + w * tz + a * ty - b * tx]);
    },
    /** One picture. covers: the part of the width on the left that the page needs. */
    draw(dt, covers) {
      const k = 1 - exp(-dt * 7);
      for (const key in now) now[key] += (goal[key] - now[key]) * k;
      const { x, y, z } = now, s = sin(home), c = cos(home);
      scene.stand(bike.pos, [X + x * c + z * s, Y + y, Z - x * s + z * c], home + now.turn, now.tilt, now.far, FOV, covers);
    },
  };
}
