// Which graphics profile the game draws with: the player's choice, or a guess from the name of the graphics card, corrected by how fast it draws.
import { PROFILES } from './quality.js';

const ORDER = Object.keys(PROFILES), STORE = 'motard-graphics-2'; // the cheapest first. STORE: what was found out before counts no longer once a profile costs much more: a new name then
const below = (profile) => ORDER[Math.max(0, ORDER.indexOf(profile) - 1)];

/** How fast a card draws, by family; Intel's Iris Xe is 1. The first that fits counts. Some browsers tell less than the truth: the test at the first start makes up for it. */
const FAMILIES = [
  [/swiftshader|llvmpipe|softpipe|basic render/i, 0.01], // no card at all
  [/RTX [4-9]0[89]0/, 16],
  [/RTX \d0[789]0|RX [679][789]\d\d|Apple M\d+ (Max|Ultra)/, 7],
  [/RTX [23]050|RX 6[345]00/, 2.7],
  [/RTX|RX [6-9]\d{3}|Apple M\d+ Pro|Arc.* [AB][57]\d0/, 4.5],
  [/GTX|RX \d|Radeon Pro|\bArc\b|Apple M\d/, 1.5],
  [/Iris.*Xe/, 1],
  [/Intel/, 0.3],
  [/Mali|Adreno|PowerVR/, 0.2], // phones, from very slow to as fast as a laptop: they start low, and the test at the first start finds the fast ones
];
const COST = { fast: 1.8, normal: 3.8, high: 4.9, ultra: 24 }; // ms Iris Xe needs for a million pixels, measured at the track of the playground, its slowest place; the circuit, with grass all over, takes up to 1.6 times as much, which shows when the speed is measured
/** Milliseconds a picture takes Iris Xe. area: CSS pixels, density: pixels per CSS pixel; fine: at least so many of them are drawn. The 0.65 million on top are the work that does not depend on the size. */
const cost = (profile, area, density, fine = 0) => COST[profile] * (0.65 + area * Math.min(density, Math.max(PROFILES[profile].ratio, fine)) ** 2 / 1e6);
const FINE = [2, 1.5]; // pixels per CSS pixel on a phone that has time for them: there the eye is close, and a sharp picture counts for more than a richer one

/** The best profile that should hold 60 pictures a second, with some reserve. An unknown card gets no more than `normal`. */
export function guess(card, area, density, fine) {
  const speed = FAMILIES.find(([name]) => name.test(card))?.[1];
  return ORDER.findLast((p) => (speed || !['high', 'ultra'].includes(p)) && cost(p, area, density, fine) / (speed ?? 0.7) < 15) ?? ORDER[0];
}
/** What a card can do that takes so many milliseconds for a picture in this profile: this one, or a higher one if that leaves a large reserve. */
export const better = (profile, ms, area, density, fine) => ORDER.findLast((p) => p === profile || ms * cost(p, area, density, fine) / cost(profile, area, density) < 10);
/** How many pixels per CSS pixel a phone has time for, when a picture takes it so long with those of the profile; 0: no more than those. */
export const finer = (profile, ms, area, density) => FINE.find((r) => r > PROFILES[profile].ratio && ms * cost(profile, area, density, r) / cost(profile, area, density) < 10) ?? 0;

/**
 * How far the pictures are behind a pace, in seconds, from that before and the time since the last picture: grows while they come slower on the average, and shrinks while they come faster.
 * One hiccup counts for little however long it was. TOO_LATE is reached after 2 s at 40 pictures a second.
 */
export const lag = (before, real, pace) => Math.max(0, before + Math.min(real, 0.1) - pace);
const FLUID = 14; // ms: a card that takes less for a picture can show 60 a second
export const TOO_LATE = 0.5, PACE = { auto: 1 / 53, chosen: 1 / 45 }; // who chose a profile gets it, even if not quite fluid

/** The name of the graphics card, as far as the browser tells it. */
export function cardName() {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return String(name);
}

// What was found out about this card before; most: it cannot draw more than that. shortcut: one profile whatever the size of the screen, enough until someone plays on two very different ones.
function recall(card) {
  try { const { name, profile, most } = JSON.parse(localStorage.getItem(STORE)); return name === card && ORDER.includes(profile) ? { profile, most } : {}; } catch { return {}; }
}
function remember(name, profile, most) { try { localStorage.setItem(STORE, JSON.stringify({ name, profile, most })); } catch {} }

/**
 * Puts the first profile on and looks after it. choice: 'auto' or a profile, which only a card that cannot draw it changes. shown(profile): called after every change with what is drawn now.
 * Down goes only `auto`, and only while nobody would notice the half second it takes; until then, and below the lowest, the resolution drops; that is taken back at rest once the card is fast enough again. Up it goes once per start.
 */
export function createGraphics(scene, { choice, card, area, density, phone }, shown) {
  const known = recall(card), least = phone ? FINE.at(-1) : 0;
  let best = known.profile ?? guess(card, area, density, least), sharp = 0, blunt = false, running, mine, age, late, usual, allowed, heavy, spared = false, wait = 0, tries = 0, steps = 0, since = 0, { most } = known, tried = !!most, rose = false, fell = false; // sharp: how many pixels per CSS pixel are drawn instead of the profile's own, 0 for those, null until the phone's speed is known; blunt: that was too much, and is not tried again before the next start; fell: the card gave the picture up while it was in use; steps: of the resolution, down; since: seconds since the last change of it

  /** This profile, or the next lower one that works here. */
  function use(profile) {
    let works = profile;
    for (; ; works = below(works)) try { scene.setProfile(works); break; } catch (error) {
      if (works === ORDER[0]) throw error;
      console.error(`${works} graphics do not work here: ${error.message}`);
    }
    running = works; mine = scene.gl; age = late = usual = allowed = steps = 0; heavy = false; if (phone && !blunt) { if (sharp) scene.sharpen(0); sharp = null; }
    if (running !== profile) { most = true; keep(); }
    shown(running);
  }
  function keep() { if (choice === 'auto') remember(card, best = running, most); }
  function revive(real) { // once is an accident: a new driver, or another program
    if ((wait -= real) > 0) return;
    wait = 1;
    const early = age < 10, { hidden } = scene.lost;
    try { use(hidden || !(early || fell) ? running : below(running)); tries = 0; fell ||= !hidden; } catch (error) { if (++tries > 5) throw error; return; } // the driver may need a few seconds to come back
    if (early && !hidden) { most = true; keep(); } // lost so soon: this card choked on it, and would again
  }
  use(choice === 'auto' ? best : choice);

  return {
    get running() { return running; },
    /** Returns whether the picture was built anew for it. */
    choose(next) {
      choice = next;
      const want = next === 'auto' ? best : next, other = want !== running;
      if (other) use(want); else shown(running);
      return other;
    },
    /** Before each picture. real: seconds since the last one; riding: the game runs; calm: a stop of half a second would disturb nobody. */
    tick(real, riding, calm) {
      if (scene.lost) return revive(real);
      if (scene.gl !== mine || scene.plain) return; // a script has put on a profile of its own, or this is not yet what the profile looks like, nor how long it takes
      real = Math.min(Math.max(real, 0), 0.25); // so a tab that was hidden is no more than one late picture
      age += real; since += real;
      if (choice === 'auto' && calm) {
        if (heavy) {
          scene.fullResolution();
          if (!spared && scene.speed() < FLUID) { spared = true; heavy = false; age = steps = 0; return; } // it was another program that kept the card busy; that is believed once
          tried = true; most ||= rose; // fast enough at rest, but not on the road: the next start need not try it again
          use(below(running));
          return keep();
        }
        if (!tried && age > 1) {
          tried = true;
          const more = better(running, Math.min(scene.speed(), scene.speed()), area, density, least); // the page has only just started: the better of two tries counts
          if (more !== running) { use(more); rose = true; }
          return keep();
        }
      }
      if (sharp === null && calm && age > 1) { sharp = finer(running, Math.min(scene.speed(), scene.speed()), area, density); if (sharp) scene.sharpen(sharp); }
      if (steps && calm && since > 60) { // what kept the card busy may be gone
        scene.fullResolution(); since = 0;
        if (scene.speed() < FLUID) late = age = steps = 0; else for (let n = steps; n--;) scene.lowerResolution();
      }
      if (!riding) return;
      const pace = choice === 'auto' ? PACE.auto : PACE.chosen;
      usual += (Math.min(real, 0.1) - usual) * 0.05;
      if (usual < pace) allowed = 0;
      if (age < 1) return; // the first pictures after a change are slow on any card
      late = lag(late, real, Math.max(pace, allowed));
      if (late < TOO_LATE) return;
      late = age = 0;
      if (scene.speed() < FLUID) { allowed = usual * 1.1; return; } // not the card's fault: the screen, or a browser that saves power, shows no more. That is then the pace, until they come faster again
      if (sharp) { sharp = 0; blunt = true; return scene.sharpen(0); }
      heavy = running !== ORDER[0];
      if (scene.lowerResolution()) { steps++; since = 0; } else age = -Infinity; // nothing left to try: looking on would only cost pictures
    },
  };
}
