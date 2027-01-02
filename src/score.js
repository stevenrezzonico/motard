// Points for stunts, and the best of each kind on this map. Stunts that follow each other closely are one combo: it counts once it is over, and a fall loses it.
import { clock } from './laps.js';
import { bests } from './stored.js';

const PAUSE = 3, SHOW = 2.5; // s between two stunts of a combo; s the sum stays
const { max, min, round } = Math;
/** What counts: [the record, its unit, points for one, points for each unit: for each second where the time is given too]. */
export const KINDS = {
  wheelie: ['Longest wheelie', 'm', 0, 50], stoppie: ['Longest stoppie', 'm', 0, 150], scrape: ['Longest tail scrape', 's', 0, 100], drift: ['Longest drift', 's', 0, 80], burnout: ['Longest burnout', 's', 0, 20],
  air: ['Longest jump', 's', 0, 200], whip: ['Biggest whip', '°', 0, 5], backflip: ['Backflips in one jump', '', 0, 600], frontflip: ['Frontflips in one jump', '', 0, 800], spin: ['360', '', 1000, 0],
  wall: ['Longest wall ride', 's', 0, 80], wall180: ['Wall 180', '', 600, 0], loop: ['Loop', '', 700, 0], corkscrew: ['Corkscrew', '', 900, 0], void: ['Over the void', '', 500, 0],
};
const tens = (points) => round(points / 10) * 10;
/** 1234.5, 'm' -> "1,235 m". */
export const amount = (much, unit) => `${unit === 's' ? much.toFixed(1) : round(much).toLocaleString('en')}${unit && unit !== '°' ? ' ' : ''}${unit}`;

/** name: of the map. laps: of createLaps(), or null. */
export function createScore(name, laps) {
  const map = `on ${name}`, store = bests('motard-feats'), best = store.of(map) ?? {};
  const s = { points: 0, times: 0, show: null }; // of the combo: the sum, and by what it is multiplied; show: { text, kind }, for the HUD
  let done = {}, left = 0, stay = 0; // how often each kind came in this combo
  const beat = (kind, much) => { const old = best[kind] ?? 0; if (much <= old) return false; store.put(map, Object.assign(best, { [kind]: much })); return old > 0; };
  const end = (text, kind) => { s.show = { text, kind }; stay = SHOW; s.points = s.times = 0; done = {}; };

  return Object.assign(s, {
    /** feats: of stunts.js. busy: a stunt goes on, so the combo waits. Returns whether one of the feats is a new record; the first of its kind is none. */
    update(feats, busy, crashed, dt) {
      if (crashed) { if (s.points) end('Combo lost', 'crash'); } else if (s.points && !feats.length && !busy && (left -= dt) <= 0) {
        const sum = s.points * s.times;
        end(`${amount(sum, 'points')}${beat('combo', sum) ? ' · best combo' : ''}`, 'done');
      } else if (!s.points && (stay -= dt) <= 0) s.show = null;
      let record = false;
      for (const [kind, much, time = much] of feats) {
        const [, , one, each] = KINDS[kind], before = done[kind] ?? 0;
        record = beat(kind, much) || record;
        s.points += tens((one + each * time) / 2 ** before); // the same again is worth half
        done[kind] = before + 1; left = PAUSE;
      }
      if (feats.length && s.points) { s.times = Object.keys(done).length; s.show = { text: `${s.points.toLocaleString('en')}${s.times > 1 ? ` × ${s.times}` : ''}`, kind: 'on' }; }
      return record;
    },
    /** The bike was put somewhere else: what was done counts, and nothing goes on from there. */
    put() { left = min(left, 0); },
    /** For the menu: [what, how much], the combo first. */
    rows: () => [['Best combo', best.combo ? amount(best.combo, 'points') : ''], ...(laps ? [['Best lap', laps.best === null ? '' : clock(laps.best)]] : []),
      ...Object.entries(KINDS).map(([kind, [what, unit]]) => [what, best[kind] ? (unit || best[kind] > 1 || /flip/.test(kind) ? amount(best[kind], unit) : 'done') : ''])],
  });
}
