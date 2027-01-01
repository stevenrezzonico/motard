// What the hands feel: the controller shakes with the ground, the suspension, sliding tyres and the rev limiter. It only listens, like sound.js.
import { clamp, smoothstep } from './math.js';

const { abs, exp, hypot, max, min } = Math;
const EVERY = 0.05, LASTS = 120; // s between two orders to the motors, and ms each of them holds, so that they stop by themselves if the game does
const MOTORS = ['strong', 'weak', 'left', 'right'];

/** What is to be felt right now, 0 to 1: strong, the slow, heavy motor; weak, the fast, light one; left and right, the small ones in the triggers. `clock` in seconds times the rev limiter's stutter. */
export function feelOf(bike, clock) {
  const { rpm, sim, vel, crashed, wheels: { front, rear } } = bike, speed = hypot(vel.x, vel.y, vel.z);
  if (crashed) return { strong: 0, weak: 0, left: 0, right: 0 };
  const slides = (wheel) => (wheel.grounded ? max(wheel.slip, 0.3 * wheel.near) * smoothstep(max(abs(wheel.speed), speed), 0.5, 5) : 0); // a tyre near its limit tingles before it lets go
  const ground = max(...[front, rear].map((w) => (w.grounded ? max(0.3 * w.soil + 0.22 * w.turf, 0.3 * w.deep) * smoothstep(speed, 1, 14) : 0)));
  const held = slides(front), driven = slides(rear), cut = sim.shift > 0 || (rpm > 0.985 && clock * 17 % 1 < 0.5);
  return { strong: max(ground, bike.scrape ? 0.45 : 0, 0.4 * held), weak: max(0.55 * driven, 0.55 * held, cut ? 0.25 : 0), left: 0.7 * held, right: 0.6 * driven };
}

/** Shakes the controller. motors: the gamepad's vibrationActuator, or nothing while the player rides with the keyboard. */
export function createRumble() {
  let on = true, motors = null, shaking = false, clock = 0, wait = 0, knock = 0, sent = 0, sprung = null; // sent: the knock in the last order; sprung: how far the two wheels were pushed in, in the last frame
  const play = ({ strong, weak, left, right }, duration) => {
    const triggers = motors.effects?.includes('trigger-rumble');
    motors.playEffect(triggers ? 'trigger-rumble' : 'dual-rumble', { duration, strongMagnitude: strong, weakMagnitude: weak, ...(triggers && { leftTrigger: left, rightTrigger: right }) })?.catch(() => {}); // a page in the background may not
  };
  function still() { sent = 0; if (shaking) { shaking = false; motors.reset?.()?.catch(() => {}); } }
  return {
    /** Nobody is riding, or the bike was put somewhere else. */
    rest() { still(); sprung = null; knock = 0; },
    /** Whoever turns it on feels at once that it works. */
    set(wanted) {
      if (!wanted) still(); else if (!on && motors) play({ strong: 0.6, weak: 0.6, left: 0, right: 0 }, 200);
      on = wanted;
    },
    update(bike, events, now, dt) {
      if (now !== motors) { still(); motors = now ?? null; }
      const springs = [bike.wheels.front.compression, bike.wheels.rear.compression], into = sprung ? max(...springs.map((c, i) => c - sprung[i])) / max(dt, 1e-3) : 0; // m/s: how fast a landing, a kerb or a log pushes the suspension in
      sprung = springs; clock += dt; wait -= dt;
      knock = max(knock * exp(-dt / 0.09), bike.crashed ? 0 : 0.9 * smoothstep(into, 0.8, 7), events.some((e) => e.type === 'crash' && e.reason !== 'into the void') ? 1 : 0);
      if (!on || !motors?.playEffect || (wait > 0 && knock < sent + 0.2)) return; // a hard knock does not wait
      const felt = feelOf(bike, clock);
      felt.strong = clamp(max(felt.strong, knock), 0, 1);
      if (MOTORS.every((m) => felt[m] < 0.04)) return still();
      shaking = true; wait = EVERY; sent = knock;
      play(felt, LASTS);
    },
  };
}
