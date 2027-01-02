// The last half minute of the ride, kept picture by picture, to be seen again from any camera, as slowly as one likes and from wherever one likes.
import { createBikeModel } from './bike.js';
import { createBike } from './physics.js';

const LONG = 30, OFTEN = 0.014; // s that are kept, and at least between two pictures of them
const LEAP = 3; // what changes by more than that from one picture to the next has no middle: an angle that came round, a blow
const JUMP = 0.3; // s: who winds further at once sees a rider who sits down anew
const SPEEDS = [1, 0.5, 0.25];

/** All that the bike is right now; pieces of the park stay what they are. */
export function copy(o) {
  if (o === null || typeof o !== 'object') return o;
  if (o.clone) return o.clone();
  const all = {};
  for (const key in o) if (key !== 'events') all[key] = key === 'on' ? o[key] : copy(o[key]);
  return all;
}
/** Makes `out` what lies between a and b, t from 0 to 1. What is no number is as in a. */
export function blend(out, a, b, t) {
  for (const key in a) {
    const v = a[key], w = b[key];
    if (typeof v === 'number') out[key] = Math.abs(w - v) < LEAP ? v + (w - v) * t : v;
    else if (v === null || typeof v !== 'object' || key === 'on') out[key] = v;
    else if (!w || !out[key]) out[key] = copy(v);
    else if (v.slerp) out[key].copy(v).slerp(w, t); else if (v.lerp) out[key].copy(v).lerp(w, t); else blend(out[key], v, w, t);
  }
  return out;
}

/** cones: those on the lot, which the replay moves about while it runs. */
export function createReplay(cones) {
  const tape = []; // { t, bike, cones, events, cut }, cut: the bike was put there
  let now = 0, cut = true, waiting = [], i = 0, at = 0, before = null, again = false, speed = 0;
  const end = () => (tape.length ? tape.at(-1).t - tape[0].t : 0);
  const s = { on: false, still: false, bike: null, model: null, get speed() { return SPEEDS[speed]; }, get at() { return at; }, get end() { return end(); } };

  return Object.assign(s, {
    /** One more picture of the ride. */
    keep(bike, events, dt) {
      now += dt; waiting.push(...events);
      const last = tape.at(-1);
      if (last && !cut && now - last.t < OFTEN) return;
      tape.push({ t: now, bike: copy(bike), cones: cones.map((k, n) => (k.awake || cut ? copy(k) : last.cones[n])), events: waiting, cut });
      waiting = []; cut = false;
      while (now - tape[0].t > LONG) tape.shift();
    },
    /** The bike was put somewhere else. */
    put() { cut = true; },
    start() {
      before = cones.map(copy);
      Object.assign(s, { on: true, still: false }); speed = 0;
      s.seek(0);
    },
    stop() { cones.forEach((k, n) => Object.assign(k, before[n])); s.on = false; },
    slower() { speed = (speed + 1) % SPEEDS.length; },
    /** From here on, in seconds from where it begins. */
    seek(to) {
      to = Math.min(Math.max(to, 0), end());
      if (Math.abs(to - at) > JUMP || !s.bike || to === 0) again = true;
      at = to; i = 0;
      while (i < tape.length - 2 && tape[i + 1].t - tape[0].t <= at) i++;
    },
    /** Goes on by dt seconds and sets `bike`, `model` and the cones. Returns { events, jumped, dt }: what happened since the last picture, whether the bike was put elsewhere, and how much time went by in it. */
    step(dt) {
      const from = at, events = [];
      let jumped = again;
      if (!s.still) at = Math.min(at + dt * SPEEDS[speed], end());
      if (at >= end()) s.still = true;
      while (i < tape.length - 2 && tape[i + 1].t - tape[0].t <= at) { i++; events.push(...tape[i].events); jumped ||= tape[i].cut; }
      const a = tape[i], b = tape[i + 1], t = b.cut ? 0 : Math.min(1, (at + tape[0].t - a.t) / (b.t - a.t));
      if (again) s.model = createBikeModel();
      if (jumped) s.bike = Object.assign(createBike(), copy(a.bike)); // new wheels tell the smoke that it is another ride
      again = false;
      blend(s.bike, a.bike, b.bike, t);
      cones.forEach((k, n) => blend(k, a.cones[n], b.cones[n], t));
      dt = at - from;
      s.model.update(s.bike, dt);
      return { events, jumped, dt };
    },
  });
}
