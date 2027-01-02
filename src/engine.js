// The voice of a big single: every stroke is a blast of its own into a pipe that rings, worked out sample by sample. Slow strokes stand apart as thumps and fast ones melt into a note, as the blast stays as long as it is.

/**
 * rate: samples per second. Returns { set(s), fill(out) }; s: { fire, load, crack }, strokes per second, the gas from 0 to 1, and how likely a stroke lights what is left in the pipe.
 * It runs as text in the browser's own thread for sound, which has nothing of this page: everything it needs is in here.
 */
export function createEngine(rate) {
  const { PI, exp, max, min, random, tanh } = Math;
  const near = (hz) => 1 - exp(-2 * PI * hz / rate), fade = (time) => exp(-1 / (time * rate)); // for one-pole filters: up to which frequency, and how long until a third is left
  const LONG = Math.ceil(rate * 0.2), pipe = new Float32Array(LONG), lot = new Float32Array(LONG); // the last fifth of a second in the pipe, and on the lot
  const echo = Math.round(rate * 0.0052), box = Math.round(rate * 0.0023), walls = [[0.043, 0.1], [0.071, 0.07], [0.118, 0.05]].map(([time, share]) => [Math.round(rate * time), share]); // there and back in the pipe and in the silencer; the houses
  const now = { fire: 14, load: 0 }, goal = { fire: 14, load: 0, crack: 0 }, quick = 1 / (0.018 * rate);
  const ringing = (hz, Q) => { const a = PI * 2 * hz / rate, b = Math.sin(a) / (2 * Q), n = 1 + b; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return (x) => { const y = (b * (x - x2) + 2 * Math.cos(a) * y1 - (1 - b) * y2) / n; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
  const body = ringing(70, 0.9), chest = ringing(235, 0.8), mouth = ringing(450, 0.9), throat = ringing(118, 1.6), hiss = ringing(1150, 0.6);
  let at = 0, turn = 0, pace = 1, long = 1, size = 0, open = 0, blast = 0, wait = -1, bang = 0, tail = 0, due = 0, back = 0, dull = 0, duller = 0, still = 0, far = 0, rumble = 0, last = 0;
  const opens = near(1500), rings = near(1500), drift = near(22), distant = near(1400), deep = near(190);
  const bangs = fade(0.0016), tails = fade(0.011);
  return {
    set(s) { Object.assign(goal, s); },
    fill(out) {
      for (let i = 0; i < out.length; i++) {
        now.fire += (goal.fire - now.fire) * quick; now.load += (goal.load - now.load) * quick;
        const { fire, load } = now, lug = load * max(0, 1 - fire / 55); // full gas at low revs: long, heavy blasts
        turn += fire * pace / rate;
        if (turn >= 1) { // the exhaust valve opens; no two strokes are alike, least of all at idle
          turn -= 1;
          const rough = 0.09 + 0.1 * max(0, 1 - fire / 30) * (1 - 0.6 * load);
          pace = 1 + rough * (random() - 0.5) * 0.4; long = 0.9 + 0.2 * random(); size = (0.52 + 0.48 * load + 0.25 * lug) * (1 + rough * (random() * 2 - 1)); blast = size;
          if (random() < goal.crack) { wait = Math.round(random() * 0.5 * rate / fire); due = 0.5 + 1.5 * random() ** 2; }
        }
        if (wait >= 0 && wait-- === 0) { bang = due; tail = due * 0.5; }
        // what comes out of the cylinder: the blast, then what the piston pushes after it
        blast *= exp(-1 / (long * (0.0021 + 0.0011 * load + 0.0013 * lug) * rate)); open += (blast - open) * opens;
        const push = turn < 0.42 ? turn / 0.42 : 0, gas = open + 0.2 * size * 4 * push * (1 - push);
        const noise = random() * 2 - 1;
        bang *= bangs; tail *= tails;
        // and in the pipe, whose open end sends each wave back upside down
        const n = at % LONG; back += (pipe[(at - echo + LONG) % LONG] - back) * rings;
        const wave = gas + bang * (1 + 0.5 * noise) + tail * noise * 0.6 - (turn < 0.3 ? 0.48 : 0.62) * back;
        pipe[n] = wave;
        const driven = tanh(wave * (0.9 + 0.5 * load)) + 0.3 * pipe[(at - box + LONG) % LONG];
        // the silencer swallows what is sharp, less so the more gas comes
        const soft = near(1300 + 1500 * load + 900 * min(2, bang + tail)); dull += (driven - dull) * soft; duller += (dull - duller) * soft;
        still += (duller - still) * drift;
        const rush = hiss(noise * (0.1 + 0.9 * load) * min(1.2, gas * gas + 0.5 * tail));
        // the air box: a growl on the gas, half a turn of the cycle later
        const draw = turn > 0.48 && turn < 0.76 ? (turn - 0.48) / 0.28 : 0; rumble += (load * max(0.2, 1.2 - fire / 70) * 4 * draw * (1 - draw) - rumble) * deep;
        const edge = (duller - last) * rate / (2 * PI * 260); last = duller; // a pipe's mouth sends out the change of the flow: the higher, the better
        const dry = 0.1 * (duller - still) + 0.34 * edge + 0.25 * body(duller) + 0.85 * chest(duller) + 0.62 * mouth(duller) + 0.3 * rush + 0.6 * throat(rumble);
        // the houses round the lot, faintly
        let wet = 0; for (const [time, share] of walls) wet += share * lot[(at - time + LONG) % LONG];
        far += (wet - far) * distant; lot[n] = dry + 0.25 * far;
        out[i] = tanh(1.5 * (dry + far));
        at = (at + 1) % LONG;
      }
      return out;
    },
  };
}
