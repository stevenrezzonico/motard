// The ghost is where the best lap was, as long after the line, and looks as the bike and rider did.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.motardMap = 'circuit';
const stored = {}; globalThis.localStorage = { getItem: (key) => stored[key] ?? null, setItem(key, text) { stored[key] = text; } };
const { MAP } = await import('../src/map.js'), { createRider } = await import('./lap.js'), { createBike, stepBike } = await import('../src/physics.js'), { createLaps } = await import('../src/laps.js');
const { createGhost } = await import('../src/ghost.js'), { createBikeModel } = await import('../src/bike.js'), { BONE, FIRST_CONE, bones } = await import('../src/bones.js');
const DT = 1 / 60;

test('the first lap is the ghost of the second, also after the page was loaded again; a slower lap changes nothing', () => {
  const laps = createLaps(MAP), ghost = createGhost(laps), bike = createBike(MAP.start), rider = createRider({ pace: 0.85 }), model = createBikeModel(), seen = []; let t = 0, far = 0, turned = 0, shown = 0, most = 0;
  for (; laps.last === null && t < 110; t += DT) {
    stepBike(bike, rider(bike), DT); laps.update(bike, DT); ghost.update(bike, DT); model.update(bike, DT);
    if (laps.last === null) assert.equal(ghost.share, 0, 'there is none yet'); if (laps.running && laps.last === null) seen.push([laps.time, bones.slice(0, FIRST_CONE * 12)]);
  }
  assert.ok(laps.last > 80 && ghost.lap.length > laps.last * 9.9, `${laps.last} s, ${ghost.lap?.length} places`); assert.ok(stored['motard-ghosts'].length < 120e3, `${stored['motard-ghosts'].length} letters`);

  const again = createLaps(MAP), late = createGhost(again); assert.equal(JSON.stringify(late.lap), JSON.stringify(ghost.lap)); assert.equal(again.best, laps.best);
  for (const s of [[laps, ghost], [again, late]]) {
    Object.assign(s[0], { running: true, time: 0 }); let i = 0; const still = createBike(MAP.start);
    for (s[0].time = DT; s[0].time < laps.best - 0.2; s[0].time += DT) {
      s[1].update(still, DT); while (seen[i + 1][0] < s[0].time) i++;
      const was = seen[i][1]; let gap = 0;
      for (const name of ['chassis', 'steer', 'head', 'footL', 'handR']) { const o = BONE[name] * 12; gap = Math.max(gap, Math.hypot(s[1].bones[o + 3] - was[o + 3], s[1].bones[o + 7] - was[o + 7], s[1].bones[o + 11] - was[o + 11])); turned = Math.max(turned, 1 - (s[1].bones[o + 2] * was[o + 2] + s[1].bones[o + 6] * was[o + 6] + s[1].bones[o + 10] * was[o + 10])); }
      far += gap; most = Math.max(most, gap); shown += s[1].share > 0.99;
    }
  }
  const pictures = 2 * laps.best / DT; assert.ok(far / pictures < 0.25 && most < 1.2, `${far / pictures} m away, ${most} at most`); assert.ok(shown > 0.9 * pictures);
  laps.best = 1e-3; laps.time = laps.best; ghost.on = false; ghost.update(bike, DT); assert.equal(ghost.share, 0);
});

test('a map without a lap has none, and a browser that keeps nothing still has one', () => {
  assert.equal(createGhost(null), null);
  const laps = { name: 'x', best: null, running: true, time: 0 }, ghost = createGhost(laps), bike = createBike(MAP.start), set = localStorage.setItem; localStorage.setItem = () => { throw new Error('full'); };
  for (let i = 0; i < 100; i++) { laps.time += DT; ghost.update(bike, DT); }
  Object.assign(laps, { best: laps.time, time: 0.01 }); bike.pos.x += 9; ghost.update(bike, DT); localStorage.setItem = set;
  assert.ok(ghost.lap.length > 15 && ghost.share === 1);
  laps.best = 5; laps.running = false; ghost.update(bike, DT); assert.equal(ghost.share, 0);
});
