import test from 'node:test';
import assert from 'node:assert/strict';
import { createBike, resetBike, stepBike, stepCones, SUSPENSION_TRAVEL, TUNING, wreck } from '../src/physics.js';
import { Quaternion, Vector3 } from '../src/math.js';
import { createCones, FEATURES, heightAt, LOT } from '../src/world.js';
import { createInputState, mapInput } from '../src/input.js';

const DT = 1 / 120;
/** Rides with control(bike, time) until a crash or the time is up. */
function ride(seconds, control, { speed = 0, at, each } = {}) {
  const bike = createBike(), events = [];
  if (at) resetBike(bike, at);
  const yaw = at?.yaw ?? 0;
  bike.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
  bike.speed = bike.sim.wheelSpeed = speed;
  let t = 0;
  for (; t < seconds && !bike.crashed; t += DT) {
    stepBike(bike, control(bike, t), DT);
    events.push(...bike.events.splice(0));
    each?.(bike, t);
  }
  return { bike, events, t };
}
const KICKER = { x: 24, z: -25, yaw: 0 };
/** What a rider sees of the bike, `by` seconds late. */
function delayed(by) {
  const seen = [];
  return (b) => {
    seen.push({ pitch: b.pitch, pitchRate: b.rates.pitch, lean: b.lean, leanRate: b.rates.lean, tip: b.risk.tip, loop: b.risk.loop, bars: b.risk.bars, loose: b.loose, tuck: b.tuck });
    return seen[Math.max(0, seen.length - 1 - Math.round(by / DT))];
  };
}
/** The body thrown against the way the bike is falling, sideways. */
const upright = (seen) => -2.4 * seen.lean - 1.3 * seen.leanRate;

test('stands still at rest', () => {
  const { bike } = ride(3, () => ({}));
  assert.equal(bike.crashed, null);
  assert.ok(Math.abs(bike.speed) < 0.01 && Math.abs(bike.pitch) < 0.01, `${bike.speed} ${bike.pitch}`);
  assert.ok(Math.abs(bike.wheels.front.compression - TUNING.suspensionSag) < 0.005);
});

/** A wheelie held at a pitch with throttle and rear brake; `side` is what the rider does about falling sideways. Returns how long it was up. */
function wheelie(seconds, side, { steer = 0, goal = 0.95, speed = 8, until = seconds } = {}) {
  const look = delayed(0.15);
  let up = 0;
  const { bike, t } = ride(seconds, (b, t) => {
    const seen = look(b), e = goal - seen.pitch - 0.28 * seen.pitchRate;
    if (t < 0.5) return { throttle: 1, clutch: t < 0.3 ? 1 : 0, weight: -0.6 };
    if (t > until) return { rearBrake: b.pitch > 0.3 ? 1 : 0 };
    return { throttle: Math.max(0, 0.12 + e * 1.1), rearBrake: Math.max(0, -e * 1.5 - 0.1), weight: -0.6, steer: b.pitch > 0.6 ? steer : 0, sway: side(seen, b, t) };
  }, { speed, each: (b) => { b.pos.x = 0; b.pos.z = -60; if (b.wheelie) up += DT; } });
  return { bike, up, t };
}

test('a rider with 150 ms reactions holds a wheelie for 10 s', () => {
  const { bike, up } = wheelie(11, upright);
  assert.equal(bike.crashed, null);
  assert.ok(up > 10, `up for ${up} s`);
});

test('on one wheel the bike tips over sideways, faster when steered, and the body keeps it up', () => {
  const handsOff = () => 0, long = wheelie(11, handsOff);
  assert.equal(long.bike.crashed, 'tipped over');
  assert.ok(long.up > 3 && long.up < 8, `a straight one lasts ${long.up} s`);
  const short = wheelie(3.5, handsOff, { until: 2 });
  assert.ok(short.up > 1.5 && !short.bike.crashed && Math.abs(short.bike.lean) < 0.05, `a short one needs nothing: ${short.bike.crashed}`);
  for (const steer of [0.8, -0.8]) {
    const thrown = wheelie(11, handsOff, { steer });
    assert.equal(thrown.bike.crashed, 'tipped over');
    assert.ok(thrown.up > 1 && thrown.up < 4 && thrown.bike.lean * steer < 0, `steered, it falls to the outside after ${thrown.up} s`);
    assert.equal(wheelie(6, (seen) => upright(seen) + 0.4 * steer, { steer }).bike.crashed, null, 'leaning into the turn carries it round');
    let late = false;
    const caught = wheelie(9, (seen, b) => { late ||= Math.abs(seen.tip) > 0.5; return late ? upright(seen) : 0; }, { steer: 0.3 * steer });
    assert.ok(late && !caught.bike.crashed, `the warning leaves time to save it: ${caught.bike.crashed}`);
  }
});

test('full throttle loops out, and the rear brake saves it', () => {
  assert.equal(ride(3, () => ({ throttle: 1, weight: -1 })).bike.crashed, 'looped out');
  let saved = false;
  const { bike } = ride(4, (b) => {
    saved ||= b.pitch > 1;
    return saved ? { rearBrake: 1 } : { throttle: 1, weight: -1 };
  });
  assert.ok(saved);
  assert.equal(bike.crashed, null);
  assert.ok(Math.abs(bike.pitch) < 0.1);
});

test('weight forward, then thrown back, lifts the front at any speed, the faster the slower; back alone or too slowly does not', () => {
  let before = 0;
  for (const speed of [3, 8, 16, 24, 33]) {
    const lift = (weight) => { // s from the throw until the front is 25° up, and the highest it gets, rad
      let most = 0, rise = Infinity;
      const { bike } = ride(3, (b, t) => ({ weight: weight(t) }), { speed, at: { x: 0, z: -150, yaw: 0 }, each: (b, t) => { b.pos.x = 0; b.pos.z = -150; most = Math.max(most, b.pitch); if (b.pitch > 0.436) rise = Math.min(rise, t - 0.3); } });
      return [bike.crashed ? Infinity : rise, most];
    };
    const [rise] = lift((t) => (t < 0.3 ? 1 : -1));
    assert.ok(rise > before + 0.05 && rise < 1.2, `${speed} m/s: ${rise} s, slower bike ${before} s`);
    before = rise;
    for (const [name, weight] of [['back alone', (t) => (t < 0.3 ? 0 : -1)], ['forward alone', (t) => (t < 0.3 ? 1 : 0)], ['a slow one', (t) => Math.max(-1, 1 - t)]]) assert.ok(lift(weight)[1] < 0.1, `${name}, ${speed} m/s: ${lift(weight)[1]}`);
  }
  assert.ok(before > 0.8, `${before} s at 33 m/s`);
});

test('in a slow wheelie on the rear brake the body thrown from all the way back to forward makes the bike hop, once, the same at every picture rate', () => {
  /** Up into a wheelie of `goal` rad with the body at `back`, then `move(s since)` as the body. Returns the most both wheels were off the ground, m. */
  const hop = (move, { speed = 3, goal = 0.75, back = -1, hz = 120, brake = 1 } = {}) => {
    const b = createBike({ x: 0, z: -60, yaw: 0 }); b.vel.set(0, 0, speed); b.speed = b.sim.wheelSpeed = speed;
    let since = -1, high = 0, jumps = 0, up = false;
    for (let i = 0; i < 4 * hz && !b.crashed; i++) {
      const want = goal - b.pitch - 0.35 * b.rates.pitch;
      if (since < 0 && b.pitch > goal - 0.05) since = 0; else if (since >= 0) since += 1 / hz;
      stepBike(b, since < 0 ? { weight: back, throttle: Math.min(1, Math.max(0, 0.25 + 1.5 * want)), rearBrake: Math.min(1, Math.max(0, -2 * want)) } : { weight: move(since), rearBrake: since < 0.4 ? brake : 0 }, 1 / hz);
      if (!b.grounded && !up && since >= 0) jumps++;
      up = !b.grounded;
      if (since >= 0) high = Math.max(high, Math.min(b.wheels.front.pos.y, b.wheels.rear.pos.y) - 0.31);
    }
    assert.ok(since >= 0 && !b.crashed && b.pitch < 0.1, `${speed} m/s, ${goal} rad: ${b.crashed}`);
    return { high, jumps };
  };
  for (const speed of [1.5, 3]) for (const goal of [0.5, 0.75, 1]) for (const move of [() => 1, (t) => (t < 0.15 ? 1 : 0)]) {
    const { high, jumps } = hop(move, { speed, goal });
    assert.ok(high > 0.1 && high < 0.52 && jumps === 1, `${speed} m/s, ${goal} rad: ${high} m, ${jumps} jumps`);
  }
  assert.ok(Math.abs(hop(() => 1, { hz: 25 }).high - hop(() => 1, { hz: 240 }).high) < 0.03);
  for (const [name, move, more] of [['slowly', (t) => Math.min(1, 4 * t - 1)], ['only to the middle', () => 0], ['a little forward', () => 0.35], ['from half back', () => 1, { back: -0.6 }], ['without the brake', () => 1, { brake: 0 }], ['at speed', () => 1, { speed: 9 }]]) assert.ok(hop(move, more).high < 0.02, `${name}: ${hop(move, more).high} m`);
});

test('on a standing bike the same throw lifts nothing, with the clutch in or out, nor on one that rolls back', () => {
  for (const speed of [0, 0.5, -1]) for (const clutch of [0, 1]) {
    let most = 0;
    ride(3, (b, t) => ({ weight: t % 1 < 0.4 ? 1 : -1, clutch }), { speed, each: (b) => { most = Math.max(most, b.pitch); } });
    assert.ok(most < 0.06, `${speed} m/s, clutch ${clutch}: ${most} rad`);
  }
});

test('such a wheelie can be held, slow and fast, with 150 ms reactions', () => {
  for (const speed of [4, 14, 24, 34]) {
    const look = delayed(0.15), cruise = 0.04 + 0.9 * (speed / 36) ** 2;
    let up = 0, high = false;
    const { bike } = ride(6, (b, t) => {
      const seen = look(b), e = 0.85 - seen.pitch - 0.25 * seen.pitchRate;
      high ||= seen.pitch > 0.4;
      if (t < 0.3) return { throttle: cruise, weight: 1 };
      if (!high) return { throttle: cruise + 0.35, weight: -1 };
      return { throttle: Math.max(0, cruise + 0.1 + 2 * e), rearBrake: Math.max(0, -1.5 * e - 0.15), weight: -0.4 - 1.6 * e, sway: upright(seen) };
    }, { speed, at: { x: 0, z: -150, yaw: 0 }, each: (b) => { b.pos.x = 0; b.pos.z = -150; if (b.wheelie) up += DT; } });
    assert.ok(!bike.crashed && up > 5, `${speed} m/s: up for ${up} s, ${bike.crashed}`);
  }
});

/** Rolls at walking pace, pops the clutch and circles on the rear wheel; after 5 s `then` may change what the hands do. tight: the lean, pace: m/s, late: the rider's reaction, s. */
function circle(side, then = () => ({}), { tight = 0.45, pace = 2.2, late = 0.2 } = {}) {
  const look = delayed(late), clamp = (v, lo = -1) => Math.max(lo, Math.min(1, v)), out = { up: 0, turned: 0, way: 0 };
  let up = false, circling = false;
  const { bike, events } = ride(12, (b, t) => {
    const seen = look(b), fast = Math.hypot(b.vel.x, b.vel.z) - pace, e = 1.2 + 0.07 * clamp(fast) - seen.pitch - 0.45 * seen.pitchRate;
    up ||= seen.pitch > 0.45; circling ||= t > 2;
    if (!up) return { throttle: 0.6, weight: -1, clutch: t < 0.35 ? 1 : 0 };
    const hands = { throttle: Math.min(0.6, Math.max(0, 0.9 * (e - 0.1) - 0.12 * fast)), rearBrake: fast > 0.6 && e < 0.05 ? 1 : 0, weight: clamp(-1.1 * e), steer: circling ? side : 0, sway: clamp(2 * ((circling ? tight * side : 0) - seen.lean) - 0.9 * seen.leanRate) };
    return t > 5 ? { ...hands, ...then(side, b) } : hands;
  }, { speed: 1.5, at: { x: 30, z: -122, yaw: 0 }, each: (b, t) => {
    b.pos.x = 30; b.pos.z = -122; // on the spot: some would ride into the void
    if (b.wheelie) out.up += DT;
    if (t > 3) { out.turned += b.rates.turn * DT * side; out.way += Math.hypot(b.vel.x, b.vel.z) * DT; }
  } });
  return { ...out, pace: out.way / 9, crashed: bike.crashed, dab: events.some((e) => e.type === 'dab'), bike };
}

test('a slow wheelie goes round in small circles; too much body or no steering, and it falls; brought down too slowly, it takes a foot', () => {
  const held = []; // many riders: one alone may fail by chance
  for (const side of [1, -1]) for (const late of [0.15, 0.2]) for (const tight of [0.35, 0.45, 0.55]) for (const pace of [1.8, 2.2, 2.6]) held.push(circle(side, undefined, { tight, pace, late }));
  const good = held.filter((r) => !r.crashed && r.up > 11 && r.turned > 3.5 * Math.PI && r.turned < 9 * 3.5 && r.pace < 4);
  assert.ok(good.length > 0.8 * held.length, `${good.length} of ${held.length}`);
  for (const side of [1, -1]) {
    for (const [name, then] of Object.entries({ body: () => ({ sway: side }), hands: () => ({ steer: 0, sway: 0 }) })) assert.equal(circle(side, then).crashed, 'tipped over', `${name}, ${side}`);
    for (const weight of [-1, 0]) {
      const down = circle(side, () => ({ throttle: 0, rearBrake: 1, weight, steer: 0 }));
      assert.ok(!down.crashed && down.dab && down.bike.speed < 0.3, `gas shut, body ${weight}: ${down.crashed}, ${down.dab}, ${down.bike.speed} m/s`);
    }
    const from = (lean) => circle(side, (_, b) => { if (b.wheelie) b.rates.lean = 8 * (lean * side - b.lean); return { throttle: 0, rearBrake: 1, weight: 1 }; });
    assert.ok(from(0.4).dab && from(0.4).crashed === null && from(0.75).crashed === 'tipped over', `a foot holds 23 degrees, not 43: ${from(0.4).crashed}, ${from(0.75).crashed}`);
  }
});

test('tail scrape: the rear fender catches a wheelie that went too far, and there is time to save it', () => {
  const scrape = (way, late, speed = 7) => {
    let touch = null, scraped = 0;
    const { bike } = ride(5, (b, t) => {
      if (b.scrape) { touch ??= t; scraped += DT; }
      if (touch !== null && t > touch + late) return way;
      return t < 0.35 ? { throttle: 1, clutch: t < 0.2 ? 1 : 0, weight: -0.8 } : { throttle: 0.55, weight: -0.2 };
    }, { speed });
    return { bike, scraped };
  };
  for (const speed of [0.5, 3, 7, 12]) for (const way of [{}, { rearBrake: 1 }, { weight: 1 }]) {
    const { bike, scraped } = scrape(way, 0.35, speed), name = `${speed} m/s ${JSON.stringify(way)}: scraped ${scraped} s, ${bike.crashed}`;
    assert.ok(scraped > 0.3 && !bike.crashed, name);
    assert.ok(Math.abs(bike.pitch) < 0.1, `${name}, pitch ${bike.pitch}`);
  }
  const riding = scrape({ throttle: 0.35, weight: 0.5 }, 0.35), sat = scrape({ throttle: 0.55 }, 0.35);
  assert.equal(sat.bike.crashed, 'looped out');
  assert.ok(sat.scraped > 0.7 && sat.scraped < 1.6, `without weight forward it folds after ${sat.scraped} s`);
  assert.ok(riding.scraped > 3 && !riding.bike.crashed, `half throttle scraped ${riding.scraped} s`);
  assert.ok(riding.bike.speed > 7 && riding.bike.speed < 15, `it settles to a pace instead of running away: ${riding.bike.speed} m/s`);
  assert.equal(scrape({ throttle: 1 }, 0).bike.crashed, 'looped out');
});

test('tail scrape: with the gas shut the tail only slows the bike, it never pushes it along', () => {
  for (const kmh of [0, 12, 20]) for (const weight of [-1, -0.5]) {
    const bike = createBike(); let scraped = 0, before = Infinity, gained = 0;
    bike.quat.setFromAxisAngle({ x: 1, y: 0, z: 0 }, -1.35); bike.pos.y = 0.95; bike.vel.z = bike.speed = bike.sim.wheelSpeed = kmh / 3.6; bike.gear = 1;
    for (let t = 0; t < 4 && !bike.crashed; t += DT) { stepBike(bike, { weight }, DT); if (bike.scrape && t > 0.6) { gained = Math.max(gained, bike.vel.z - before); scraped += DT; } before = bike.vel.z; }
    assert.ok(scraped > 0.3 && !bike.crashed && gained < 0.05 && bike.vel.z < 1, `${kmh} km/h, body ${weight}: scraped ${scraped} s, gained ${gained}, ${bike.vel.z} m/s at the end, ${bike.crashed}`);
  }
});

test('a power wheelie out of a turn with the body still outside can be caught late; a leaned one at speed turns by itself', () => {
  for (const kmh of [25, 45, 80]) for (const side of [1, -1]) for (const late of [0.3, 0.6]) {
    const look = delayed(0.15); let up = null;
    const { bike } = ride(5, (b, t) => {
      const seen = look(b); b.pos.x = 0; b.pos.z = -60;
      if (t < 1.45) return { steer: 0.8 * side, throttle: 0.45, weight: t > 1.2 ? 1 : 0 };
      if (!b.wheels.front.grounded) up ??= t;
      return up !== null && t > up + late ? { weight: -1, sway: upright(seen), throttle: Math.max(0, 0.3 + 1.5 * (0.9 - seen.pitch) - 0.4 * seen.pitchRate) } : { weight: -1, sway: -side, throttle: 1 };
    }, { speed: kmh / 3.6 });
    assert.ok(up && !bike.crashed, `${kmh} km/h, caught ${late} s late: ${bike.crashed}`);
  }
  let turned = 0; wheelie(4, (seen, b, t) => -2.4 * (seen.lean - (t > 1 ? 0.25 : 0)) - 1.3 * seen.leanRate - (t > 3.9 ? turned = b.rates.turn : 0) * 0, { speed: 14 });
  assert.ok(turned > 0.1 && turned < 0.4, `${turned} rad/s`);
});

test('tail scrape: the body holds it straight, crooked it tips over sideways unless the front comes down', () => {
  const scrape = (enter, after) => {
    const look = delayed(0.15);
    let touch = null, tilt = 0;
    const { bike, t } = ride(5, (b, now) => {
      const seen = look(b);
      if (b.scrape) touch ??= now;
      b.pos.z = -30;
      if (touch !== null && now > touch + 0.2) return { ...after, sway: after.balanced ? upright(seen) : 0 };
      return now < 0.35 ? { throttle: 1, clutch: now < 0.2 ? 1 : 0, weight: -0.8, steer: enter } : { throttle: 0.55, weight: -0.2, steer: enter };
    }, { speed: 6, each: (b) => { if (b.scrape) tilt = Math.max(tilt, Math.abs(b.lean)); } });
    return { fell: bike.crashed, after: t - touch, tilt };
  };
  const hold = { throttle: 0.35, weight: 0.5 };
  assert.ok(scrape(0, hold).after > 2, 'straight, it stands for a while on its own');
  for (const enter of [0, 0.05]) assert.equal(scrape(enter, { ...hold, balanced: true }).fell, null);
  for (const side of [1, -1]) {
    const crooked = scrape(side * 0.12, hold), steered = scrape(0, { ...hold, steer: side });
    assert.equal(crooked.fell, 'tipped over');
    assert.equal(steered.fell, 'tipped over');
    assert.ok(crooked.after > 0.5 && crooked.after < 3, `down after ${crooked.after} s`);
    assert.equal(scrape(side * 0.12, { rearBrake: 1 }).fell, null, 'the rear brake saves it');
    assert.equal(scrape(side * 0.15, { ...hold, balanced: true }).fell, null, 'and so does the body');
  }
});

test('a clutch dump lifts the front in a gear that throttle alone does not', () => {
  const peak = (clutch) => { let p = 0; ride(1.4, (b, t) => ({ throttle: 0.7, clutch: clutch && t < 0.4 ? 1 : 0 }), { speed: 13, each: (b) => { p = Math.max(p, b.pitch); } }); return p; };
  assert.ok(peak(false) < 0.15, `throttle only ${peak(false)}`);
  assert.ok(peak(true) > 0.3, `clutch ${peak(true)}`);
});

test('tapping the clutch lifts the front, but is no faster than the gas alone', () => {
  const [gas, taps] = [0, 1].map((tap) => ride(10, (b, t) => ({ throttle: 1, weight: 1, clutch: tap && t % 0.4 < 0.15 ? 1 : 0 }), { speed: 30, at: { x: 0, z: -150, yaw: 0 }, each: (b) => { b.pos.x = 0; b.pos.z = -150; } }).bike);
  assert.ok(!gas.crashed && !taps.crashed && gas.speed > 34 && taps.speed < gas.speed, `${gas.speed}, ${taps.speed} m/s`);
});

test('a hop does not mend a slide', () => {
  const { bike } = ride(0.6, () => ({}), { speed: 14, at: { x: 0, z: -150, yaw: 0 }, each: (b, t) => { if (t === 0) { b.tuck = b.loose = 0.9; b.vel.y = 2.4; } else if (b.airTime > 0.03) b.hopped ??= [b.tuck, b.loose]; } });
  assert.ok(bike.hopped?.every((v) => v > 0.6 && v < 0.9), `${bike.hopped}`);
});

test('front brake: progressive is a stoppie, a full grab goes over the bars', () => {
  let stoppie = 0;
  const soft = ride(3, (b) => ({ frontBrake: b.pitch < -0.35 ? 0.35 : 0.75, weight: b.pitch < -0.35 ? -0.5 : 1 }), { speed: 13, each: (b) => { if (b.stoppie) stoppie += DT; } });
  assert.equal(soft.bike.crashed, null);
  assert.ok(stoppie > 0.5, `stoppie ${stoppie} s`);
  assert.equal(ride(3, () => ({ frontBrake: 1, weight: 1 }), { speed: 18 }).bike.crashed, 'over the bars');
  const look = delayed(0.25); let late = false;
  const saved = ride(3, (b) => { late ||= look(b).bars > 0.5; return late ? { weight: -1 } : { frontBrake: 0.75, weight: 1 }; }, { speed: 13 });
  assert.ok(late && !saved.bike.crashed, `the warning leaves time to save it: ${saved.bike.crashed}`);
});

test('leaned over: too much brake, or chopping a fast slide, crashes; a steady hand does not', () => {
  const corner = (extra, speed = 12) => ride(4, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer: 0.85, throttle: 0.15, ...(t > 1.2 ? extra(b) : {}) }; }, { speed });
  assert.equal(corner(() => ({})).bike.crashed, null);
  assert.equal(corner(() => ({ frontBrake: 0.25 })).bike.crashed, null);
  assert.equal(corner(() => ({ frontBrake: 1, throttle: 0 })).bike.crashed, 'lowside');
  // Shut the gas in a fast slide and the gripping rear stands the bike up: gas again, or easing it off, stops that; doing nothing throws the rider.
  const chop = (speed, gas) => { let cut = null; const { bike, t } = ride(5, (b, now) => { b.pos.set(0, b.pos.y, -30); if (now > 1.2 && Math.abs(b.slide) > 0.55) cut ??= now; return { steer: 1, throttle: cut === null ? (now > 1.2 ? 0.8 : 0.3) : gas(now - cut) }; }, { speed }); return { end: bike.crashed, after: t - cut, cut }; };
  const shut = chop(22, () => 0);
  assert.ok(shut.end === 'highside' && shut.after > 0.18 && shut.after < 0.6, `${shut.end} after ${shut.after} s`);
  for (const [name, gas] of Object.entries({ 'gas again': (s) => (s < 0.15 ? 0 : 0.6), 'eased off': (s) => Math.max(0, 0.7 - s) })) assert.equal(chop(22, gas).end, null, name);
  assert.equal(chop(13, () => 0).end, null, 'at 45 km/h it only straightens');
});

test('a tire near its limit says so before it lets go', () => {
  for (const brake of [0.55, 0.7]) {
    let sang = null, slid = null; ride(3, (b, t) => { b.pos.set(0, b.pos.y, -30); if (b.wheels.front.near > 0.3) sang ??= t; if (b.tuck > 0.05) slid ??= t; return { steer: 1, throttle: 0.2, frontBrake: Math.max(0, Math.min(brake, t - 1.2)) }; }, { speed: 14 });
    assert.ok(sang !== null && (slid === null || slid > sang + 0.05), `brake ${brake}: heard at ${sang}, slides at ${slid}`);
  }
  const calm = ride(2, () => ({ steer: 0.4, throttle: 0.3 }), { speed: 12, at: { x: 0, z: -110, yaw: 0 } }).bike.wheels;
  assert.deepEqual([calm.front.near, calm.rear.near], [0, 0], 'a gentle turn is silent');
});

test('the rear brake in a turn slides the bike to a steady angle, and only leaned far over at speed does it go down', () => {
  const skid = (steer, speed, sway = 0) => { let most = 0; const r = ride(2.8, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer, ...(t > 0.9 ? { rearBrake: 1, sway } : { throttle: 0.3 }) }; }, { speed, each: (b, t) => { if (t > 0.9 && b.speed > 6) most = Math.max(most, b.slide * 57.3); } }); return { most, end: r.bike.crashed }; };
  const [little, more, full] = [0.4, 0.7, 1].map((steer) => skid(steer, 13));
  assert.ok(little.end === null && more.end === null && full.end === null, `${little.end}, ${more.end}, ${full.end}`);
  assert.ok(little.most > 10 && more.most > little.most + 8 && full.most > more.most + 2 && full.most < 75, `${little.most}, ${more.most}, ${full.most} degrees`);
  assert.equal(skid(1, 22).end, 'lowside');
  assert.ok(skid(0.7, 13, 0.7).most < more.most - 10, 'the body in the turn holds it back');
  for (const side of [1, -1]) for (const kmh of [40, 50, 70, 90]) assert.equal(skid(side, kmh / 3.6, side).end, 'lowside', `hanging in at full stick it goes down, at ${kmh} km/h`);
  const tapped = ride(4, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer: 1, sway: 1, throttle: t > 1 && t < 1.3 ? 0 : Math.max(0, Math.min(1, 0.12 + (12 - b.speed) / 2)), rearBrake: t > 1 && t < 1.15 ? 0.45 : 0 }; }, { speed: 12 });
  assert.equal(tapped.bike.crashed, null, 'a short tap does no harm');
});

test('a bike that falls while sliding sideways flips over its tires, one that folds its front slides on flat', () => {
  const tumble = (act) => { let roll = 0; const r = ride(1.2, (b, t) => ({ steer: 1, ...(t > 0.9 ? act : { throttle: 0.3 }) }), { speed: 22 }), b = r.bike;
    for (let t = 0; t < 6; t += DT) { stepBike(b, { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, clutch: 0, weight: 0, sway: 0, ...(b.crashed ? {} : { steer: 1, ...act }) }, DT); if (b.crashed) roll += b.w.dot(b.F) * DT * 57.3; }
    return { end: b.crashed, roll: Math.abs(roll) }; };
  const sideways = tumble({ rearBrake: 1 }), folded = tumble({ frontBrake: 1 });
  assert.ok(sideways.end === 'lowside' && sideways.roll > 180, `sideways: ${sideways.end}, ${sideways.roll} degrees`);
  assert.ok(folded.end === 'lowside' && folded.roll < 90, `folded: ${folded.end}, ${folded.roll} degrees`);
});

test('leaned over, half the front brake holds wherever the body is, and letting go in time saves a front that slides', () => {
  const brake = (steer, speed, sway, act) => ride(4.5, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer, sway, ...(t > 1.5 ? act(b, t - 1.5) : { throttle: Math.max(0, Math.min(0.6, 0.35 + 0.35 * (speed - b.speed))) }) }; }, { speed }).bike.crashed;
  for (const speed of [9, 16, 25]) for (const sway of [-1, 0, 1]) {
    assert.equal(brake(0.6, speed, sway, () => ({ frontBrake: 0.5 })), null, `half the lever, ${speed} m/s, body ${sway}`);
    assert.equal(brake(1, speed, sway, () => ({ frontBrake: 0.35 })), null, `a third of it at full lean, ${speed} m/s, body ${sway}`);
    assert.equal(brake(1, speed, sway, () => ({ frontBrake: 1 })), 'lowside', `a full grab at full lean, ${speed} m/s, body ${sway}`);
    let late = null; const look = delayed(0.2);
    assert.equal(brake(1, speed, sway, (b, t) => { const { tuck } = look(b); if (tuck > 0.15) late = t; return { frontBrake: late === null ? 0.8 : 0 }; }), null, `let go 0.2 s after it slides, ${speed} m/s, body ${sway}`);
  }
});

test('each tyre holds sideways what it carries: at the same lean the bike turns as tightly with the weight forward, back or in the middle', () => {
  for (const speed of [8, 14, 22]) {
    const [front, middle, back] = [speed > 20 ? 0.5 : 1, 0, -1].map((weight) => { let turned = 0; const r = ride(3, (b) => { b.pos.set(0, b.pos.y, -30); return { steer: 1, weight, throttle: Math.max(0, Math.min(0.6, 0.3 + 0.35 * (speed - b.speed))) }; }, { speed, each: (b, t) => { if (t > 1.5) turned += Math.hypot(b.vel.x, b.vel.z) * b.rates.turn * DT / 1.5 / 9.81; } }); assert.equal(r.bike.crashed, null); return turned; });
    assert.ok(middle > 1 && Math.abs(front / middle - 1) < 0.1 && Math.abs(back / middle - 1) < 0.05, `${speed} m/s: ${front}, ${middle}, ${back} g`);
  }
});

test('in a corner the body inside gives grip and a tighter line, outside it only turns wider, and it catches a slide', () => {
  const corner = (seconds, extra) => { let turned = 0; const r = ride(seconds, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer: 1, throttle: 0.2, ...extra(b, t) }; }, { speed: 14, each: (b, t) => { if (t > 1) turned += b.rates.turn * DT; } }); return { ...r, turned }; };
  const [inside, centred, outside] = [1, 0, -1].map((sway) => corner(2.5, () => ({ sway })).turned);
  assert.ok(inside > centred * 1.06 && outside < centred * 0.92, `${inside}, ${centred}, ${outside} rad`);
  const gas = corner(5, (b, t) => ({ throttle: t > 1.2 ? 1 : 0.2 }));
  assert.equal(gas.bike.crashed, 'lowside');
  assert.ok(gas.t - 1.2 > 1 && gas.t - 1.2 < 2.5, `hard throttle, body centred: down after ${gas.t - 1.2} s`);
  const look = delayed(0.25);
  const thrown = (gas) => { let caught = false; return corner(5, (b, t) => { caught ||= look(b).loose > 0.6; return { throttle: caught ? gas : t > 1.2 ? 1 : 0.2, sway: caught ? 1 : 0 }; }).bike.crashed; };
  assert.equal(thrown(0.5), null, 'the body in time and less gas bring it back');
  assert.equal(thrown(1), 'lowside', 'the body alone does not, at full gas');
});

test('at full stick the body to one side tips the bike over that way: further in on a tighter circle, or up on a wider one, and back', () => {
  const circle = (kmh, body, steer = 1) => { let lean = 0, turn = 0, n = 0; const speed = kmh / 3.6, { bike } = ride(6, (b, t) => { b.pos.set(0, b.pos.y, -30); return { steer, sway: body(t), throttle: Math.max(0, Math.min(0.6, 0.15 + 0.35 * (speed - b.speed))) }; }, { speed, each: (b, t) => { if (t > 4.5) { lean += b.lean; turn += b.rates.turn / b.speed; n++; } } }); assert.equal(bike.crashed, null, `${kmh} km/h`); return { lean: lean / n * 57.3, turn: turn / n }; };
  for (const kmh of [10, 15, 25, 45, 60]) for (const side of [1, -1]) {
    const [inside, middle, outside] = [1, 0, -1].map((way) => circle(kmh, () => side * way, side)), lean = [inside, middle, outside].map((r) => side * r.lean), by = [inside, outside].map((r) => r.turn / middle.turn);
    assert.ok(lean[0] > lean[1] + 4.5 && lean[0] < 57 && lean[2] < lean[1] - 4.5, `${kmh} km/h: ${lean} degrees`);
    assert.ok(by[0] > 1.15 && by[0] < 1.5 && by[1] < 0.9 && by[1] > 0.55, `${kmh} km/h: turns ${by} times as tightly`);
    const back = circle(kmh, (t) => (t < 3 ? side * Math.sign(Math.sin(4 * t)) : 0), side); // thrown from side to side
    assert.ok(Math.abs(back.lean - middle.lean) < 1, `${kmh} km/h: ${back.lean} and not ${middle.lean} degrees afterwards`);
  }
  assert.ok(Math.abs(circle(45, () => 1, 0).lean) < 0.5, 'with the bars straight it stays up');
});

test('into a corner sideways: the front brake half let go, the rear one held, and out on the gas; thrown across with the body the bike changes sides in half a second', () => {
  const enter = (kmh, front, steer, sway) => { let out = 0, wide = 0; const { bike } = ride(5, (b, t) => { b.pos.set(0, b.pos.y, -30); if (out || b.speed < 9) out += DT; return out ? { throttle: Math.min(0.55, out), steer: Math.max(0, steer * (1 - out / 1.4)), sway: out < 0.8 ? sway : 0 } : t < 0.3 ? { frontBrake: front } : { frontBrake: front / 2, rearBrake: 1, steer, sway }; }, { speed: kmh / 3.6, each: (b) => { wide = Math.max(wide, b.slide * 57.3); } }); return bike.crashed ?? wide; };
  for (const kmh of [70, 85, 105]) for (const [steer, sway, least, most] of [[0.5, 0, 25, 40], [0.75, 0, 30, 45], [0.75, 0.5, 15, 30]]) { const wide = enter(kmh, 0.5, steer, sway); assert.ok(wide > least && wide < most, `${kmh} km/h, stick ${steer}, body ${sway}: ${wide}`); }
  assert.ok(enter(55, 0, 0.75, 0) > 25, 'slow, the rear brake alone');
  for (const sway of [0, 1]) assert.equal(typeof enter(105, 0.5, 1, sway), 'string', 'not at full stick and speed');
  for (const kmh of [30, 60]) { let from = 0, took = 0; ride(4, (b, t) => { b.pos.set(0, b.pos.y, -30); const side = t < 2 ? 1 : -1; return { steer: side, sway: 0.8 * side, throttle: Math.max(0, Math.min(0.6, 0.15 + 0.35 * (kmh / 3.6 - b.speed))) }; }, { speed: kmh / 3.6, each: (b, t) => { if (!from && t > 2 && b.lean < 0.78) from = t; if (!took && b.lean < -0.78) took = t - from; } }); assert.ok(took > 0.3 && took < 0.6, `${kmh} km/h: ${took} s`); }
});

test('body fully in at full lean: the throttle sets the slide from 40 %, too much of it goes down, and a late, shaky hand holds it', () => {
  const lean = (seconds, kmh, gas, sway = 1) => { const slides = [], { bike, t } = ride(seconds, (b, now) => { b.pos.set(0, b.pos.y, -30); return { steer: 1, sway, throttle: gas(now, slides) }; }, { speed: kmh / 3.6, each: (b) => slides.push(b.slide * 57.3) }); return { bike, t, slides, end: slides.at(-1) }; };
  for (const kmh of [30, 69, 110]) {
    const [none, some, more, wide] = [0.2, 0.4, 0.55, 0.7].map((gas) => { const r = lean(7, kmh, () => gas); assert.equal(r.bike.crashed, null, `${kmh} km/h, throttle ${gas}`); return r.end; });
    assert.ok(none < 5 && some > 9 && more > some + 9 && wide > more + 9 && wide < 50, `${kmh} km/h: ${none}, ${some}, ${more}, ${wide} degrees`);
    for (const sway of [0.85, 1]) { const { bike, t } = lean(5, kmh, () => 1, sway); assert.ok(bike.crashed === 'lowside' && t > 1.3 && t < 3, `${kmh} km/h, full throttle: ${bike.crashed} after ${t} s`); }
    const held = lean(8, kmh, (t, seen) => Math.min(1, Math.max(0, 0.55 + (30 - (seen.at(-30) ?? 0)) * 0.012 + 0.08 * Math.sin(9 * t))));
    assert.equal(held.bike.crashed, null);
    assert.ok(held.slides.slice(-480).every((a) => a > 22 && a < 38), `${kmh} km/h: held between ${Math.min(...held.slides.slice(-480))} and ${Math.max(...held.slides.slice(-480))} degrees`);
    assert.ok(lean(8, kmh, (t) => (t < 4 ? 0.6 : 0.2)).end < 5, 'less throttle ends it');
  }
});

test('the warnings come before a fall and stay quiet while the stunt is held', () => {
  const highest = (kind, rider, from) => { let most = 0; const r = ride(4, rider, { speed: 8, each: (b, t) => { if (t > from(b, t)) most = Math.max(most, b.risk[kind]); } }); return { most, end: r.bike.crashed }; };
  const look = delayed(0.15), tail = (weight) => (b, t) => (t < 0.5 ? { throttle: 1, clutch: t < 0.3 ? 1 : 0, weight: -0.6 } : { throttle: 0.5, weight: b.scrape || t > 1.5 ? weight : 0, sway: upright(look(b)) });
  const later = (_, t) => (t > 0 ? 2 : 0), drift = (sway) => () => ({ throttle: 1, steer: 1, sway });
  const held = highest('loop', tail(0.5), later), folds = highest('loop', tail(0), () => 1.5);
  assert.ok(held.end === null && held.most < 0.35, `scraping: ${held.end} ${held.most}`);
  assert.ok(folds.end === 'looped out' && folds.most > 0.8, `folding: ${folds.end} ${folds.most}`);
  const slide = highest('slide', drift(0.55), later), lost = highest('slide', drift(0), () => 0);
  assert.ok(slide.end === null && slide.most < 0.5, `held slide: ${slide.end} ${slide.most}`);
  assert.ok(lost.end === 'lowside' && lost.most > 0.8, `lost slide: ${lost.end} ${lost.most}`);
});

test('a rider who reacts late can hold a drift at speed, and easing off ends it', () => {
  for (const speed of [9, 14, 20]) for (const start of [{}, { rearBrake: 1 }]) { // throttle alone, or backed in with the rear brake
    const seen = []; let slid = 0;
    const { bike } = ride(9, (b, t) => {
      b.pos.set(0, b.pos.y, -30); // stay on open ground
      const angle = Math.abs(b.slide) * 57.3; seen.push(angle);
      if (t > 6.5) return { steer: 0.5, throttle: Math.max(0.2, 0.6 - (t - 6.5)) };
      if (angle > 10) slid += DT;
      const old = seen[Math.max(0, seen.length - 30)]; // 0.25 s ago
      return { steer: 0.8, throttle: t < 0.8 ? 0.2 : Math.min(1, Math.max(0.25, 0.62 + (22 - old) * 0.03)), ...(t > 0.8 && t < 1.2 ? start : {}) };
    }, { speed });
    assert.equal(bike.crashed, null, `${speed} m/s`);
    assert.ok(slid > 4.5, `${speed} m/s: slid ${slid} s`);
    assert.ok(bike.loose < 0.15 && bike.speed > 5, `ended at ${bike.loose}, ${bike.speed} m/s`);
  }
});

// ---- the stunts of the two reference clips, played through the real pad mapping ----
/** Rides with raw pad values: x is the left stick; bx, by (> 0 is right, forward) the right one; lt, rt, lb, a. Turned angles in degrees; > 0 is to the right. */
function padRide(seconds, speed, hands) {
  const memory = createInputState(), out = { front: 0, rear: 0, wheelie: 0, turned: 0, slides: [] };
  const { bike } = ride(seconds, (b, t) => {
    const { x = 0, bx = 0, by = 0, lt = 0, rt = 0, lb = 0, a = 0 } = hands(b, t, out), l = Math.max(1, Math.hypot(bx, by));
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
    buttons[0].pressed = !!a; buttons[4].pressed = !!lb; buttons[6].value = lt; buttons[7].value = rt;
    return mapInput(new Set(), { axes: [x, 0, bx / l, -by / l], buttons }, memory, DT);
  }, { speed, each: (b) => {
    b.pos.x = 0; b.pos.z = -30; // stay on open ground
    const step = b.rates.turn * DT * 57.3; // no ramps here: the turn is all on the ground
    if (b.grounded) out.turned += step;
    if (b.stoppie) out.front += step;
    if (b.wheelie) { out.rear += step; out.wheelie += DT; }
    out.slides.push(b.slide * 57.3);
  } });
  return { ...out, bike };
}

/**
 * A turn on the front wheel by hands that look, `late` s behind: a straight stoppie down to `from` km/h, then full stick, with brake and body holding
 * the tail up and the body to the side holding the lean. Then the rear wheel comes down, or it goes on round in a wheelie. `skill`: 0 leaves the lean alone.
 */
function swing(side, kmh, { from = 21, late = 0.15, skill = 1, on = false } = {}) {
  const look = delayed(late), clamp = (v, lo = -1) => Math.max(lo, Math.min(1, v)); let phase = 0, since = 0;
  return padRide(6, kmh / 3.6, (b, t, sofar) => {
    const seen = look(b), up = t - since, next = () => { phase++; since = t; }, tail = (goal) => goal + seen.pitch + 0.32 * seen.pitchRate; // > 0: too low
    const into = (goal) => clamp(skill * (0.6 * goal * side - 3.7 * (seen.lean - goal * side) - 1.8 * seen.leanRate));
    if (phase === 0) { if (seen.pitch + 0.15 * seen.pitchRate < -0.23) next(); return { lt: 0.85, by: 1 }; }
    if (phase === 1) { if (b.speed * 3.6 < from) next(); return { lt: clamp(0.5 + 0.8 * tail(0.55), 0), by: clamp(2.1 * tail(0.55)), bx: skill * upright(seen) }; }
    if (phase === 2) { if (Math.abs(sofar.turned) > 200 || (up > 0.2 && b.wheels.rear.grounded)) next(); return { lt: clamp(0.2 + 0.8 * tail(0.84), 0), by: clamp(0.34 + 2.1 * tail(0.84)), x: side, bx: into(0.11) }; }
    if (!on) return { bx: upright(seen), lb: b.wheels.rear.grounded && b.wheels.front.grounded };
    if (phase === 3) { if (b.wheels.rear.grounded || up > 0.8) next(); return { rt: 1, x: side, bx: into(0.3), by: -1 }; }
    if (phase === 4) {
      const e = 0.75 - seen.pitch - 0.3 * seen.pitchRate; if (Math.abs(sofar.turned) > 345) next();
      return e > 0.3 && up < 0.45 ? { rt: 1, a: up < 0.12, x: side, bx: into(0.3), by: -1 } : { rt: clamp(0.3 + 0.8 * e, 0), lb: e < -0.35, x: side, bx: into(0.3), by: clamp(-1.5 * e) };
    }
    return { lb: b.pitch > 0.5, bx: upright(seen) };
  });
}
const SWINGS = [30, 35, 40, 60].flatMap((kmh) => [[1, kmh], [-1, kmh]]);
test('half a turn on the front wheel, and on round in a wheelie, with brake, tail and lean in balance; begun too fast, too slowly or without balance it fails', () => {
  const count = (more, good) => SWINGS.filter(([side, kmh]) => { const r = swing(side, kmh, more); return good(r) && !r.bike.crashed; }).length;
  const half = (r) => Math.abs(r.front) > 125, round = (r) => half(r) && Math.abs(r.turned) > 330 && r.wheelie > 0.4;
  assert.equal(count({}, half), 8, 'the 180');
  assert.ok(count({ on: true }, round) >= 6, `the 360: ${count({ on: true }, round)} of 8`);
  assert.ok(count({ on: true, skill: 0 }, round) <= 2, `without the body to the side: ${count({ on: true, skill: 0 }, round)}`);
  assert.equal(count({ from: 6 }, half), 0, 'at walking pace nothing brings it round');
  for (const side of [1, -1]) assert.equal(swing(side, 60, { from: 45 }).bike.crashed, 'highside', 'the rear wheel set down crossways at speed');
});
test('on the front wheel only brake, tire and body turn the bike: thrown round without looking it falls or hardly turns', () => {
  let stood = 0, n = 0;
  for (const kmh of [20, 30, 40, 50, 60]) for (const side of [1, -1]) for (const first of [0.35, 0.5]) for (const lt of [0, 0.3, 0.45]) for (const by of [0, 0.7]) {
    const r = padRide(3.5, kmh / 3.6, (b, t) => (t < first ? { lt: 0.8, by: 1 } : t < first + 1 ? { lt, x: side, bx: side, by } : {}));
    n++; if (!r.bike.crashed && Math.abs(r.front) > 150) stood++;
    if (kmh < 25) assert.ok(Math.abs(r.front) < 100, `${kmh} km/h, brake ${lt}: ${r.front}`);
  }
  assert.ok(stood < 0.05 * n, `${stood} of ${n}`);
  for (const lt of [0.5, 0.7]) assert.equal(padRide(4, 3, () => ({ lt, by: 1 })).bike.crashed, null, 'stopped on the front brake, the body alone does not lift it over the bars');
});

test('clip 2: burnout, donut with the front brake held, and a slide out when it is released', () => {
  let spinning = 0;
  const rolling = padRide(3, 1, (b) => { if (b.wheels.rear.speed - b.speed > 4) spinning += DT; return { rt: 1, lt: 0.3 }; });
  assert.ok(spinning > 2.5 && rolling.bike.speed > 1 && rolling.bike.speed < 6 && !rolling.bike.crashed, `${spinning} s at ${rolling.bike.speed} m/s`);
  for (const kmh of [0, 10, 20]) {
    const [body, alone, outside] = [-1, 0, 1].map((bx) => padRide(3, kmh / 3.6, () => ({ rt: 1, lt: 0.6, x: -1, bx }))), turned = `${kmh} km/h: ${body.turned}, ${alone.turned}, ${outside.turned}`;
    assert.ok(!body.bike.crashed && !alone.bike.crashed && !outside.bike.crashed, turned);
    assert.ok(body.turned < -540 && alone.turned > -200 && alone.turned < -90 && Math.abs(outside.turned) < 10, `the body brings it round, steering alone is slow: ${turned}`);
  }
  const out = padRide(4.5, 1, (b, t) => (t < 1.5 ? { rt: 1, lt: 0.35 } : { rt: 1, x: 0.8, bx: 0.5 }));
  assert.ok(out.slides.filter((s) => s > 25).length * DT > 1.5 && out.bike.speed > 3 && !out.bike.crashed);
});

test('a burnout turns the bike to a new direction, and it leaves that way instead of springing back', () => {
  for (const kmh of [0, 10, 20]) for (const side of [1, -1]) for (const body of [0, 1]) for (const [way, out] of [['let go', {}], ['half throttle', { rt: 0.52 }], ['full throttle', { rt: 1 }]]) {
    let done, kept;
    const r = padRide(3.5, kmh / 3.6, (b, t, sofar) => {
      if (Math.abs(sofar.turned) > 60) done ??= t;
      if (t > done + 0.3) kept ??= sofar.turned;
      return done ? out : { rt: 1, lt: 0.6, x: t > 0.3 ? side : 0, bx: t > 0.3 ? body * side : 0 };
    });
    const name = `${kmh} km/h, body ${body}, ${way}: ${kept} then ${r.turned}`;
    assert.equal(r.bike.crashed, null, name);
    assert.ok(kept * side > 60 && Math.abs(r.turned - kept) < 25, name);
    if (out.rt) assert.ok(r.bike.speed > 5 && Math.abs(r.bike.slide) < 0.2, `${name}, ${r.bike.speed} m/s`);
  }
});

test('clip 2: full throttle and full stick hold a wide drift, and it links from side to side', () => {
  for (const kmh of [12, 30, 45, 60]) {
    const still = padRide(5, kmh / 3.6, () => ({ rt: 1, x: 1 }));
    assert.equal(still.bike.crashed, 'lowside', `${kmh} km/h: without the body it slides out`);
    const look = delayed(0.15), held = padRide(5, kmh / 3.6, (b) => ({ rt: 1, x: 1, bx: 0.5 + 1.2 * (look(b).loose - 0.75) }));
    assert.equal(held.bike.crashed, null, `${kmh} km/h`);
    assert.ok(held.slides.filter((s) => s > 35).length * DT > 2.5, `${kmh} km/h: ${held.slides.filter((s) => s > 35).length * DT} s`);
    assert.ok(Math.max(...held.slides) < 75, `${kmh} km/h spun out`);
  }
  const linked = padRide(7.5, 11, (b, t) => { const side = Math.floor(t / 1.5) % 2 ? -1 : 1; return { rt: 1, x: side, bx: 0.45 * side }; });
  assert.equal(linked.bike.crashed, null);
  const at = (t) => linked.slides[Math.round(t / DT)];
  for (const [t, side] of [[1.45, 1], [2.9, -1], [4.4, 1], [5.9, -1], [7.4, 1]]) assert.ok(at(t) * side > 25, `${at(t)}° at ${t} s`);
});

test('the same throttle upright only spins or lifts, and full brake at 10 km/h just stops', () => {
  assert.equal(ride(1.5, () => ({ throttle: 1, weight: 1 }), { speed: 12 }).bike.crashed, null);
  assert.equal(ride(3, () => ({ frontBrake: 1, rearBrake: 1 }), { speed: 3 }).bike.crashed, null);
});

const FREESTYLE = { x: -149, z: -112, yaw: 0 }, LIP = -98 + 9 * Math.sin(48 * Math.PI / 180);
/** Off the freestyle ramp: the body goes all the way to `dir` first, then `far` the other way `lead` s before the lip; `air` is where it is in the air. */
const flip = ({ dir = 1, speed = 15, gas = 0.45, lead = 0.14, far = 1, air = () => 0, brakes = 0 }) => {
  let spin = null, turned = 0;
  const { bike } = ride(6, (b) => (b.pos.z < LIP && !(b.airTime > 0.2) ? { throttle: gas, weight: (LIP - b.pos.z) / Math.max(3, b.vel.z) > lead ? dir : -dir * far } : { weight: b.air ? air(b) : 0, frontBrake: b.air ? brakes : 0, rearBrake: b.air ? brakes : 0 }), { speed, at: FREESTYLE, each: (b) => { if (b.air && b.pos.y > 2 && Math.abs(b.air.turned) > Math.abs(turned) - 1) { spin ??= b.air.spin; turned = b.air.turned; } } });
  return { crashed: bike.crashed, spin, turned };
};

test('one flip: the body thrown before the lip, held until the bike is most of the way round, then let go; back or forward, without the brakes', () => {
  for (const [dir, until] of [[1, 4], [-1, 6]]) for (const speed of [14, 15, 16]) for (const lead of [0.1, 0.2, 0.3]) {
    let round = false; const { crashed, turned } = flip({ dir, speed, lead, air: (b) => ((round ||= b.air.turned * dir > until) ? 0 : -dir) });
    assert.ok(crashed === null && turned * dir > 4.5 && turned * dir < 8, `${dir}, ${speed} m/s, ${lead} s: ${crashed}, ${turned}`);
  }
  const [thrown, early, held] = [{}, { lead: 0.7 }, { far: -1 }].map((o) => flip(o).spin);
  assert.ok(thrown > 0.8 && early < 0.3 && held < 0.3, `${thrown}, ${early}, ${held}`);
});

test('one flip without a throw: the stick pulled or pushed in the air, or held that way since before the ramp, and let go in time', () => {
  for (const [dir, until] of [[1, 4.5], [-1, 6.6]]) for (const gas of [0.45, 0.5]) for (const since of [0, -dir]) {
    let round = false; const { crashed, turned } = flip({ dir: since, far: -1, gas, air: (b) => ((round ||= b.air.turned * dir > until) ? 0 : -dir) });
    assert.ok(crashed === null && turned * dir > 4.2 && turned * dir < 8, `${dir}, gas ${gas}, since the ramp ${since}: ${crashed}, ${turned}`);
  }
});

test('two backflips take the right gas and the body kept back, and at that speed a throw; three are never in it', () => {
  const two = (how) => { const { crashed, turned } = flip({ gas: 0.62, air: () => -1, ...how }); return !crashed && turned > 9.5; };
  assert.ok(two({ lead: 0.06 }) && two({ lead: 0.12 }));
  assert.ok(!two({ air: () => 0 }) && !two({ dir: 0 }) && !two({ gas: 0.5 }));
  for (const speed of [15, 18, 22]) for (const gas of [0.6, 1]) for (const lead of [0.1, 0.16]) { const { crashed, turned } = flip({ speed, gas, lead, air: () => -1 }); assert.ok(crashed || turned < 14, `${speed} m/s, gas ${gas}: ${turned} rad`); }
  for (const body of [-1, 1]) for (const speed of [14, 18, 22]) for (const until of [14, 16, 99]) { // off the biggest jump the bike turns that far, but never lands
    let most = 0; const { bike } = ride(7, (b) => ({ throttle: b.air ? 0 : 0.75, weight: most > until ? 0 : body }), { speed, at: { x: 0, z: 36, yaw: 0 }, each: (b) => { if (b.air) most = Math.max(most, Math.abs(b.air.turned)); } });
    assert.ok(bike.crashed || most < 14, `${speed} m/s, body ${body} until ${until}: ${most} rad`);
  }
});

test('a quarter-pipe is ridden like a real slope: its bend presses the tyres on, so the stick turns the bike and it does not slide off', () => {
  const up = (steer) => { // slanted up the one by the lane of the kickers
    let most = 0, turned = 0; const yaw = 0.6, { bike } = ride(2.5, (b) => ({ steer: b.pos.y > 0.9 ? steer : 0 }), { speed: 11, at: { x: -3.5 - 3 * Math.sin(yaw), z: 50 - 3 * Math.cos(yaw), yaw }, each: (b) => { most = Math.max(most, b.sim.load / 9.81); if (b.grounded) turned += b.rates.turn * DT; } });
    return { crashed: bike.crashed, most, turned };
  };
  const [left, none, right] = [-0.3, 0, 0.3].map(up);
  assert.ok([left, none, right].every(({ crashed, most }) => !crashed && most > 1.8), JSON.stringify([left, none, right]));
  assert.ok(left.turned < none.turned - 0.35 && right.turned > none.turned + 0.35, `${left.turned}, ${none.turned}, ${right.turned}`);
});

test('in the air the body makes a flip faster, slower or stops it, but never turns it round; held since before a low jump it turns nothing, before a steep one it does, less than after a throw', () => {
  const [open, still, folded] = [1, 0, -1].map((air) => flip({ air: () => air }).turned);
  assert.ok(open < still - 0.5 && still < folded - 0.5, `${open}, ${still}, ${folded}`);
  const jump = (up, body) => { const bike = createBike(); bike.pos.y += 4; bike.vel.set(0, up, 12); bike.speed = bike.sim.wheelSpeed = 12; bike.rider = body; for (let t = 0; t < 1; t += DT) stepBike(bike, { weight: body }, DT); return bike.air.turned * -body; };
  for (const body of [-1, 1]) assert.ok(jump(5, body) < 0.6 && jump(8, body) > 1.5, `${body}: ${jump(5, body)}, ${jump(8, body)}`);
  const pulled = flip({ dir: 0, air: () => -1 }).turned; assert.ok(pulled > 5.5 && pulled < folded - 1.5, `${pulled}, after a throw ${folded}`);
  let seen = 0, back = 0, first; flip({ air: (b) => { first ??= b.air; if (b.air !== first) return 0; seen = Math.max(seen, b.air.turned); back = Math.max(back, seen - b.air.turned); return b.airTime < 1 ? -1 : 1; } });
  assert.ok(seen > 4 && back < 0.5, `it turns back by ${back} rad`);
});

test('a backflip turns slower without the swing from front to back before the lip, a frontflip as before', () => {
  const pace = (how) => { let most = 0; flip({ gas: 0.5, air: (b) => { most = Math.max(most, Math.abs(b.air.w.x)); return -(how.way ?? 1); }, ...how }); return most; };
  const [swung, plain, pulled, front] = [{}, { dir: 0 }, { dir: 0, far: 0, lead: 0 }, { dir: 0, way: -1 }].map(pace);
  assert.ok(plain > 3.4 && plain < 3.8 && pulled < 3.8 && swung > 5 && front > 4.2, `${swung}, without ${plain}, ${pulled}, forward ${front}`);
});

test('a wheelie up the ramp helps a backflip', () => {
  const spin = (nose) => {
    const bike = createBike(); resetBike(bike, { x: 24, z: -13.6, yaw: 0 });
    bike.quat.setFromAxisAngle({ x: 1, y: 0, z: 0 }, -nose); bike.pos.y += 0.7 * Math.sin(nose); bike.vel.set(0, 0, 14); bike.speed = bike.sim.wheelSpeed = 14;
    for (let t = 0; t < 1; t += DT) { stepBike(bike, { throttle: 0.5, weight: 0 }, DT); if (bike.air && bike.pos.z > -8.5) return bike.air.spin; }
  };
  assert.ok(spin(0.6) > spin(0) + 0.6, `${spin(0)}, with a wheelie ${spin(0.6)}`);
});

test('flip or not, the bike may come down on its rear wheel, but not too steep and still turning', () => {
  const drop = (pitch, rate, turned) => {
    const bike = createBike(); bike.quat.setFromAxisAngle({ x: 1, y: 0, z: 0 }, -pitch); bike.pos.y += 1.2; bike.vel.set(0, -4, 12); bike.airTime = 1; bike.grounded = false;
    bike.w.set(-rate, 0, 0); stepBike(bike, {}, DT); bike.air.turned = turned;
    for (let t = 0; t < 1 && !bike.crashed; t += DT) stepBike(bike, { throttle: 0.1 }, DT);
    return bike.crashed;
  };
  for (const turned of [0, 6]) { assert.deepEqual([drop(0.8, 0, turned), drop(0.4, 1.5, turned), drop(0.9, 2.5, turned)], [null, null, 'looped out'], `after ${turned} rad`); }
});

test('a landing holds the springs down, but on the gas with the body back the front still comes up', () => {
  for (const height of [1, 2, 3]) {
    const bike = createBike(); let most = 0;
    bike.pos.y += height; bike.vel.z = bike.speed = bike.sim.wheelSpeed = 12; bike.gear = 3; bike.grounded = false;
    for (let t = 0; t < 2.2 && !bike.crashed; t += DT) { stepBike(bike, { throttle: 1, weight: t > 0.1 && bike.grounded ? -1 : 0 }, DT); if (bike.wheels.rear.grounded) most = Math.max(most, bike.pitch); }
    assert.ok(most > 0.25, `${height} m: ${most}`);
  }
});

test('the rear wheel turns as fast as the bike goes: off the gas in the air too, and when a clutched wheelie unloads it for a moment', () => {
  const fastest = (seconds, controls, options) => { let most = 0; ride(seconds, controls, { ...options, each: (b, t) => { if (!(b.air && b.airTime < 0.8)) most = Math.max(most, b.wheels.rear.speed / Math.max(3, b.air ? Math.hypot(b.vel.x, b.vel.z) : b.vel.length())); } }); return most; };
  const shut = fastest(3, (b) => ({ throttle: b.air ? 0 : 0.45 }), { speed: 14, at: KICKER }), open = fastest(3, (b) => ({ throttle: b.air ? 1 : 0.45 }), { speed: 14, at: KICKER }), clutched = fastest(1.2, (b, t) => ({ throttle: 0.7, clutch: t < 0.5 ? 1 : 0, weight: -0.5 }), { speed: 5 });
  assert.ok(shut < 1.15 && clutched < 1.25 && open > 1.3, `off the gas ${shut}, on it ${open}, out of the clutch ${clutched}`);
});

test('a big landing uses all of the suspension, long enough to see it, and beyond its limit the rider falls', () => {
  const drop = (height, pitch = 0) => {
    const bike = createBike(), wheels = [bike.wheels.front, bike.wheels.rear];
    let deep = 0, most = 0, down = 0;
    bike.quat.setFromAxisAngle({ x: 1, y: 0, z: 0 }, -pitch);
    bike.pos.y += 0.4; bike.vel.set(0, -Math.sqrt(2 * 9.81 * height), 15); bike.airTime = 1; bike.grounded = false;
    for (const w of wheels) w.compression = 0;
    for (let t = 0; t < 1.5 && !bike.crashed; t += DT) {
      stepBike(bike, { throttle: 0.1 }, DT);
      const used = Math.max(...wheels.map((w) => w.compression)) / SUSPENSION_TRAVEL;
      most = Math.max(most, used);
      if (used > 0.85) deep += DT;
      if (used > 0.6) down += DT;
    }
    return { crashed: bike.crashed, deep, down, most, end: wheels[1].compression };
  };
  for (const [height, pitch] of [[3, 0], [5, 0], [8, 0], [11, 0], [11, 0.35]]) {
    const { crashed, deep, most, end } = drop(height, pitch);
    assert.ok(crashed === null && most > 0.98 && deep > 0.08 && deep < 0.5 && Math.abs(end - TUNING.suspensionSag) < 0.02, `${height} m: ${JSON.stringify({ crashed, deep, most, end })}`);
  }
  const [hop, small, large] = [0.2, 1, 2].map((height) => drop(height).down); assert.ok(hop < 0.25 && small > 0.35 && large > 0.45 && large < 0.7, `the higher, the longer it stays down: ${hop}, ${small}, ${large} s`);
  for (const [height, pitch] of [[12.5, 0], [15, 0.75], [10.5, -0.75]]) { const { crashed, most } = drop(height, pitch); assert.ok(crashed === 'hard landing' && most > 0.95, `${height} m: ${crashed} at ${most}`); }
});

test('flat ground takes a drop of 11 m, a little more on the rear wheel, less on the front one', () => {
  const drop = (height, pitch) => {
    const bike = createBike();
    bike.quat.setFromAxisAngle({ x: 1, y: 0, z: 0 }, -pitch);
    bike.pos.y += 0.4; bike.vel.set(0, -Math.sqrt(2 * 9.81 * height), 15); bike.airTime = 1; bike.grounded = false;
    for (const w of [bike.wheels.front, bike.wheels.rear]) w.compression = 0;
    for (let t = 0; t < 1.5 && !bike.crashed; t += DT) stepBike(bike, { throttle: 0.1 }, DT);
    return bike.crashed;
  };
  for (const height of [2, 4, 6, 8.5]) for (const pitch of [-0.3, 0, 0.3]) assert.equal(drop(height, pitch), null, `${height} m, pitch ${pitch}`);
  assert.deepEqual([drop(11, 0), drop(12.5, 0), drop(12, 0.6), drop(14.5, 0.6), drop(7, -0.75), drop(10.5, -0.75)], [null, 'hard landing', null, 'hard landing', null, 'hard landing']);
  for (const speed of [12, 15, 17, 19, 24, 28]) assert.equal(ride(5, (b) => ({ throttle: b.grounded ? 0.3 : 0 }), { speed, at: KICKER }).bike.crashed, null, `off the kicker at ${speed} m/s, hands off`);
});

test('a crooked landing is judged by how fast the bike goes sideways, not by its angle alone', () => {
  const crooked = (speed, twist) => {
    const bike = createBike(); bike.pos.y += 1; bike.vel.set(speed * Math.sin(twist), -4, speed * Math.cos(twist)); bike.airTime = 1; bike.grounded = false;
    for (let t = 0; t < 1.5 && !bike.crashed; t += DT) stepBike(bike, { throttle: 0.1 }, DT);
    return bike.crashed;
  };
  assert.deepEqual([crooked(6, 0.8), crooked(12, 0.4), crooked(12, 0.8), crooked(25, 0.4)], [null, null, 'highside', 'highside']);
});

test('a whip lays the bike over, and the body has to bring it back', () => {
  const whip = (sway) => { let lean = 0; const { bike } = ride(3.4, (b) => ({ throttle: 0.1, sway: b.air ? sway(b) : 0 }), { speed: 14, at: KICKER, each: (b) => { if (b.air) lean = Math.max(lean, b.lean); } }); return { bike, lean }; };
  const { bike, lean } = whip((b) => (b.airTime < 0.7 ? 1 : -3 * b.air.whip));
  assert.equal(bike.crashed, null);
  assert.ok(lean > 0.5, `lean ${lean}`);
  assert.ok(Math.abs(bike.lean) < 0.1);
  assert.ok(whip(() => 1).bike.crashed, 'held to the ground, it lands crossed up');
  let left = 0;
  whip((b) => { if (b.airTime > 0.7) left = b.air.whip; return b.airTime < 0.7 ? 1 : 0; });
  assert.ok(left > 0.4, `letting go brings back only part of it: ${left} left at landing`);
  let turned = 0;
  ride(3.4, (b) => ({ throttle: 0.1, steer: b.air ? 1 : 0 }), { speed: 14, at: KICKER, each: (b) => { if (b.air) turned = Math.max(turned, Math.abs(b.air.whipMax), Math.abs(b.lean)); } });
  assert.ok(turned < 0.02, `steering only turns the bars: ${turned}`);
});

test('no wall lets the bike through, whatever the speed and angle', () => {
  for (let yaw = 0; yaw < 6.28; yaw += 0.37) {
    const { bike } = ride(6, () => ({ throttle: 1, weight: 1 }), { speed: 34, at: { x: 5, z: -30, yaw } });
    for (let i = 0; i < 240; i++) stepBike(bike, {}, DT);
    assert.ok(Math.abs(bike.pos.x) < LOT && Math.abs(bike.pos.z) < LOT, `yaw ${yaw}: ${bike.pos.x}, ${bike.pos.z}`);
  }
});

test('random input never gives NaN, sinks through the ground or over-travels the suspension', () => {
  let seed = 5;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let run = 0; run < 25; run++) {
    let input = {};
    const { bike } = ride(12, (b, t) => {
      if (Math.floor(t / 0.3) !== Math.floor((t - DT) / 0.3)) input = { steer: random() * 2 - 1, weight: random() * 2 - 1, sway: random() * 2 - 1, throttle: random(), frontBrake: random() ** 3, rearBrake: random() ** 3, clutch: random() > 0.8 ? 1 : 0 };
      return input;
    }, { speed: 15 * random(), at: { x: random() * 80 - 40, z: random() * 100 - 50, y: 4, yaw: random() * 6 } });
    for (let i = 0; i < 360; i++) stepBike(bike, input, DT);
    for (const v of [...bike.pos.toArray(), ...bike.vel.toArray(), ...bike.quat.toArray(), bike.lean, bike.pitch]) assert.ok(Number.isFinite(v));
    assert.ok(bike.pos.y > Math.min(0, heightAt(bike.pos.x, bike.pos.z)) && bike.pos.y < 30, `y ${bike.pos.y}`); // some end in the bowl or the void
    for (const w of [bike.wheels.front, bike.wheels.rear]) assert.ok(w.compression >= 0 && w.compression <= SUSPENSION_TRAVEL + 1e-9);
  }
  const { bike } = ride(0.1, () => ({ steer: NaN, throttle: Infinity, weight: undefined }));
  assert.ok(Number.isFinite(bike.pos.z));
});

test('a crashed bike and rider come to rest above the ground', () => {
  const { bike } = ride(4, (b, t) => ({ steer: 0.85, throttle: 0.15, frontBrake: t > 1.2 ? 1 : 0 }), { speed: 14 });
  for (let i = 0; i < 120 * 8; i++) stepBike(bike, {}, DT);
  assert.ok(bike.vel.length() < 0.3 && bike.ragdoll.vel.length() < 0.3, `${bike.vel.length()} ${bike.ragdoll.vel.length()}`);
  assert.ok(bike.pos.y > 0.05 && bike.ragdoll.pos.y > 0.05);
});

test('at a wall the rider flies on into it while the bike bounces back, and neither gets through', () => {
  const { bike } = ride(6, () => ({}), { speed: 15, at: { x: 104, z: 130, yaw: 0 } }), { ragdoll } = bike;
  assert.ok(bike.crashed === 'hit a wall' && bike.vel.z < -1 && ragdoll.vel.z > 9, `${bike.crashed}: the bike at ${bike.vel.z} m/s, the rider at ${ragdoll.vel.z}`);
  for (let i = 0; i < 120 * 6; i++) { stepBike(bike, {}, DT); assert.ok(Math.max(bike.pos.z, ragdoll.pos.z) < 160); }
  assert.ok(ragdoll.vel.length() < 0.3 && ragdoll.pos.y < 0.3, `${ragdoll.vel.length()} m/s, ${ragdoll.pos.y} m up`);
});

test('a wreck does not lie inside its rider', () => {
  for (const [name, speed, input] of [['over the bars', 14, () => ({ frontBrake: 1, weight: 1 })], ['tipped over', 5, (b) => ({ throttle: b.pitch < 0.8 ? 1 : 0, weight: -1, sway: b.pitch > 0.5 ? 1 : 0 })]]) {
    const { bike } = ride(9, input, { speed }), { pos, quat } = bike.ragdoll;
    assert.equal(bike.crashed, name);
    for (let i = 0; i < 120 * 6; i++) stepBike(bike, {}, DT);
    for (const up of [-0.22, 0, 0.2]) { // hips, belly, chest
      const at = new Vector3(0, up, 0).applyQuaternion(quat).add(pos);
      wreck(bike, at.x, at.y, at.z, 0.1, (x, y, z, depth) => assert.ok(depth < 0.04, `${name}: ${depth} m into the bike, ${up} m up the back`));
    }
  }
});

test('with the gas shut the bike rolls out, also in a circle', () => {
  for (const [steer, clutch] of [[0, 0], [1, 0], [-1, 0], [1, 1]]) {
    const { bike } = ride(10, () => ({ steer, clutch }), { speed: 3 });
    assert.ok(bike.crashed === null && bike.speed < 1, `stick ${steer}, clutch ${clutch}: ${bike.speed} m/s after 10 s`);
  }
});

test('off the gas the engine brakes, hard in 1st and little in 5th, and not at all with the clutch in', () => {
  const slows = (kmh, gear, clutch) => { const { bike, t } = ride(0.5, () => ({ clutch }), { speed: kmh / 3.6, each: (b, t) => { if (!t) b.gear = gear; } }); assert.equal(bike.gear, gear); return (kmh / 3.6 - bike.speed) / t; };
  const all = [[36, 1], [57, 2], [76, 3], [98, 4], [120, 5]].map(([kmh, gear]) => slows(kmh, gear, 0) - slows(kmh, gear, 1));
  assert.ok(all.every((a, i) => !i || a < all[i - 1]) && all[0] > 2.3 && all[0] < 3.3 && all[4] > 0.6 && all[4] < 1, all.join());
});

test('letting go of the front brake and pulling it again walks the bike back for as long as it is held, the harder the faster', () => {
  const [half, full] = [0.5, 1].map((frontBrake) => ride(4.5, (b, t) => (t < 0.5 ? {} : { frontBrake })).bike.pos.z + 66);
  assert.ok(full < 2 * half && half < -1.5 && full > -8, `${half} and ${full} m`);
  const { bike } = ride(6, (b, t) => (t < 0.5 ? {} : t < 4 ? { frontBrake: 1 } : t < 4.2 ? {} : { frontBrake: 0, throttle: 0.4 }));
  assert.ok(bike.speed > 2, 'the gas ends it');
});

test('who falls into the void beside its wall stays down: nothing throws bike or rider back up', () => {
  for (const [x, z, yaw, speed] of [[30, -102.25, -0.871, 2.5], [5.25, -78, 3.492, 6], [-9, -92.5, 1.921, 9], [-9, -99, 1.221, 13], [3, -120, -0.35, 6]]) {
    const bike = createBike(), last = {};
    resetBike(bike, { x, z, yaw });
    bike.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed); bike.speed = bike.sim.wheelSpeed = speed;
    for (let t = 0; t < 7; t += DT) {
      stepBike(bike, bike.crashed ? {} : { throttle: 0.15 }, DT);
      for (const [who, { pos, vel } = {}] of [['bike', bike], ['rider', bike.ragdoll ?? undefined]]) if (pos) {
        assert.ok(!(pos.y - last[who] > 0.15 + vel.length() * DT), `in from ${x}, ${z}: the ${who} jumps from ${last[who]} to ${pos.y}`);
        last[who] = pos.y;
      }
    }
    assert.ok(bike.pos.y < -30 && (bike.ragdoll.pos.y < -30 || bike.ragdoll.pos.y > 0), `${bike.pos.y}, ${bike.ragdoll.pos.y}`); // one rider falls off beside it and lies there
  }
});

test('riding over a cone knocks it away and it settles', () => {
  const cones = createCones(), [cone] = cones, start = { ...cone.pos };
  const { bike } = ride(1.5, () => ({}), { speed: 10, at: { x: start.x, z: start.z - 6, yaw: 0 }, each: (b) => stepCones(cones, b, DT) });
  assert.equal(bike.crashed, null);
  assert.ok(Math.hypot(cone.pos.x - start.x, cone.pos.z - start.z) > 1);
  for (let i = 0; i < 1200; i++) stepCones([cone], { ...bike, pos: { x: 0, y: 9, z: 0 }, wheels: { front: { pos: { x: 0, y: 9, z: 0 } }, rear: { pos: { x: 0, y: 9, z: 0 } } } }, DT);
  assert.equal(cone.awake, false);
});

test('brake, throttle and the body back never roll the bike backwards on its rear wheel, nor hold it up standing still', () => {
  for (const speed of [0, 3]) for (const clutch of [0, 1]) for (const brake of [{ frontBrake: 1 }, { rearBrake: 1 }, { frontBrake: 0.5, rearBrake: 0.5 }]) for (const throttle of [0.3, 1]) {
    let slowest = 0, last = 0;
    ride(3, (b) => ({ throttle, clutch, ...brake, weight: b.pitch < 0.3 ? -1 : 2 * (b.pitch - 0.8) + 0.8 * b.rates.pitch }), { speed, each: (b) => { slowest = Math.min(slowest, b.speed); last = b.pitch; } });
    const name = `${speed} m/s, clutch ${clutch}, throttle ${throttle}, ${JSON.stringify(brake)}`;
    assert.ok(slowest > -0.3, `${name}: ${slowest} m/s`);
    if (clutch) assert.ok(last < 0.1, `${name}: nose at ${last} rad`);
  }
});

test('the ride is still the one that was tuned: position, rotation, speed and rpm after a few scripted seconds', () => {
  const DRY = { ...TUNING, wetGrip: 1, planing: 0, waterDrag: 0, wetSlide: 1, plough: 0 }; // some of them run through puddles, which were only looks then
  // Numbers from the version on three.js; the second to fourth ride recorded again when a steered front wheel began to hold the bike back, the fifth when the wreck could land on its rider, the first when the tail it scrapes was cut 4.5 cm shorter and when a dumped clutch stopped making speed, all but the first when each tyre began to hold what it carries, the fifth when the body held in the air turned the bike again, and when it turned it slower without a swing and when it turned it faster, the first, fourth and fifth when the body to the side tipped the bike over in a turn, and all when landings kept the suspension down longer and a spinning wheel got its weight. Change them only together with a deliberate retune.
  const tuned = [
    [3, 8, undefined, (t) => (t < 0.45 ? { throttle: 1, clutch: t < 0.3 ? 1 : 0, weight: -0.6 } : t < 1.5 ? { throttle: 0.3, weight: -0.3, sway: 0.2 } : { rearBrake: 1 }), null,
      [-2.927000407, 0.650560474, -35.984472188, 0.015985083, -0.276424514, 0.006835942, 0.960878367, 5.36222069, 0.150543233]],
    [2.5, 13, undefined, (t) => (t < 1 ? { frontBrake: 0.75, weight: 1, steer: 0.3 } : { frontBrake: 0.3, steer: 0.3, sway: 0.4 }), null,
      [-1.190456454, 0.650050731, -57.083637089, 0.000496535, -0.673642646, 0.000541958, -0.739056862, 0, 0.150002065]],
    [3, 12, undefined, (t) => ({ steer: 0.9, throttle: t < 0.8 ? 0.2 : 1, sway: 0.6 }), null,
      [-27.147411307, 0.480036301, -38.078246061, -0.286493971, -0.683088017, 0.252223542, 0.622651789, 15.729885713, 0.999999134]],
    [3, 14, undefined, (t) => (t < 0.9 ? { steer: 0.7, throttle: 0.3 } : { steer: 0.7, rearBrake: 1 }), null,
      [-14.531109081, 0.561547974, -31.522623251, -0.157547193, -0.61230161, 0.205390231, 0.747047839, 7.825508049, 0.204232357]],
    [3.4, 14, KICKER, (t) => ({ throttle: 0.1, weight: t > 1.2 && t < 2 ? -1 : 0, sway: 0.1 }), 'landed on your head',
      [23.759656585, 0.703731467, 9.596790945, 0.174196227, -0.761259939, -0.174965655, 0.599604869, 3.979441125, 0.283211432]],
    [4, 15, { x: 25, z: 36, yaw: 1.5 }, () => ({ throttle: 0.5 }), 'hit a wall',
      [30.850160534, 0.303700017, 37.829907635, 0.036497587, 0.200373227, 0.678616728, 0.705689615, 0.000977217, 0.000761958]],
  ];
  for (const [seconds, speed, at, control, crashed, end] of tuned) {
    const bike = createBike();
    if (at) resetBike(bike, at);
    bike.vel.set(Math.sin(at?.yaw ?? 0) * speed, 0, Math.cos(at?.yaw ?? 0) * speed);
    bike.speed = bike.sim.wheelSpeed = speed;
    for (let i = 0, t = 0; i < seconds * 120; i++, t += DT) stepBike(bike, control(t), DT, DRY);
    assert.equal(bike.crashed, crashed);
    [...bike.pos.toArray(), ...bike.quat.toArray(), bike.speed, bike.rpm].forEach((v, i) => assert.ok(Math.abs(v - end[i]) < 1e-8, `number ${i}: ${v}, not ${end[i]}`));
  }
});

test('water: the brakes take longer, a lean that holds on the dry goes down, and a pad over a puddle keeps the tyres dry', () => {
  const WET = { x: 103.5, z: -61, yaw: 0 }, DRY = { x: -50, z: -122, yaw: Math.PI / 2 };
  const slide = (at, control, seconds, speed) => ride(seconds, control, { speed, at, each: (b) => { b.pos.x = at.x; b.pos.z = at.z; } }).bike; // held over one place, for no puddle is long enough
  const [dry, wet] = [DRY, WET].map((at) => slide(at, () => ({ rearBrake: 1 }), 1, 16).speed);
  assert.ok(16 - wet < 0.85 * (16 - dry), `${dry} m/s left on the dry, ${wet} in water`);
  assert.equal(slide(DRY, () => ({ steer: 1, throttle: 0.2 }), 2, 12).crashed, null);
  assert.equal(slide(WET, () => ({ steer: 1, throttle: 0.2 }), 2, 12).crashed, 'lowside');
  assert.equal(slide(WET, () => ({ steer: 0.3, throttle: 0.2 }), 2, 12).crashed, null);
  for (const act of [{ throttle: 0.6 }, { throttle: 0.2, frontBrake: 0.3 }]) assert.equal(slide(WET, (b, t) => ({ steer: 0.3, ...(t > 0.8 ? act : { throttle: 0.2 }) }), 2, 9).crashed, null, 'a gentle turn with some gas or brake');
  const pad = FEATURES.find((f) => f.type === 'pad' && f.width === 3), { bike } = ride(0.5, () => ({}), { speed: 5, at: { x: pad.x, z: pad.z + 10, yaw: 0 }, each: (b) => assert.equal(b.wheels.rear.wet, 0) });
  assert.equal(bike.crashed, null);
});

test('rolling backwards, full steering turns the bike about as much as forwards, the other way', () => {
  for (const v of [4, 8]) {
    const [on, back] = [v, -v].map((speed) => { const { bike } = ride(1, () => ({ steer: 1 }), { speed }); return Math.atan2(bike.F.x, bike.F.z); });
    assert.ok(on < -0.7 && back > 0.7, `${v} m/s: ${on} on, ${back} back`);
  }
});

test('with the clutch held the gas does nothing to the rear tyre in a turn', () => {
  const slide = (throttle) => { let most = 0; ride(1.2, () => ({ steer: 1, clutch: 1, throttle }), { speed: 7, each: (b) => { most = Math.max(most, Math.abs(b.slide)); } }); return most; };
  assert.ok(Math.abs(slide(1) - slide(0)) < 0.02, `${slide(0)} without, ${slide(1)} with gas`);
});

test('who lands across the way he flies highsides, who lands leaned over lowsides, and that is told once', () => {
  const drop = (yaw, lean) => {
    const bike = createBike({ x: 0, z: -60, yaw });
    bike.pos.y += 1; bike.vel.set(0, -6, 15); bike.airTime = 1; bike.grounded = false;
    bike.quat.premultiply(new Quaternion().setFromAxisAngle(bike.F, lean));
    const told = [];
    for (let t = 0; t < 1; t += DT) { stepBike(bike, {}, DT); told.push(...bike.events.splice(0).filter((e) => e.type === 'crash').map((e) => e.reason)); }
    return told;
  };
  assert.deepEqual([drop(0, 0), drop(0.7, 0), drop(0, 0.7)], [[], ['highside'], ['lowside']]);
});

test('rolling backwards on wet ground the rear brake never makes its wheel turn forwards', () => {
  const b = createBike({ x: 0, z: -60, yaw: 0 }), turns = [];
  b.vel.set(0, 0, -5); b.speed = b.sim.wheelSpeed = -5;
  for (let i = 0; i < 40; i++) { b.wheels.front.wet = b.wheels.rear.wet = 1; stepBike(b, { rearBrake: 1 }, 1 / 60); turns.push(b.wheels.rear.speed); }
  assert.ok(Math.max(...turns) < 0.01 && b.speed > -4, `${Math.max(...turns)} m/s, still rolling at ${b.speed}`);
});

test('a highside throws the bike over, and touching the ground in that moment does not stop it', () => {
  let begun = false;
  const { bike } = ride(6, (b, t) => { b.pos.x = 0; b.pos.z = -30; begun ||= b.loose > 0.75; return { steer: 0.85, throttle: t < 1.2 ? 0.15 : begun ? 0 : 1 }; }, { speed: 21 });
  assert.equal(bike.crashed, 'highside');
  assert.ok(Math.abs(bike.w.dot(bike.F)) > 4, `${bike.w.dot(bike.F)} rad/s`);
});

test('straight into a corner of the lot the two walls turn the bike neither way', () => {
  const b = createBike({ x: 155, z: 155, yaw: Math.PI / 4 });
  b.vel.set(2.1, 0, 2.1); b.speed = b.sim.wheelSpeed = 3;
  let most = 0;
  for (let i = 0; i < 360; i++) { stepBike(b, { throttle: 0.2 }, 1 / 60); most = Math.max(most, Math.abs(b.rates.turn)); }
  assert.ok(b.pos.x > 156 && most < 0.05, `${most} rad/s at ${b.pos.x}`);
});

test('a wreck that slides out of a puddle splashes no more', () => {
  const b = createBike({ x: 5, z: -42, yaw: 0 });
  b.vel.set(0, 0, 14); b.speed = b.sim.wheelSpeed = 14;
  for (let i = 0; i < 12; i++) stepBike(b, {}, 1 / 60);
  assert.ok(b.wheels.rear.deep > 0.1, `${b.wheels.rear.deep}`);
  b.rates.lean = 14; b.tuck = 1.5; // the front lets go
  for (let i = 0; i < 120; i++) stepBike(b, {}, 1 / 60);
  assert.ok(b.crashed && b.wheels.front.deep === 0 && b.wheels.rear.deep === 0, `${b.crashed} ${b.wheels.rear.deep}`);
});

test('a highside throws the rider up, who lands on his back is under-rotated, and a long pause is ridden as a tenth of a second', () => {
  const thrown = createBike({ x: 0, z: -60, yaw: 0.7 });
  thrown.pos.y += 1; thrown.vel.set(0, -6, 15); thrown.airTime = 1; thrown.grounded = false;
  for (let i = 0; i < 60 && !thrown.crashed; i++) stepBike(thrown, {}, DT);
  assert.ok(thrown.crashed === 'highside' && thrown.ragdoll.vel.y - thrown.vel.y > 1.5, `${thrown.crashed}: ${thrown.ragdoll?.vel.y} against ${thrown.vel.y}`);
  const back = createBike({ x: 0, z: -60, yaw: 0 });
  back.pos.y += 1.2; back.vel.set(0, -3, 8); back.airTime = 1; back.grounded = false;
  back.quat.premultiply(new Quaternion().setFromAxisAngle(back.R, 1.5));
  for (let i = 0; i < 60 && !back.crashed; i++) stepBike(back, {}, DT);
  assert.equal(back.crashed, 'under-rotated');
  const b = createBike({ x: 0, z: -60, yaw: 0 });
  b.vel.set(0, 0, 10); b.speed = b.sim.wheelSpeed = 10;
  stepBike(b, {}, 60);
  assert.ok(Math.abs(b.pos.z + 59) < 0.2, `${b.pos.z}`);
});

test('a wreck and its rider get wet in a puddle: deep water brakes a fast slide, a slow one goes farther on the wet ground', () => {
  const slide = (speed, T = TUNING, at = { x: 121, z: 86.5, yaw: 0 }) => { // nine metres before the deepest puddle
    const bike = createBike(at); bike.vel.z = bike.speed = bike.sim.wheelSpeed = speed;
    const most = { deep: 0, rider: 0 };
    for (let t = 0; t < 6; t += DT) { stepBike(bike, t < 0.3 ? {} : { frontBrake: 1, steer: 1 }, DT, T); if (bike.crashed) { most.deep = Math.max(most.deep, bike.deep); most.rider = Math.max(most.rider, bike.ragdoll.deep); } }
    return { bike, ...most, way: bike.pos.z - at.z };
  };
  const off = { ...TUNING, wetSlide: 1, plough: 0 }, [fast, slow] = [slide(20), slide(12)];
  assert.ok(fast.way < slide(20, off).way - 2 && slow.way > slide(12, off).way + 0.5, `${fast.way} ${slow.way} m`);
  for (const b of [fast.bike, fast.bike.ragdoll]) assert.ok(b.plunge > 0.5 && b.plunge < 40, `struck the water at ${b.plunge} m/s`);
  assert.ok(fast.deep > 0.9 && fast.rider > 0.9 && slow.bike.wet > 0.5);
  const dry = slide(12, TUNING, { x: 0, z: -100, yaw: 0 }); assert.ok(dry.bike.crashed);
  for (const b of [dry.bike, dry.bike.ragdoll]) assert.deepEqual([b.wet, b.deep, b.plunge], [0, 0, 0]);
});
