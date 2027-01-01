// Lap times. The clock starts at the line of a grid that lies on a track and goes on until that line comes again. A lap over the jumps counts; one that leaves out a jump or another part of the track does not.
import game from '../package.json' with { type: 'json' };

const STORE = 'motard-laps';
const SIDE = 1, SPARE = 5, LEFT = 15, SHOW = 3; // m beside the track that are still on it; m a way beside the track may be shorter than the track; s off the track until the clock goes away; s a message stays
const { abs, hypot } = Math;

/** 83.456 -> "1:23.46" */
export function clock(seconds, digits = 2) {
  const [whole, rest] = seconds.toFixed(digits).split('.');
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}.${rest}`;
}

const nearest = (places, x, z) => places.reduce((a, p) => (hypot(p.x - x, p.z - z) < hypot(a.x - x, a.z - z) ? p : a));

/** The first grid of a map that lies on a track, and that track; null without one. way: 1, or -1 for a grid that looks against the order of its points. */
function course({ objects }) {
  for (const { type, x, z, yaw } of objects) if (type === 'grid') for (const { type: kind, line, long, width } of objects) if (kind === 'track') {
    const p = nearest(line, x, z), [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    if (hypot(p.x - x, p.z - z) < width / 2) {
      const half = width / 2 + SIDE, jumps = objects.filter((o) => o.type === 'mound').map((o) => [o, nearest(line, o.x, o.z)]).filter(([o, q]) => hypot(q.x - o.x, q.z - o.z) < half).map(([, q]) => q.s);
      return { line, long, half, jumps, x, z, sin, cos, way: p.tx * sin + p.tz * cos < 0 ? -1 : 1 };
    }
  }
  return null;
}

// Every version rides a little differently, so each starts without best laps. A browser may refuse to store anything: the best lap then lasts until the page closes.
function kept() { try { const all = JSON.parse(localStorage.getItem(STORE)); return all.version === game.version ? all : {}; } catch { return {}; } }
function keep(name, best) { try { localStorage.setItem(STORE, JSON.stringify({ ...kept(), version: game.version, [name]: best })); } catch {} }

/** The clock of a map, or null where there is no lap to ride. Times are in seconds, null until there is one; home: the ride starts on the track. */
export function createLaps(map) {
  const c = course(map);
  if (!c) return null;
  const { line, long, half, jumps } = c, name = `${map.name} ${long.toFixed(1)}`, stored = kept()[name], start = nearest(line, map.start.x, map.start.z); // another track under the same name has a best lap of its own
  const s = { running: false, time: 0, cut: false, last: null, best: stored > 0 ? stored : null, gap: null, say: null, home: hypot(start.x - map.start.x, start.z - map.start.z) < half };
  let x = 0, z = 0, ahead = 0, place = null, on = false, gone = 0, beside = 0, away = 0, show = 0; // ahead: m past the line; place: of the track, where the bike last was on it; gone: m of the track since the line; beside: m ridden off the track

  const say = (title, detail, kind = 'done') => { s.say = { name: title, detail, kind }; show = SHOW; };
  const along = (from, to) => (((to - from) * c.way + 1.5 * long) % long) - long / 2; // m from one place of the track to another, the shorter way round
  const past = () => (x - c.x) * c.sin + (z - c.z) * c.cos;
  function finish() {
    if (s.cut || gone > 1.5 * long) return say('LAP NOT COUNTED', 'a part of the track is missing');
    s.last = s.time; s.gap = s.best === null ? null : s.last - s.best;
    const better = s.gap === null || s.gap < 0;
    say(clock(s.last), s.gap === null ? 'first lap' : `${gapText(s.gap)}${better ? '  best lap' : ''}`);
    if (better) keep(name, s.best = s.last);
  }

  return Object.assign(s, {
    update({ pos, crashed }, dt) {
      if ((show -= dt) <= 0) s.say = null;
      if (s.running) s.time += dt;
      if (crashed) return; // it goes on where the bike is put back
      const moved = hypot(pos.x - x, pos.z - z), before = ahead;
      x = pos.x; z = pos.z; ahead = past();

      const k = on ? line.indexOf(place) : 0, near = nearest(on ? [-3, -2, -1, 0, 1, 2, 3].map((i) => line[(k + i + line.length) % line.length]) : line, x, z), was = on;
      on = hypot(near.x - x, near.z - z) < half;
      if (!on) { beside += moved; if ((away += dt) > LEFT) s.running = false; return; }
      const way = place ? along(place.s, near.s) : 0, missed = !was && way > 0 && jumps.some((s) => along(place.s, s) > 0 && along(s, near.s) > 0);
      gone += way; place = near; away = 0;
      if ((missed || (!was && way > beside + SPARE)) && s.running && !s.cut) { s.cut = true; say('SHORT CUT', 'this lap does not count', 'warn'); }
      beside = 0;

      if (!(before < 0 && ahead >= 0 && abs((x - c.x) * c.cos - (z - c.z) * c.sin) < half)) return;
      const since = dt * ahead / (ahead - before); // the line was crossed within this step
      if (s.running && gone > long / 2) { s.time -= since; finish(); }
      Object.assign(s, { running: true, time: since, cut: false }); gone = 0;
    },
    /** The bike was put somewhere else; the clock goes on, unless it is the start. */
    put({ pos }, start) {
      x = pos.x; z = pos.z; ahead = past(); on = false;
      if (start) { s.running = false; place = null; }
    },
  });
}

export const gapText = (gap) => `${gap < 0 ? '−' : '+'}${abs(gap).toFixed(2)}`;
