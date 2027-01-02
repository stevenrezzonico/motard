// Names the stunt in progress for the HUD, and lists what was finished for score.js.
import { heightAt } from './world.js';

const DEG = 180 / Math.PI, GRACE = 0.2, SHOW_DONE = 2.2;
const WARN = 0.5, KEEP = 0.1; // a warning shows above WARN and stays until KEEP below it
const SPIN = { front: 150 / DEG, rear: 30 / DEG, all: 320 / DEG, gap: 0.6 }; // the 360: least turn on each wheel and in all, rad; longest time between them, s
const WALLS = { loop: 'LOOP', corkscrew: 'CORKSCREW', bank: 'WALL RIDE', wall: 'WALL RIDE', bowl: 'BOWL', pool: 'POOL', pipe: 'FULL PIPE' }, STEEP = 0.8, ROUND = -0.9; // pieces of park.js; upward part of the wall's normal: less than that counts as a wall, and as upside down
const seconds = (t) => `${t.toFixed(1)} s`, held = (s) => `${seconds(s.wheel)}${s.far >= 10 ? ` · ${Math.round(s.far)} m` : ''}`; // how long it was held, and how far it went

const noSpin = () => ({ wheel: null, turned: 0, front: 0, gap: 0 });
export const createStunts = () => ({ wheel: 0, kind: null, far: 0, gap: 0, clutchUp: false, scrape: 0, drift: 0, air: null, spin: noSpin(), warning: null, wall: null, nose: null, round: false, tail: 0, burn: 0, done: null, doneTime: 0, feats: [] }); // feats: what was finished in the last picture, as [kind of score.js, how much]

function finish(s, name, detail, ...feats) {
  s.done = { name, detail, kind: 'done' };
  s.feats.push(...feats);
  s.doneTime = SHOW_DONE;
}

/** What a jump counts as. */
function airFeats({ turned, whip, over, half }, time) {
  const n = flips(turned, true);
  return [['air', time], ...(n ? [[turned > 0 ? 'backflip' : 'frontflip', n]] : []), ...(half > 1.9 ? [['wall180', 1]] : whip > 0.45 ? [['whip', Math.round(whip * 60)]] : []), ...(over ? [['void', 1]] : [])];
}
/** Whole flips. Take-off and landing slopes eat part of a turn, and a landing on the rear wheel another: who has landed on the wheels was the right way up, so there the nearest number counts. */
const flips = (turned, landed) => landed ? Math.round(Math.abs(turned) / (2 * Math.PI)) : Math.floor((Math.abs(turned) + 1.4) / (2 * Math.PI));
function airStunt({ turned, whip, over, half }, time, landed) {
  if (over) { const [name, detail] = airStunt({ turned, whip, half }, time, landed) ?? ['AIR', seconds(time)]; return [name === 'AIR' ? 'VOID JUMP' : `${name} OVER THE VOID`, detail]; }
  const n = flips(turned, landed), flip = turned > 0 ? 'BACKFLIP' : 'FRONTFLIP';
  if (n > 0) return [n > 1 ? `${flip} x${n}` : flip, seconds(time)];
  if (Math.abs(turned) > 1.9) return [flip, `${Math.round(Math.abs(turned) * DEG)}°`];
  if (half > 1.9) return ['WALL 180', `${Math.round(half * DEG)}°`];
  if (whip > 0.45) return ['WHIP', `${Math.round(whip * 60)}°`];
  return time > 0.45 ? ['AIR', seconds(time)] : null;
}

/** Half a turn or more on the front wheel, carried on round the same way on the rear one. True once, when the front comes down again. */
function finished360(s, bike, dt) {
  if (bike.stoppie && s.spin.wheel !== 'front') s.spin = noSpin();
  const { spin } = s, wheel = bike.stoppie ? 'front' : bike.wheelie && spin.wheel ? 'rear' : null;
  if (!wheel && !spin.wheel) return false;
  spin.turned += bike.rates.turn * dt;
  if (wheel) {
    if (wheel === 'front') spin.front = spin.turned;
    spin.wheel = wheel; spin.gap = 0;
    return false;
  }
  if ((spin.gap += dt) <= (spin.wheel === 'rear' ? GRACE : SPIN.gap)) return false;
  s.spin = noSpin();
  const way = Math.sign(spin.front);
  return spin.wheel === 'rear' && spin.front * way >= SPIN.front && (spin.turned - spin.front) * way >= SPIN.rear && spin.turned * way >= SPIN.all;
}

/** Keeps count of a ride on a wall. Returns what to call it while it lasts. */
function wallRide(s, { wheels: { front, rear } }, dt) {
  const wheel = rear.on ? rear : front, name = WALLS[wheel.on?.name], { wall } = s, steep = name && wheel.n.y < STEEP;
  if (wall && !steep && name === wall.name) wall.back = true; // on its flat end: ridden off, not fallen off
  if (wall && (steep ? wall.name !== name : (wall.gap += dt) > 0.4)) {
    if (wall.name === 'LOOP' || wall.name === 'CORKSCREW') { if (wall.low < ROUND && wall.back) finish(s, wall.name, 'all the way round', [wall.name.toLowerCase(), 1]); } else if (wall.time > 0.8) finish(s, wall.low < ROUND ? 'UPSIDE DOWN' : wall.name, seconds(wall.time), ['wall', wall.time]);
    s.wall = null;
  }
  if (!steep) return null;
  s.wall ??= { name, time: 0, low: 1, gap: 0, back: false };
  s.wall.time += dt; s.wall.gap = 0; s.wall.back = false; s.wall.low = Math.min(s.wall.low, wheel.n.y);
  return [wheel.n.y < ROUND ? 'UPSIDE DOWN' : name, `${Math.round(Math.acos(Math.max(-1, wheel.n.y)) * DEG)}°  ${seconds(s.wall.time)}`];
}

const FALLS = ['tip', 'loop', 'bars', 'slide'], LEFT = ['TIPPING', 'body left'], RIGHT = ['TIPPING', 'body right'];
const ADVICE = { loop: ['LOOPING OUT', 'body forward'], bars: ['OVER THE BARS', 'body back'], slide: ['DRIFT', 'body into the turn'] };
/** What to do about the fall that is closest, or nothing. */
function warn(s, { risk }) {
  let worst = null, most = WARN;
  for (const fall of FALLS) {
    const level = Math.abs(risk[fall]) + (fall === s.warning ? KEEP : 0);
    if (level > most) { worst = fall; most = level; }
  }
  s.warning = worst;
  return worst === 'tip' ? (risk.tip > 0 ? LEFT : RIGHT) : ADVICE[worst];
}

/** How far the nose has come round since it pointed up the wall most, rad: the 180 is up the wall nose first and down it nose first. */
function halfTurn(s, { F, grounded, wheels: { front, rear } }) {
  const wheel = rear.on ? rear : front;
  if (grounded && !(wheel.on && wheel.n.y < STEEP && wheel.n.y > -0.2)) s.nose = null; // on the flat again, or on the way over the top of a loop
  else if (grounded && F.y > (s.nose?.y ?? 0.5)) s.nose = { x: F.x, y: F.y, z: F.z };
  return s.nose ? Math.acos(Math.max(-1, Math.min(1, F.x * s.nose.x + F.y * s.nose.y + F.z * s.nose.z))) : 0;
}

/** Call once per frame. Returns { name, detail, kind } with kind 'active' | 'done' | 'warn' | 'crash', or null. */
export function updateStunts(s, bike, events, dt) {
  s.feats = [];
  if (bike.crashed) {
    Object.assign(s, createStunts());
    return { name: bike.crashed.toUpperCase(), detail: '', kind: 'crash' };
  }
  const half = halfTurn(s, bike);
  if (bike.air) s.air = { half, turned: bike.air.turned, whip: Math.abs(bike.air.whipMax), time: bike.airTime, over: s.air?.over || heightAt(bike.pos.x, bike.pos.z) < -9 };
  if (s.air && events.some((e) => e.type === 'land')) {
    const landed = airStunt(s.air, s.air.time, true);
    if (landed) finish(s, landed[0], 'landed', ...airFeats(s.air, s.air.time));
  }
  if (bike.grounded && half > 1.9 && !s.round) finish(s, 'WALL 180', `${Math.round(half * DEG)}°`, ['wall180', 1]); // a wall that leans back carries the wheels most of the way round
  s.round = half > 1.9;
  if (bike.grounded) s.air = null;

  if (events.some((e) => e.type === 'dab')) { s.kind = null; s.wheel = s.far = s.tail = 0; s.spin = noSpin(); finish(s, 'FOOT DOWN', 'too slow'); } // ends the stunt, and it does not count
  const kind = bike.wheelie ? 'WHEELIE' : bike.stoppie ? 'STOPPIE' : null;
  if (kind && (!s.kind || s.kind === kind)) {
    if (!s.kind) s.clutchUp = kind === 'WHEELIE' && bike.sim.kick > 2;
    s.kind = kind; s.wheel += dt; s.far += Math.abs(bike.speed) * dt; s.gap = 0;
  } else if (s.kind && ((s.gap += dt) > GRACE || kind)) {
    if (s.wheel > 0.8) finish(s, s.kind, held(s), [s.kind.toLowerCase(), s.far, s.wheel], ...(s.tail > 0.5 ? [['scrape', s.tail]] : []));
    s.kind = null; s.wheel = s.far = s.tail = 0;
  }
  if (finished360(s, bike, dt)) finish(s, '360', 'stoppie to wheelie', ['spin', 1]);
  const wall = wallRide(s, bike, dt);
  s.scrape = bike.scrape ? 0.5 : Math.max(0, s.scrape - dt); // stays up between bounces
  if (s.scrape && s.kind) s.tail += dt;
  const drifting = bike.loose > 0.2 && Math.abs(bike.slide) > 0.14;
  if (drifting) s.drift += dt;
  else if (s.drift) { if (s.drift > 0.8) finish(s, 'DRIFT', seconds(s.drift), ['drift', s.drift]); s.drift = 0; }
  const burning = !kind && bike.wheels.rear.grounded && Math.abs(bike.speed) < 2 && bike.wheels.rear.speed > 5;
  if (burning) s.burn += dt;
  else if (s.burn) { if (s.burn > 1.5) finish(s, 'BURNOUT', seconds(s.burn), ['burnout', s.burn]); s.burn = 0; }
  s.doneTime -= dt;

  const active = (name, detail, k = 'active') => ({ name, detail, kind: k });
  if (bike.tuck > 0.15) return active('FRONT SLIDE', 'off the brake', 'warn');
  const warning = warn(s, bike);
  if (warning) return active(...warning, 'warn');
  if (wall) return active(...wall);
  if (drifting) return active('DRIFT', `${Math.round(Math.abs(bike.slide) * DEG)}°  ${seconds(s.drift)}`);
  if (s.air) { const a = airStunt(s.air, s.air.time); if (a) return active(...a); }
  if (s.scrape && s.kind) return active('TAIL SCRAPE', held(s));
  if (s.kind && s.wheel > 0.35) {
    const tilt = Math.abs(bike.pitch) * DEG, balanced = s.wheel > 1 && tilt > 48 && tilt < 72;
    const name = balanced ? `${s.kind} · BALANCE POINT` : s.clutchUp && s.wheel < 1.2 ? 'CLUTCH-UP' : s.kind;
    return active(name, held(s));
  }
  if (burning) return active('BURNOUT', seconds(s.burn));
  return s.doneTime > 0 ? s.done : null;
}
