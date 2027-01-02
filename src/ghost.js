// The best lap of this track rides along, see-through: where the bike was then, as long after the line.
import { createBikeModel } from './bike.js';
import { bones } from './bones.js';
import { smoothstep } from './math.js';
import { WHEEL_RADIUS, axes, createBike, placeHubs } from './physics.js';
import { bests } from './stored.js';

const OFTEN = 0.1, LEAP = 6; // s between two places; m from one to the next are a bike that was put there
const short = (v) => +v.toFixed(3);

/** What is kept of a bike: time since the line, place, turn, bars, body, suspension, throttle, whether it is on the ground. */
const look = ({ pos, quat, steerAngle, rider, sway, wheels: { front, rear }, throttle, grounded }, time) => [time, ...pos.toArray(), ...quat.toArray(), steerAngle, rider, sway, front.compression, rear.compression, throttle, +grounded].map(short);

/** laps: from createLaps(), or null. The best lap is found again under its name as long as its time is the best one. */
export function createGhost(laps) {
  if (!laps) return null;
  const store = bests('motard-ghosts'), bike = createBike(), model = createBikeModel(), from = bike.pos.clone(), to = bike.quat.clone();
  let best = laps.best, tape = [], i = 0, was = 0;
  const s = { on: true, lap: store.of(laps.name)?.[best] ?? null, /** Its bones, for the renderer. */ bones: new Float32Array(bones), /** 0..1: how much of it shows; less where it would be in the player's way. */ share: 0 };

  return Object.assign(s, {
    /** ride: the player's bike, after laps.update(). Call it before the player's own model is updated, which shares the bones. */
    update(ride, dt) {
      const { time, running } = laps;
      if (laps.best !== best) { best = laps.best; s.lap = tape; store.put(laps.name, { [best]: tape }); }
      if (!running || time < was) { tape = []; i = 0; }
      was = time; s.share = 0;
      if (!running) return;
      if (time >= tape.length * OFTEN) tape.push(look(ride, time));
      const { lap } = s;
      if (!s.on || !lap || time >= lap.at(-1)[0]) return;
      while (lap[i + 1][0] <= time) i++;
      const a = lap[i], b = lap[i + 1], k = Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > LEAP ? 0 : Math.max(0, (time - a[0]) / (b[0] - a[0])), at = (n) => a[n] + (b[n] - a[n]) * k;
      from.copy(bike.pos); bike.pos.set(at(1), at(2), at(3));
      bike.quat.set(...a.slice(4, 8)).slerp(to.set(...b.slice(4, 8)), k);
      const { front, rear } = bike.wheels;
      [bike.steerAngle, bike.rider, bike.sway, front.compression, rear.compression, bike.throttle] = [8, 9, 10, 11, 12, 13].map(at);
      bike.grounded = !!a[14];
      axes(bike); placeHubs(bike);
      bike.pitch = Math.asin(bike.F.y); bike.lean = Math.atan2(-bike.R.y, bike.U.y);
      const way = Math.min(from.distanceTo(bike.pos), 1); // no more than a wheel turns from one picture to the next
      bike.speed = dt && way / dt; front.spin += way / WHEEL_RADIUS; rear.spin += way / WHEEL_RADIUS;
      model.update(bike, dt);
      s.bones.set(bones);
      s.share = smoothstep(bike.pos.distanceTo(ride.pos), 1, 6);
    },
  });
}
