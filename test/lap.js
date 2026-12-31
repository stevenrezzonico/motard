// A rider for tests: follows the middle of the first track of the map in play, brakes for its corners and takes its jumps upright.
import { MAP } from '../src/map.js';
import { TUNING as T, WHEELBASE } from '../src/physics.js';

const { abs, atan2, hypot, max, min, sin, sqrt, tan } = Math, clamp = (v, a, b) => max(a, min(b, v));
export const { line, long } = MAP.objects.find((o) => o.type === 'track') ?? { line: [] };
/** pace: 0.6 for a careful lap, 0.9 for a quick one; jump, bumps: speed over the large and the small mounds, m/s. Returns bike => controls; `.at` is the place of `line` it has come to. */
export function createRider({ pace = 0.8, jump = 14, bumps = 11, aside = 0 } = {}) {
  const n = line.length, top = line.map((p) => min(34, sqrt((p.dirt ? 5.2 : 8.6) * pace / max(abs(p.bend), 1e-4))));
  const nearest = ({ x, z }) => line.reduce((a, p, k) => (hypot(p.x - x, p.z - z) < hypot(line[a].x - x, line[a].z - z) ? k : a), 0);
  for (const m of MAP.objects) if (m.type === 'mound') { const k = nearest(m); for (let j = -3; j < 4; j++) top[(k + j + n) % n] = min(top[(k + j + n) % n], m.prims.at(-1).u1 < 5 ? bumps : jump); }
  let turn = 0;
  const ride = (bike) => {
    const { pos, vel, F, speed, pitch, lean } = bike, far = (k) => hypot(line[k % n].x - pos.x, line[k % n].z - pos.z), v = max(speed, 1), look = 4 + 0.42 * v;
    if (ride.at < 0) ride.at = nearest(pos); else while (far(ride.at + 1) < far(ride.at)) ride.at = (ride.at + 1) % n;
    if (!bike.grounded) return { steer: 0, sway: clamp(-2 * lean, -1, 1), weight: clamp(1.5 * (pitch - 0.7 * atan2(vel.y, speed)), -1, 1), throttle: 0.2 };
    let want = 34, goal = null;
    for (let k = ride.at, s = 0; s < 90; k++) {
      const p = line[k % n], q = line[(k + 1) % n];
      want = min(want, sqrt(top[k % n] ** 2 + 2 * (p.dirt ? 3.4 : 6) * pace * max(0, s - 2)));
      s += hypot(q.x - p.x, q.z - p.z);
      if (s >= look) goal ??= [q.x + aside * q.tz, q.z - aside * q.tx];
    }
    const way = speed > 3 ? atan2(vel.x, vel.z) : atan2(F.x, F.z), dx = goal[0] - pos.x, dz = goal[1] - pos.z, a = atan2(dx, dz) - way, { dirt } = line[ride.at], front = bike.wheels.front.grounded, more = want - speed;
    turn += (-bike.rates.turn - turn) * 0.3;
    const steer = clamp((0.12 * turn / v - 2 * sin(a) / hypot(dx, dz)) * hypot(WHEELBASE / tan(T.steerLock), v * v / (T.gravity * tan(T.maxLean))), -1, 1);
    return {
      steer, sway: clamp(1.2 * steer, -1, 1), weight: clamp((dirt ? 0.1 : 0.4) + 3 * pitch * (front ? 0.3 : 1), -0.3, 1),
      throttle: (front ? 1 : 0.3) * clamp(min(0.35 * more + 0.12, 0.55 + v / 20), 0, 1 - 0.55 * min(1, abs(lean) / 0.6)), frontBrake: clamp(-0.16 * more, 0, dirt ? 0.25 : 0.6), rearBrake: clamp(-0.1 * more, 0, 0.4),
    };
  };
  return Object.assign(ride, { at: -1 });
}
