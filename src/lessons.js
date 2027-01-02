// Short exercises, one stunt each, for the playground: what to do with the player's own controls, and whether it was done.
import { buttonName, keyName } from './keys.js';
import { amount, KINDS } from './score.js';
import { read, write } from './stored.js';

const DEG = Math.PI / 180, STORE = 'motard-lessons', REST = 5; // s the praise stays before the next one
const at = (x, z, yaw = 0) => ({ x, z, yaw: yaw * DEG }), STRIP = at(-98, -122, 90), FLIPS = at(-149, -152), LOT = at(0, -66);
/** [kind of score.js, how much is enough, what it is called, where it starts, how]. In braces: what does it on the device in use. */
export const LESSONS = [
  ['wheelie', 15, 'Wheelie', STRIP, 'Roll at 25 km/h with the body back ({body}). Pull the clutch ({clutch}), full gas ({throttle}), let the clutch go. Ease off the gas once the front is high. The rear brake ({rearBrake}) brings it down.'],
  ['stoppie', 8, 'Stoppie', STRIP, 'Ride 45 km/h. Body forward ({body}), then squeeze the front brake ({frontBrake}) to three quarters, never all at once. Ease off when the rear is up.'],
  ['burnout', 3, 'Burnout', LOT, 'Stand still. Hold the front brake ({frontBrake}) and give full gas ({throttle}). With the body to one side it spins round.'],
  ['drift', 2, 'Drift', LOT, 'Ride 35 km/h. Steer all the way into a turn ({steer}), body to the same side ({body}), then full gas ({throttle}). Ease off a little if it slides too far.'],
  ['air', 1, 'Jump', at(24, -55), 'The ramp is straight ahead. Take it at 45 km/h with the body in the middle, and land on both wheels.'],
  ['loop', 1, 'Loop', at(-80, -75), 'Come in straight between the yellow lines at 60 km/h. Stay on the gas and steer gently to the left.'],
  ['backflip', 1, 'Backflip', FLIPS, 'Ride up the steep ramp at 55 km/h on half gas. In the air hold the body back ({body}), and let go when you are most of the way round.'],
  ['frontflip', 1, 'Frontflip', FLIPS, 'The same ramp and speed. In the air hold the body forward ({body}), a little longer than back.'],
  ['wheelie', 100, 'Long wheelie', STRIP, 'The same as the first one, but 100 m. Small moves of the gas ({throttle}) hold the balance point. If it tips to one side, put the body to the other.'],
  ['spin', 1, '360', LOT, 'At 35 km/h do a stoppie. At 20 km/h steer fully and lean the body a little into the turn. After half a turn let the rear down: full gas, body back, and round in a wheelie.'],
];

/** What the controls are called: on the screen, on the gamepad or on the keyboard. */
function words({ keys, pad, swap }, device) {
  const k = (...names) => names.map((name) => keyName(keys[name])).join(' ');
  if (device === 'touch') return { throttle: 'left thumb up', frontBrake: 'left thumb down', rearBrake: 'its button', clutch: 'its button', steer: 'left thumb', body: 'right thumb', reset: 'the round arrow' };
  const [steer, body] = swap ? ['right stick', 'left stick'] : ['left stick', 'right stick'], own = device === 'pad' ? (name) => buttonName(pad[name]) : (name) => k(name);
  return { ...Object.fromEntries(['throttle', 'frontBrake', 'rearBrake', 'clutch', 'reset'].map((name) => [name, own(name)])), ...(device === 'pad' ? { steer, body } : { steer: k('steerLeft', 'steerRight'), body: k('forward', 'back', 'bodyLeft', 'bodyRight') }) };
}

export function createLessons() {
  const done = new Set((() => { try { return JSON.parse(read(STORE)); } catch { return null; } })() ?? []); // by what they are called; a new version does not make one forget
  let now = null, best = 0, praise = 0;
  const enough = ([kind, much]) => (KINDS[kind][1] ? amount(much, KINDS[kind][1]) : 'once');
  return {
    /** For the menu: [what it is called, whether it is done, whether it is this one]. */
    list: () => LESSONS.map((l) => [l[2], done.has(l[2]), l === now]),
    start(i) { now = LESSONS[i] ?? null; best = praise = 0; },
    /** Where it starts, or null. */
    get place() { return now && now[3]; },
    /** feats: of stunts.js. */
    update(feats, dt) {
      if (!now) return;
      if (praise) { if ((praise -= dt) <= 0) this.start(LESSONS.findIndex((l) => !done.has(l[2]))); return; }
      for (const [kind, much] of feats) if (kind === now[0]) best = Math.max(best, much);
      if (best < now[1]) return;
      praise = REST; done.add(now[2]); write(STORE, JSON.stringify([...done]));
    },
    /** What to show, [title, text, goal], or null. device: 'touch', 'pad' or 'keys'. riding: then there is no time to read how. */
    text(binds, device, riding) {
      if (!now) return null;
      const called = words(binds, device), next = LESSONS.find((l) => !done.has(l[2]));
      if (praise) return [`${now[2]}: done`, next ? `Next: ${next[2]}` : 'These were all the lessons.', ''];
      const goal = `Goal: ${enough(now)}.${best ? ` Best try: ${amount(best, KINDS[now[0]][1])}.` : ''}`;
      return riding ? [now[2], goal, ''] : [now[2], now[4].replace(/\{(\w+)\}/g, (_, name) => called[name]), `${goal} Reset twice (${called.reset}): back to where it starts.`];
    },
  };
}
