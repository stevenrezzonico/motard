// Everything there is to hear, made from oscillators and noise. It only listens: nothing here changes the ride.
import { clamp, smoothstep } from './math.js';
import { contact } from './world.js';

const { PI, abs, exp, hypot, max, min, random, sin, tanh } = Math;
const IDLE = 1650, IDLING = 0.15; // 1/min, and bike.rpm there
/** Engine speed to hear at bike.rpm = 1. Each gear is let a little higher than the last, so that the note climbs evenly with road speed and a single stays in its low, thumping range in town. */
const ceiling = (gear) => 3300 + 1000 * gear;
const STORE = 'motard-sound', under = {}; // under: the surface nearest to the wreck

/** What the bike sounds like right now: loudness from 0 to 1, pitch in Hz, pops per second. `clock` in seconds times the rev limiter's stutter; `gear` may lie between two while it changes. */
export function soundOf(bike, clock, gear = bike.gear) {
  const { rpm, sim, vel, pos, crashed, ragdoll, wheels: { front, rear } } = bike, speed = hypot(vel.x, vel.y, vel.z);
  const cut = sim.shift > 0 || (rpm > 0.985 && clock * 17 % 1 < 0.5), load = cut || crashed ? 0 : bike.throttle;
  const turns = IDLE * min(1, rpm / IDLING) + (ceiling(gear) - IDLE) * max(0, rpm - IDLING) / (1 - IDLING); // 1/min
  const earth = min(1, max(front.soil + front.turf, rear.soil + rear.turf)); // dirt and grass do not squeal: they rumble and hiss
  // A tire near its limit sings before it lets go. Wet, it hisses.
  const slides = (wheel) => (wheel.grounded && !crashed ? max(wheel.slip, 0.2 * wheel.near) * smoothstep(max(abs(wheel.speed), speed), 0.5, 5) : 0);
  const skid = (wheel) => (1 - wheel.wet) * (1 - wheel.soil - wheel.turf) * slides(wheel);
  const wash = (wheel) => max(wheel.deep * smoothstep(max(abs(wheel.speed), speed), 1, 16), 0.7 * wheel.wet * slides(wheel)); // the water it throws, or slides on
  const rolling = (front.grounded || rear.grounded) && !crashed ? min(1, speed / 30) : 0, flat = crashed && contact(pos.x, pos.y, pos.z, under).d < 1.2;
  return {
    engine: smoothstep(rpm, 0.03, 0.12) * (cut ? 0.25 : 0.26 + 0.24 * min(1, rpm) + 0.5 * load), fire: max(3, turns / 120), load, // a four-stroke single fires every other turn
    pops: !crashed && bike.throttle < 0.12 && rpm > 0.45 ? 14 * (min(1, rpm) - 0.4) : 0,
    skid: max(skid(rear), skid(front)), whine: 620 + 260 * min(1, speed / 20) + (skid(front) > skid(rear) ? 180 : 0),
    roll: min(1, rolling + earth * (0.25 * min(1, speed / 12) + 0.35 * max(rear.slip, front.slip) * smoothstep(max(abs(rear.speed), speed), 0.5, 5))), earth, wash: crashed ? max(...[bike, ragdoll].map((b) => b.deep * smoothstep(hypot(b.vel.x, b.vel.z), 0.5, 8))) : max(wash(front), wash(rear)), wind: min(1, (speed / 36) ** 2),
    scrape: bike.scrape ? min(1, 0.35 + speed / 12) : flat ? 0.8 * (1 - 0.7 * bike.deep) * smoothstep(speed, 0.5, 9) : 0,
  };
}

/** One exhaust pulse per turn of the wave: a sharp blow, the suction after it, then the pipe breathing out. */
export function pulseWave(ctx) {
  const N = 2048, PARTIALS = 420, real = new Float32Array(PARTIALS), imag = new Float32Array(PARTIALS), wave = new Float32Array(N), sine = Float64Array.from({ length: N }, (_, i) => sin(2 * PI * i / N));
  for (let i = 0; i < N; i++) { const p = i / N; wave[i] = min(1, p / 0.006) * exp(-p / 0.035) - 0.42 * exp(-(((p - 0.17) / 0.06) ** 2)) + 0.16 * exp(-(((p - 0.36) / 0.09) ** 2)); }
  for (let k = 1; k < PARTIALS; k++) for (let i = 0; i < N; i++) { const a = k * i; real[k] += wave[i] * sine[(a + N / 4) & (N - 1)]; imag[k] += wave[i] * sine[a & (N - 1)]; }
  return ctx.createPeriodicWave(real, imag);
}

/** The sounds in any audio context, live or offline. `set` glides to what soundOf() returned, `hit` starts a single sound; `t` is the context's time. */
function createVoices(ctx, out) {
  const make = (type, params, ...to) => { // a node with its parameters set, plugged into the ones after it
    const node = ctx[`create${type}`]();
    for (const [key, value] of Object.entries(params)) if (node[key]?.setValueAtTime) node[key].value = value; else node[key] = value;
    for (const target of to) node.connect(target);
    return node;
  };
  const gain = (value, ...to) => make('Gain', { gain: value }, ...to), filter = (type, frequency, Q, ...to) => make('BiquadFilter', { type, frequency, Q }, ...to);
  const shaper = (f, ...to) => make('WaveShaper', { curve: Float32Array.from({ length: 1025 }, (_, i) => f(i / 512 - 1)) }, ...to);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  const noise = make('BufferSource', { buffer, loop: true }), slow = make('BufferSource', { buffer, loop: true, playbackRate: 0.0006 }); // the second one wanders about 25 times a second
  const all = make('DynamicsCompressor', { threshold: -12, knee: 8, ratio: 8, attack: 0.003, release: 0.12 }, out);

  // engine: pulses and the rush of gas they let through, driven hard, then coloured by the pipe
  const engine = gain(0, all), tone = filter('lowpass', 900, 0.5, engine), pipe = gain(1);
  for (const [frequency, Q, level] of [[95, 1.1, 1.1], [190, 1.6, 0.9], [430, 2, 0.7], [980, 1.8, 0.42], [2300, 1.2, 0.26]]) pipe.connect(filter('bandpass', frequency, Q, gain(level, tone)));
  const echo = make('Delay', { delayTime: 0.0062 }, pipe); // the pipe's own length
  const back = filter('lowpass', 1500, 0.3, gain(-0.42, echo)); pipe.connect(back);
  const drive = gain(1, shaper((x) => tanh(2.2 * x), pipe)), rush = gain(0, drive), rushing = gain(0.5);
  const pulse = ctx.createOscillator(); pulse.setPeriodicWave(pulseWave(ctx));
  pulse.connect(drive); pulse.connect(shaper((x) => max(0, x) ** 1.4, rushing)); rushing.connect(rush.gain); noise.connect(rush);
  slow.connect(gain(45, pulse.detune)); // no two strokes alike

  // tyres: a rubber howl with hiss around it, over the hum of rolling
  const skid = gain(0, all), howl = filter('bandpass', 900, 3, gain(0.5, skid)), tones = [0.994, 1.009].map((tune) => ({ tune, node: make('Oscillator', { type: 'sawtooth' }, howl) }));
  for (const { node } of tones) slow.connect(gain(60, node.detune));
  noise.connect(filter('bandpass', 1500, 0.8, gain(0.55, skid)));
  const roll = gain(0, all), hum = filter('lowpass', 200, 0.4, roll), wind = gain(0, all), air = filter('bandpass', 500, 0.5, wind); noise.connect(hum); noise.connect(air);
  const wash = gain(0, all); noise.connect(filter('bandpass', 1900, 0.35, wash));
  // plastic and steel on the road
  const scrape = gain(0, all), grit = gain(0.6, scrape); slow.connect(gain(0.9, grit.gain));
  for (const [frequency, Q] of [[1750, 5], [2900, 9], [4300, 8]]) noise.connect(filter('bandpass', frequency, Q, grit));

  for (const node of [noise, slow, pulse, ...tones.map((o) => o.node)]) node.start();
  const glide = (param, value, t, time = 0.03) => param.setTargetAtTime(value, t, time);
  /** Something that sounds once: starts at full and dies away in `time`. */
  const once = (node, level, time, t, to) => {
    const fade = gain(0, to); fade.gain.setValueAtTime(level, t); fade.gain.exponentialRampToValueAtTime(1e-4, t + time);
    node.connect(fade); return fade;
  };
  const thud = (from, to, level, time, t) => { const o = make('Oscillator', { frequency: from }); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time * 0.7); once(o, level, time, t, all); o.start(t); o.stop(t + time); };
  const burst = (type, frequency, Q, level, time, t, to = all) => { const n = make('BufferSource', { buffer }), f = filter(type, frequency, Q); n.connect(f); once(f, level, time, t, to); n.start(t, random() * 1.5, time); };

  return {
    set(s, t) { // the engine leads: everything else stays below it, by ear
      glide(pulse.frequency, s.fire, t, 0.015); glide(engine.gain, 0.95 * s.engine, t, 0.012);
      glide(tone.frequency, 650 + 900 * min(1, s.fire / 92) + 5200 * s.load, t); glide(rushing.gain, 0.25 + 0.9 * s.load, t); glide(drive.gain, 0.55 + 0.75 * s.load, t);
      glide(skid.gain, 0.055 * s.skid, t, 0.05); for (const { tune, node } of tones) glide(node.frequency, s.whine * tune, t, 0.06); glide(howl.frequency, s.whine * 1.6, t, 0.06);
      glide(roll.gain, (0.08 + 0.1 * s.earth) * s.roll, t); glide(hum.frequency, (120 + 420 * s.roll) * (1 - 0.45 * s.earth), t);
      glide(wash.gain, 0.05 * s.wash, t, 0.05);
      glide(wind.gain, 0.1 * s.wind, t, 0.1); glide(air.frequency, 320 + 600 * s.wind, t, 0.1);
      glide(scrape.gain, 0.085 * s.scrape, t, 0.02);
    },
    hit(kind, level, t) {
      if (kind === 'pop') burst('bandpass', 260 + 500 * random(), 0.9, 2.6 * level, 0.05 + 0.05 * random(), t, pipe);
      if (kind === 'land') { thud(115, 42, 0.28 * level, 0.22, t); burst('lowpass', 700, 0.5, 0.18 * level, 0.12, t); }
      if (kind === 'splash') { burst('bandpass', 900, 0.5, 0.3 * level, 0.3, t); burst('highpass', 2600, 0.5, 0.1 * level, 0.7, t + 0.08); } // the blow, then the drops coming down
      if (kind === 'cone') { thud(340, 170, 0.18 * level, 0.1, t); burst('bandpass', 1100, 1.2, 0.27 * level, 0.07, t); }
      if (kind === 'crash') {
        thud(90, 32, 0.32 * level, 0.4, t); burst('lowpass', 1300, 0.4, 0.32 * level, 0.4, t);
        for (let i = 0; i < 8; i++) burst('bandpass', 700 + 3000 * random(), 14, 0.7 * level * random(), 0.1 + 0.2 * random(), t + 0.03 + 0.09 * i * random() + 0.05 * i);
      }
    },
  };
}

const stored = () => { try { return localStorage.getItem(STORE) === 'off'; } catch { return false; } }; // a blocked storage only forgets

/** The game's sound. A browser keeps it silent until the first key, click or button, so nothing is built before that. */
export function createSound() {
  let ctx = null, out = null, voices = null, loud = 1, muted = stored(), clock = 0, retry = 0, gear = 1, fell = 0, plunged = 0, ran = false; // fell: how fast the bike went up or down in the last frame; plunged: how hard wreck and rider had hit the water by then
  const struck = [];
  const allowed = () => navigator.userActivation?.hasBeenActive ?? true;
  function build() {
    if (ctx || !globalThis.AudioContext) return;
    ctx = new AudioContext({ latencyHint: 'interactive' }); out = ctx.createGain(); out.gain.value = loud; out.connect(ctx.destination); voices = createVoices(ctx, out);
  }
  const settle = (quiet) => { if (ctx) (quiet ? ctx.suspend() : ctx.resume()).catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) settle(true); }); // update() starts it again, unless the game is paused
  for (const type of ['keydown', 'pointerup']) document.addEventListener(type, () => { if (!ran && !muted && allowed()) { build(); settle(false); } }); // Safari may allow the first sound only from inside such an event
  return {
    /** 'on', 'muted' or 'blocked' */
    get state() { return muted ? 'muted' : ran ? 'on' : 'blocked'; },
    toggle() {
      muted = !muted; settle(muted);
      try { localStorage.setItem(STORE, muted ? 'off' : 'on'); } catch { /* not remembered */ }
    },
    /** percent: 0 to 100, squared, since the ear hears half the pressure as much more than half as loud. */
    setVolume(percent) { loud = (percent / 100) ** 2; out?.gain.setTargetAtTime(loud, ctx.currentTime, 0.02); },
    /** Nobody is riding: be quiet until the next update. */
    rest() { if (ctx?.state === 'running') settle(true); },
    update(bike, cones, events, dt) {
      let knock = 0; // the hardest hit on a cone that stood still in the last frame
      for (let i = 0; i < cones.length; i++) { const { awake, vel } = cones[i]; if (awake && !struck[i]) knock = max(knock, hypot(vel.x, vel.y, vel.z), 0.1); struck[i] = awake; }
      const stop = bike.vel.y - fell; fell = bike.vel.y;
      const plunge = bike.crashed ? bike.plunge + bike.ragdoll.plunge : 0, dive = plunge - plunged; plunged = plunge;
      clock += dt; retry -= dt; gear += (bike.gear - gear) * min(1, 8 * dt); // as fast as bike.rpm settles, or a change of gear would chirp
      if (muted || !allowed()) return;
      build();
      if (!ctx) return;
      if (ctx.state !== 'running') { if (retry <= 0) { retry = 0.5; settle(false); } return; }
      ran = true;
      const t = ctx.currentTime, now = soundOf(bike, clock, gear);
      voices.set(now, t);
      if (random() < now.pops * dt) voices.hit('pop', 0.4 + 0.6 * random(), t);
      if (dive > 0.5) voices.hit('splash', clamp(dive / 12, 0.15, 1), t);
      if (knock) voices.hit('cone', clamp(knock / 8, 0.2, 1), t);
      if (bike.crashed === 'into the void' && !events.length && stop > 8) voices.hit('crash', 1, t); // the wreck comes down
      for (const e of events) if (e.reason === 'into the void') continue; else if (e.type === 'crash') voices.hit('crash', clamp(hypot(bike.vel.x, bike.vel.y, bike.vel.z) / 12, 0.35, 1), t); else voices.hit('land', clamp((e.impact ?? 0) / 7, 0.15, 1), t); // a foot put down is a soft one
    },
  };
}
