// Ties it together: input -> physics -> stunts -> HUD, sound and picture, once per frame.
import { up } from './crew.js';
import { createBike, resetBike, stepBike, stepCones } from './physics.js';
import { bare, createCones, walls, SPAWN } from './world.js';
import { cover, land, rise } from './terrain.js';
import { createInput } from './input.js';
import { createTouch } from './touch.js';
import { createStunts, updateStunts } from './stunts.js';
import { clock, createLaps, gapText } from './laps.js';
import { createFilm } from './film.js';
import { createGhost } from './ghost.js';
import { createReplay } from './replay.js';
import { createScore } from './score.js';
import { createLessons } from './lessons.js';
import { createScene } from './scene.js';
import { cardName, createGraphics } from './auto.js';
import { guide, layout } from './keys.js';
import { createMenu } from './menu.js';
import { load, save, wear } from './settings.js';
import { CHOSEN, MAP, TROUBLE } from './map.js';
import { follow, take } from './mapfile.js';
import { giveUp, play, works } from './stored.js';
import { createBikeModel } from './bike.js';
import { createSound } from './sound.js';
import { createRumble } from './rumble.js';
import { createStudio } from './studio.js';
import { readout } from './values.js';

const DEG = 180 / Math.PI, $ = (id) => document.getElementById(id);
const HEAVY = 1.5e6; // for scene.weight: the game's own map has 0.5 million, and one of 3 million takes more than twice as long to draw
const BALANCE = [52, 68]; // degrees, the marked part of the pitch gauge
const SOUND = { on: '', muted: 'Muted (M or View)', blocked: 'Tap, click or press a key for sound' };

function createHud() {
  const cache = new Map();
  const set = (el, key, value) => { // touch the page only when something changed
    if (!cache.has(el)) cache.set(el, {});
    if (cache.get(el)[key] === value) return;
    cache.get(el)[key] = value;
    if (key === 'text') el.textContent = value; else if (key === 'class') el.className = value; else el.setAttribute(key, value);
  };
  const point = (deg, r) => `${(38 + r * Math.cos(deg / DEG)).toFixed(1)} ${(33 - r * Math.sin(deg / DEG)).toFixed(1)}`;
  const arc = (from, to, r) => `M${point(from, r)}A${r} ${r} 0 0 0 ${point(to, r)}`;
  $('pitchTrack').setAttribute('d', arc(-90, 90, 31));
  $('pitchSweet').setAttribute('d', arc(...BALANCE, 31) + arc(-BALANCE[1], -BALANCE[0], 31));
  const speed = $('speed').firstElementChild, stunt = $('stunt'), [stuntName, stuntDetail] = stunt.children, rpm = $('rpm').firstElementChild, rider = $('rider'), push = $('push'), lap = $('lap'), [lapTime, lapLast, lapBest] = lap.children, combo = $('combo'), lesson = $('lesson'), lessonLines = lesson.children;
  return (bike, now, laps, connected, sound, points, task) => {
    const lean = Math.round(bike.lean * DEG), pitch = Math.round(bike.pitch * DEG);
    set(speed, 'text', String(Math.round(bike.vel.length() * 3.6)));
    set($('gear'), 'text', String(bike.gear));
    rpm.style.transform = `scaleX(${bike.rpm.toFixed(2)})`;
    set($('leanText'), 'text', `${Math.abs(lean)}°`);
    set($('pitchText'), 'text', `${pitch}°`);
    set($('lean'), 'transform', `rotate(${Math.max(-90, Math.min(90, lean))} 59 60)`);
    set($('pitch'), 'transform', `rotate(${-Math.max(-90, Math.min(90, pitch))} 38 33)`);
    const { tip, loop, bars, slide } = bike.risk, danger = bike.crashed ? 0 : Math.max(Math.abs(tip), loop, bars, slide), reach = 17 / Math.max(1, Math.hypot(bike.sway, bike.rider));
    set(rider, 'transform', `translate(${(bike.sway * reach).toFixed(1)} ${(-bike.rider * reach).toFixed(1)})`);
    set(push, 'opacity', Math.max(0, Math.min(1, (danger - 0.35) * 5)).toFixed(2));
    if (danger > 0.35) set(push, 'transform', `rotate(${Math.round(Math.atan2(slide * Math.sign(bike.lean) - tip, loop - bars) * DEG)} 33 33)`); // from the top: the way the body has to go
    if (now) { set(stuntName, 'text', now.name); set(stuntDetail, 'text', now.detail); }
    set(stunt, 'class', now ? `hud on ${now.kind}` : 'hud');
    if (points) set(combo, 'text', points.text);
    set(combo, 'class', points ? `hud on ${points.kind}` : 'hud');
    lesson.hidden = !task;
    task?.forEach((text, i) => set(lessonLines[i], 'text', text));
    if (laps) {
      set(lap, 'class', `hud${laps.running || laps.home ? ' on' : ''}${laps.running && laps.cut ? ' cut' : ''}`);
      set(lapTime, 'text', clock(laps.running ? laps.time : 0, 1));
      set(lapLast, 'text', laps.last === null ? '' : `Last ${clock(laps.last)}${laps.gap === null ? '' : `  ${gapText(laps.gap)}`}`);
      set(lapBest, 'text', laps.best === null ? '' : `Best ${clock(laps.best)}`);
    }
    set($('pad'), 'class', connected ? 'hud on' : 'hud');
    set($('sound'), 'text', SOUND[sound]);
  };
}

/** Names the camera for a moment after it changes, and the map when the game starts. custom(): how to move one's own camera. */
function createLabel(custom) {
  const box = $('camera'), [title, hint] = box.children;
  let left = 0;
  const say = (text, more = '', seconds = 1.8) => { title.textContent = text; hint.textContent = more; left = seconds; };
  return {
    say,
    camera(name, dt) {
      if (name === 'custom') say('Custom camera', custom(), 5); else if (name) say(`${name[0].toUpperCase()}${name.slice(1)} camera`);
      left -= dt;
      box.classList.toggle('on', left > 0);
    },
  };
}

/** Remembers where the bike last rode upright on open ground, to put it back there after a crash. */
function createRespawn() {
  let spots = [], wait = 0, sinceReset = 9, still = 0;
  const open = ({ x, z }) => { let free = bare(x, z) && cover(x, z).turf < 0.5; walls(x, rise(x, z) + 0.5, z, 2.2, () => { free = false; }); return free && Math.hypot(land.x, land.z) < 0.12; };
  return {
    update(bike, dt) {
      sinceReset += dt;
      if ((wait -= dt) > 0 || !bike.grounded || bike.crashed || bike.wheelie || bike.stoppie || Math.abs(bike.lean) > 0.35 || bike.wheels.rear.on || !open(bike.pos)) return;
      wait = 0.5;
      spots.push({ x: bike.pos.x, z: bike.pos.z, yaw: Math.atan2(bike.F.x, bike.F.z) });
      if (spots.length > 4) spots.shift(); // the oldest is about 2 s back, clear of the mistake
    },
    /** Whether a fall is over: bike and rider have lain still for a moment, or it takes too long. */
    fallen({ crashed, crashTime, vel, ragdoll }, dt) {
      still = crashed && Math.max(vel.length(), ragdoll.vel.length()) < 1 ? still + dt : 0;
      return still > 0.6 || (!!crashed && crashTime > 6);
    },
    /** pressed: by the player, whose second press within 2.5 s goes to `start`. Otherwise the place is kept, so that a press that comes just too late does not lead to the start. */
    next(pressed, start) {
      const at = pressed && sinceReset < 2.5 ? start : spots[0] ?? start;
      if (pressed) sinceReset = 0;
      spots = pressed ? [] : spots.slice(0, 1); wait = 0.5;
      return at;
    },
  };
}

function start() {
  const settings = load();
  let binds = settings; // which key and button does what
  const help = () => $('help').replaceChildren(...guide(binds).map((row) => { const tr = document.createElement('tr'); tr.append(...row.map((textContent) => Object.assign(document.createElement('td'), { textContent }))); return tr; }));
  wear(settings); help(); layout?.then(help); // again with what is printed on this keyboard
  const bike = createBike(), cones = createCones(), touch = createTouch(), input = createInput(() => menu.shown, () => binds, touch), hud = createHud(), respawn = createRespawn(), laps = createLaps(MAP), ghost = createGhost(laps), score = createScore(MAP.name, laps), lessons = createLessons(), replay = createReplay(cones);
  const model = createBikeModel(), scene = createScene($('view'), cones, model);
  const values = $('values'), label = createLabel(() => { if (touch.on) return 'Drag in the middle of the screen; two fingers zoom'; const [, pad, keys] = guide(binds).find(([what]) => what === 'Custom camera'); return `Move and zoom it with ${pad}, or ${keys}`; }), sound = createSound(), rumble = createRumble(), studio = createStudio(scene, model);
  let stunts = createStunts(), last = performance.now(), turned = 0, repaint = 0, waiting = false, volume = settings.volume, hear = 0, chosenGraphics = settings.graphics, lastGraphics = chosenGraphics, browsed = false, time = 0, landing = null; // browsed: the D-pad is still held from the menu; hear: seconds the engine still runs in the menu
  const menu = createMenu(settings, (chosen) => {
    const dressed = wear(chosen), other = chosen.graphics !== chosenGraphics;
    if (chosen.keys !== binds.keys || chosen.pad !== binds.pad || chosen.swap !== binds.swap) { binds = chosen; help(); }
    save(chosen); scene.setSwing(chosen.swing); haunt(chosen); rumble.set(chosen.rumble); setVolume(chosen.volume); values.hidden = !chosen.values;
    if (!dressed && chosen.graphics === lastGraphics) return; // nothing to see; what waits below still comes
    lastGraphics = chosen.graphics;
    menu.drawing(other ? '' : graphics.running);
    if (waiting && studio.on) return; // it will show this colour too
    clearTimeout(repaint);
    waiting = true;
    repaint = setTimeout(() => { // takes about 0.15 s, other graphics 0.6 s: once for a drag across the colour picker, not for every step of it. In the editors the picture follows at once
      waiting = false;
      if (!other || !graphics.choose(chosenGraphics = chosen.graphics)) scene.repaint();
    }, other ? 200 : studio.on ? 0 : 60);
  }, studio, (what) => studio.show(what, bike), { lessons: CHOSEN === 'playground' && lessons.list, records: score.rows, filmed: () => replay.end > 1, film: () => film.start(binds, device()), learn(i) { lessons.start(i); if (lessons.place) reset(lessons.place); } });

  let typed = true; // the keyboard was used last, not a gamepad
  const device = () => (touch.on ? 'touch' : typed ? 'keys' : 'pad');
  const film = createFilm(replay, scene, sound, cones, (name) => label.camera(name, 0), () => { film.stop(); model.update(bike, 0); scene.snapCamera(); menu.open(); });
  scene.setSwing(settings.swing); haunt(settings);
  rumble.set(settings.rumble);
  values.hidden = !settings.values;
  sound.setVolume(volume);
  model.update(bike, 0); // the first frame's time can lie before `last`: it then draws without a tick
  const graphics = createGraphics(scene, { choice: settings.graphics, card: cardName(), area: Math.max(innerWidth * innerHeight, screen.width * screen.height), density: devicePixelRatio || 1, phone: !!globalThis.matchMedia?.('(pointer: coarse)').matches }, menu.drawing);
  const linked = () => follow().then((why) => { if (why) menu.map(why); });
  addEventListener('hashchange', linked); linked();
  const still = () => bike.vel.length() < 0.3 && bike.sim.wheelSpeed < 0.5 && !bike.wheelie && !bike.stoppie;

  if (CHOSEN !== 'playground') scene.whole.then(() => { const heavy = scene.weight > HEAVY; label.say(MAP.name, heavy ? 'A heavy map. If the game runs badly, choose Fast graphics in the settings.' : CHOSEN ? '' : MAP.author && `by ${MAP.author}`, heavy ? 10 : 5); }); else if (TROUBLE !== null) label.say('Your map could not be used', `This is the playground. ${TROUBLE}`, 15);
  addEventListener('dragover', (e) => e.preventDefault()); // or the browser opens the file in place of the game
  addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files[0];
    if (file) take(file).then((why) => { if (menu.shown) menu.map(why); else if (why) label.say('This map cannot be used', why, 15); });
  });

  function setVolume(percent) {
    if (percent === volume) return;
    sound.setVolume(volume = percent);
    if (sound.state === 'muted') sound.toggle(); // who moves the slider wants to hear something
    hear = 0.8;
  }

  function haunt(settings) { if (ghost) ghost.on = settings.ghost; }
  const home = () => lessons.place ?? SPAWN;
  function reset(at) {
    resetBike(bike, at);
    stunts = createStunts(); score.put(); replay.put();
    laps?.put(bike, at === home());
    if (at === home()) createCones().forEach((c, i) => Object.assign(cones[i], c));
    scene.snapCamera();
    rumble.rest();
  }

  function tick(dt) {
    const controls = { ...input(dt), ...game.drive?.(bike) };
    typed = controls.motors === null;
    if (respawn.fallen(bike, dt) || controls.reset) reset(respawn.next(controls.reset, home()));
    browsed &&= !!(controls.view.x || controls.view.y || controls.view.zoom);
    label.camera(controls.camera ? scene.cycleCamera() : scene.adjustCamera(browsed ? { x: 0, y: 0, zoom: 0 } : controls.view, dt), dt);
    stepBike(bike, controls, dt);
    stepCones(cones, bike, dt);
    respawn.update(bike, dt);
    laps?.update(bike, dt);
    if (controls.mute) sound.toggle();
    if (controls.pause) menu.open();
    const events = bike.events.splice(0), now = updateStunts(stunts, bike, events, dt);
    if (score.update(stunts.feats, !!now && now.kind !== 'done', !!bike.crashed, dt)) stunts.done.detail += ' · new record';
    lessons.update(stunts.feats, dt);
    sound.update(bike, cones, events, dt);
    rumble.update(bike, events, controls.motors, dt);
    if (Math.abs(bike.speed) > 4) $('help').classList.toggle('off', true); // add() would touch the page every time
    hud(bike, (!bike.crashed && laps?.say) || now, laps, controls.connected, sound.state, score.show, lessons.text(binds, device(), bike.vel.length() > 3));
    ghost?.update(bike, dt); model.update(bike, dt);
    replay.keep(bike, events, dt);
    time += dt;
    landing = events.findLast((e) => e.type === 'land') ?? landing;
    if (!values.hidden) values.textContent = readout(bike, controls, { time, dt, place: MAP.name, picture: graphics.running, landing });
  }

  function frame(time) {
    requestAnimationFrame(frame);
    const real = (time - last) / 1000, dt = Math.min(Math.max(real, 0), 0.05);
    last = time;
    if (game.paused || !innerWidth || !innerHeight) { rumble.rest(); return sound.rest(); } // on a page without a size every graphics card looks fast
    try { graphics.tick(real, !menu.shown, menu.shown || (!replay.on && still())); } catch (error) { game.paused = true; return fail(error); }
    if (replay.on) { rumble.rest(); label.camera(null, dt); return film.update(input(dt), dt); }
    if (menu.shown) {
      rumble.rest();
      if ((hear -= dt) > 0) sound.update(bike, cones, [], dt); else sound.rest();
      menu.update(input(dt), dt);
      browsed = true;
      if (menu.flat) return;
      if (studio.on) return studio.draw(dt, menu.covers);
      if (menu.covers) return scene.showcase(bike, turned += dt * 0.4, menu.covers);
    } else if (dt > 0) tick(dt);
    scene.render(bike, model.head, menu.shown ? 0 : dt, ghost);
    works();
  }

  /** For scripts and tests: game.drive = (bike) => ({ throttle: 1 }) overrides the controls; pause and step by hand. */
  const game = {
    bike, cones, laps, ghost, replay, scene, model, reset, drive: null, paused: false,
    step(seconds, dt = 1 / 60) { for (let t = 0; t < seconds; t += dt) tick(dt); scene.render(bike, model.head, dt, ghost); },
  };
  scene.whole.then(() => { $('loading').hidden = true; window.__game = game; requestAnimationFrame(frame); }).catch(fail);
}

function fail(error) {
  console.error(error);
  if (giveUp(error.message)) return;
  $('menu').close(); // it would cover the message
  $('loading').hidden = true;
  const box = $('error');
  box.style.display = 'grid';
  box.textContent = `The game could not start: ${error.message}. Restart the browser, turn on hardware acceleration in its settings, or try another one.`;
  if (CHOSEN !== 'playground') box.append(Object.assign(document.createElement('button'), { textContent: 'Play the playground', onclick: () => play(null) }));
}

if (globalThis.document) up.then(start).catch(fail); // the helpers of crew.js have no page
