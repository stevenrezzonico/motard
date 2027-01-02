// Everything there is to hear, made from noise, oscillators and the engine of engine.js. It only listens: nothing here changes the ride.
import { createEngine } from './engine.js';
import { clamp, smoothstep } from './math.js';
import { contact } from './world.js';

const { abs, exp, hypot, max, min, random } = Math;
const IDLE = 1650, IDLING = 0.15, LIMIT = 7800, SPIN = 6300, CHANGE = 0.93; // 1/min, bike.rpm there; 1/min at bike.rpm = 1 for a free engine and for a spinning wheel; where the gearbox changes up
/** Engine speed to hear, 1/min. free: how far the clutch is pulled. In gear the rider changes up early, as a big single pulls from low down: nearly the same few revs again in every gear, and in a tall one they climb slowly. Only a wheel that spins takes it higher, and the gas with the clutch pulled highest. */
export function revsOf(rpm, gear, free = 0, load = 0) {
  const idle = IDLE * min(1, rpm / IDLING), over = max(0, rpm - IDLING) / (1 - IDLING), pull = 2920 + 85 * gear; // what it gains in this gear
  const held = max(idle + pull * min(over, (CHANGE - IDLING) / (1 - IDLING)), idle + 900 * load * min(1, rpm / IDLING)); // full gas from a stand: the clutch slips
  return held + (SPIN - held) * smoothstep(rpm, CHANGE, 1) * (1 - free) + (idle + (LIMIT - IDLE) * over - held) * free;
}
/** What the ear has heard of a bike: gear and clutch as they change, and how much unburnt gas lies in the pipe, 0 to 1. */
export const earOf = (bike) => ({ gear: bike.gear, free: bike.sim.clutch, gas: bike.throttle, sour: 0 });
export function listen(ear, bike, dt) {
  const step = bike.throttle - ear.gas;
  ear.gas = bike.throttle; ear.gear += (bike.gear - ear.gear) * min(1, 8 * dt); ear.free += (bike.sim.clutch - ear.free) * min(1, 14 * dt); // as fast as bike.rpm settles, or a change of gear would chirp
  ear.sour = min(1, ear.sour * exp(-dt / 0.4) + (step < 0 ? -1.3 * step * smoothstep(bike.rpm, 0.3, 0.7) : 0.5 * step * ear.free)); // gas that is shut at high revs, or torn open on a free engine
}
const STORE = 'motard-sound', under = {}; // under: the surface nearest to the wreck

/** What the bike sounds like right now: loudness from 0 to 1, pitch in Hz, crack: how likely a stroke lights what is left in the pipe. `clock` in seconds times the rev limiter's stutter; ear: see listen(). */
export function soundOf(bike, clock, ear = earOf(bike)) {
  const { rpm, sim, vel, pos, crashed, ragdoll, wheels: { front, rear } } = bike, speed = hypot(vel.x, vel.y, vel.z);
  const limited = rpm > 0.985 && clock * 12 % 1 < 0.42, load = sim.shift > 0 || limited || crashed ? 0 : bike.throttle;
  const fire = max(3, revsOf(rpm, ear.gear, ear.free, load) / 120); // a four-stroke single fires every other turn
  const earth = min(1, max(front.soil + front.turf, rear.soil + rear.turf)); // dirt and grass do not squeal: they rumble and hiss
  // A tire near its limit sings before it lets go. Wet, it hisses.
  const slides = (wheel) => (wheel.grounded && !crashed ? max(wheel.slip, 0.2 * wheel.near) * smoothstep(max(abs(wheel.speed), speed), 0.5, 5) : 0);
  const skid = (wheel) => (1 - wheel.wet) * (1 - wheel.soil - wheel.turf) * slides(wheel);
  const wash = (wheel) => max(wheel.deep * smoothstep(max(abs(wheel.speed), speed), 1, 16), 0.7 * wheel.wet * slides(wheel)); // the water it throws, or slides on
  const rolling = (front.grounded || rear.grounded) && !crashed ? min(1, speed / 30) : 0, flat = crashed && contact(pos.x, pos.y, pos.z, under).d < 1.2;
  return {
    engine: smoothstep(rpm, 0.03, 0.12) * (0.62 + 0.13 * min(1, rpm) + 0.25 * load) * (1 - 0.35 * smoothstep(fire, 38, 60)), fire, load, // up there it is sharp enough
    crack: crashed ? 0 : max(limited ? 0.12 : 0, 0.32 * ear.sour * (1 - 0.6 * bike.throttle), bike.throttle < 0.12 && rpm > 0.45 ? 0.03 : 0),
    skid: max(skid(rear), skid(front)), whine: 620 + 260 * min(1, speed / 20) + (skid(front) > skid(rear) ? 180 : 0),
    roll: min(1, rolling + earth * (0.25 * min(1, speed / 12) + 0.35 * max(rear.slip, front.slip) * smoothstep(max(abs(rear.speed), speed), 0.5, 5))), earth, wash: crashed ? max(...[bike, ragdoll].map((b) => b.deep * smoothstep(hypot(b.vel.x, b.vel.z), 0.5, 8))) : max(wash(front), wash(rear)), wind: min(1, (speed / 36) ** 2),
    scrape: bike.scrape ? min(1, 0.35 + speed / 12) : flat ? 0.8 * (1 - 0.7 * bike.deep) * smoothstep(speed, 0.5, 9) : 0,
  };
}

/** Plugs the engine into `out`; returns what tells it how it runs. It lives in the browser's thread for sound, where no slow picture can make it stumble, and on the page's own where there is none. */
function startEngine(ctx, out) {
  let tell = () => {};
  const here = () => {
    const node = ctx.createScriptProcessor(1024, 1, 1), engine = createEngine(ctx.sampleRate);
    node.onaudioprocess = ({ outputBuffer }) => engine.fill(outputBuffer.getChannelData(0)); node.connect(out);
    tell = (s) => { node.told = engine.set(s); }; // and so the node is not swept away
  };
  if (!ctx.audioWorklet) here(); else {
    const text = `const create = ${createEngine}; registerProcessor('engine', class extends AudioWorkletProcessor { constructor() { super(); const { set, fill } = create(sampleRate); this.fill = fill; this.port.onmessage = ({ data }) => set(data); } process(_, [[out]]) { this.fill(out); return true; } });`;
    ctx.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(text)}`).then(() => { const node = new AudioWorkletNode(ctx, 'engine', { numberOfInputs: 0, outputChannelCount: [1] }); node.connect(out); tell = (s) => node.port.postMessage(s); }).catch(here);
  }
  return (s) => tell(s);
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
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  const noise = make('BufferSource', { buffer, loop: true }), slow = make('BufferSource', { buffer, loop: true, playbackRate: 0.0006 }); // the second one wanders about 25 times a second
  const all = make('DynamicsCompressor', { threshold: -12, knee: 8, ratio: 8, attack: 0.003, release: 0.12 }, out);

  const engine = gain(0, all), tell = startEngine(ctx, engine);

  // tyres: a rubber howl with hiss around it, over the hum of rolling
  const skid = gain(0, all), howl = filter('bandpass', 900, 3, gain(0.5, skid)), tones = [0.994, 1.009].map((tune) => ({ tune, node: make('Oscillator', { type: 'sawtooth' }, howl) }));
  for (const { node } of tones) slow.connect(gain(60, node.detune));
  noise.connect(filter('bandpass', 1500, 0.8, gain(0.55, skid)));
  const roll = gain(0, all), hum = filter('lowpass', 200, 0.4, roll), wind = gain(0, all), air = filter('bandpass', 500, 0.5, wind); noise.connect(hum); noise.connect(air);
  const wash = gain(0, all); noise.connect(filter('bandpass', 1900, 0.35, wash));
  // plastic and steel on the road
  const scrape = gain(0, all), grit = gain(0.6, scrape); slow.connect(gain(0.9, grit.gain));
  for (const [frequency, Q] of [[1750, 5], [2900, 9], [4300, 8]]) noise.connect(filter('bandpass', frequency, Q, grit));

  for (const node of [noise, slow, ...tones.map((o) => o.node)]) node.start();
  const glide = (param, value, t, time = 0.03) => param.setTargetAtTime(value, t, time);
  /** Something that sounds once: starts at full and dies away in `time`. */
  const once = (node, level, time, t, to) => {
    const fade = gain(0, to); fade.gain.setValueAtTime(level, t); fade.gain.exponentialRampToValueAtTime(1e-4, t + time);
    node.connect(fade); return fade;
  };
  const thud = (from, to, level, time, t) => { const o = make('Oscillator', { frequency: from }); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time * 0.7); once(o, level, time, t, all); o.start(t); o.stop(t + time); };
  const burst = (type, frequency, Q, level, time, t) => { const n = make('BufferSource', { buffer }), f = filter(type, frequency, Q); n.connect(f); once(f, level, time, t, all); n.start(t, random() * 1.5, time); };

  return {
    set(s, t) { // the engine leads: everything else stays below it, by ear
      tell({ fire: s.fire, load: s.load, crack: s.crack }); glide(engine.gain, 0.9 * s.engine, t, 0.012);
      glide(skid.gain, 0.055 * s.skid, t, 0.05); for (const { tune, node } of tones) glide(node.frequency, s.whine * tune, t, 0.06); glide(howl.frequency, s.whine * 1.6, t, 0.06);
      glide(roll.gain, (0.08 + 0.1 * s.earth) * s.roll, t); glide(hum.frequency, (120 + 420 * s.roll) * (1 - 0.45 * s.earth), t);
      glide(wash.gain, 0.05 * s.wash, t, 0.05);
      glide(wind.gain, 0.1 * s.wind, t, 0.1); glide(air.frequency, 320 + 600 * s.wind, t, 0.1);
      glide(scrape.gain, 0.085 * s.scrape, t, 0.02);
    },
    hit(kind, level, t) {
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
  let ctx = null, out = null, voices = null, loud = 1, muted = stored(), clock = 0, retry = 0, ear = null, fell = 0, plunged = 0, ran = false; // fell: how fast the bike went up or down in the last frame; plunged: how hard wreck and rider had hit the water by then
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
      clock += dt; retry -= dt; listen(ear ??= earOf(bike), bike, dt);
      if (muted || !allowed()) return;
      build();
      if (!ctx) return;
      if (ctx.state !== 'running') { if (retry <= 0) { retry = 0.5; settle(false); } return; }
      ran = true;
      const t = ctx.currentTime, now = soundOf(bike, clock, ear);
      voices.set(now, t);
      if (dive > 0.5) voices.hit('splash', clamp(dive / 12, 0.15, 1), t);
      if (knock) voices.hit('cone', clamp(knock / 8, 0.2, 1), t);
      if (bike.crashed === 'into the void' && !events.length && stop > 8) voices.hit('crash', 1, t); // the wreck comes down
      for (const e of events) if (e.reason === 'into the void') continue; else if (e.type === 'crash') voices.hit('crash', clamp(hypot(bike.vel.x, bike.vel.y, bike.vel.z) / 12, 0.35, 1), t); else voices.hit('land', clamp((e.impact ?? 0) / 7, 0.15, 1), t); // a foot put down is a soft one
    },
  };
}
