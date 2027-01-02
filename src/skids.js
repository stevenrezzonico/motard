// The marks tyres leave on the ground: black ones where they slide, tracks in dirt and grass, and wet ones after a puddle, which a wreck and its rider leave as well. Each wheel lays a strip of short pieces; all of a kind share one ring of
// a buffer on the graphics card, where the newest take the place of the oldest. A piece holds both its ends, so neighbours meet without a gap or an overlap.
import { HAZE_GLSL } from './fog.js';
import { BLOCKS, program } from './gl.js';
import { GRADE_GLSL } from './grade.js';
import { DETAIL } from './look.js';
import { Vector3, hypot, smoothstep } from './math.js';
import { STONE_AT } from './photo/asphalt.js';
import { FINE_GLSL } from './photo/bake.js';
import { CROWN, WHEEL_RADIUS } from './physics.js';
import { SHADOW_GLSL } from './shadows.js';
import { ENV_GLSL } from './sky.js';
import { COVERED, FAR } from './terrain.js';
import { WATER_GLSL } from './water.js';
import { LOT, contact, heightAt } from './world.js';
import { WET_TRACK_FS } from './photo/wet.js';

const { abs, ceil, exp, floor, max, min, sqrt } = Math;
const PIECE = 0.08, PATCH = 0.12; // metres: a piece of a strip, and how far a tyre smears what it has rubbed off
const CELL = 0.05, CELLS = 1 << 20, LAYER = 20, FULL = 2 * LAYER, BARE = 0.2; // a cell of the ground, metres a side, and how many numbers there are for them, each for cells far apart; one layer of black rubber in a cell; how much is enough, for more would show nothing and cost time; and the share of a piece that must still find room
export const LIFT = 0.008; // metres above the ground: painted lines lie 5 mm high
const SIZE = 16; // numbers in a piece, for each end: place, darkness, half the width as a vector to the left, metres along the strip; for wet ones how wet, and when
const WET = { count: 2048, piece: 0.25, way: 18, dry: 25 }; // m of a piece; m in which a tyre loses two thirds of the water one sees, more than its grip takes to come back; s until the ground is dry

const VS = (count, along) => `#version 300 es
precision highp float; precision highp int;${BLOCKS}
layout(location = 0) in vec4 aFrom;
layout(location = 1) in vec4 aFromSide;
layout(location = 2) in vec4 aTo;
layout(location = 3) in vec4 aToSide;
uniform int uNext; // the piece that is overwritten next
out vec3 vWorld;
out vec4 vMark; // -1 to 1 across, metres across, metres along, darkness
flat out vec3 vNormal;${along ? '\nout float vAlong;' : ''}
void main() {
  vec4 end = gl_VertexID > 1 ? aTo : aFrom, side = gl_VertexID > 1 ? aToSide : aFromSide;
  // A mark narrower than a pixel and a half is drawn wider and paler, or it would break up into dots far away.
  vec4 middle = uViewProj * vec4(end.xyz, 1.), half_ = uViewProj * vec4(side.xyz, 0.);
  float pixels = length((half_.xy * middle.w - middle.xy * half_.w) * uSize.xy) / (middle.w * middle.w), wider = clamp(1.5 / pixels, 1., 8.);
  float left = 1. - 2. * float(gl_VertexID & 1), young = float((uNext - 1 - gl_InstanceID + ${count}) % ${count}) * ${(1 / count).toFixed(8)};
  vWorld = end.xyz + side.xyz * (left * wider);
  vMark = vec4(left, left * wider * length(side.xyz), side.w, end.w / wider * min(1., 10. - 10. * young));
  vNormal = cross(aTo.xyz - aFrom.xyz, aFromSide.xyz);${along ? '\n  vAlong = gl_VertexID > 1 ? distance(aTo.xyz, aFrom.xyz) : 0.;' : ''}
  gl_Position = uViewProj * vec4(vWorld, 1.);
  gl_Position.z -= 1e-5 * gl_Position.w; // nearer than the painted lines are drawn, see shaders.js
}`;

// A thin film of rubber that lets a little of what lies below show through. It takes its light and shadow itself: only darkened, white paint would stay white.
const FS = (quality) => `#version 300 es
precision highp float; precision highp int; precision mediump sampler2DArray;${BLOCKS}
uniform sampler2DArray uDetail;
${ENV_GLSL}${SHADOW_GLSL(quality)}${HAZE_GLSL}${quality.hdr ? '' : GRADE_GLSL}${WATER_GLSL(quality)}${quality.photo ? FINE_GLSL + STONE_AT : ''}
in vec3 vWorld;
in vec4 vMark;
flat in vec3 vNormal;
out vec4 color;
void main() {
  float distance = 1. / gl_FragCoord.w, stones = texture(uDetail, vec3(vWorld.xz / 1.5, ${DETAIL.asphalt})).r - .36, streaks = texture(uDetail, vec3(vMark.zy * vec2(.6, 2.4), ${DETAIL.rubber})).r - .78;
  float there = vMark.w * (1. - smoothstep(.7, 1., abs(vMark.x) + 3. * streaks));
  there = clamp(there + 4. * there * (1. - there) * (2.5 * stones + 5. * streaks), 0., 1.); // a weak mark is only on the tops of the stones
  there *= 1.4 - .45 * there;${quality.photo ? `
  // on the real stones, in the lines that the tread and the grit in it draw
  vec2 down = (vWorld.xz - uEye.xz) / max(uEye.y - vWorld.y, .1) * ${LIFT}, ground = vWorld.xz + down;
  float far = smoothstep(.004, .016, 2. * distance * uSize.w * length(uUp.xyz)), high = mix(stoneAt(ground, dFdx(ground), dFdy(ground)), .66, far);
  float lines = texture(uDetail, vec3(vMark.z * .11, vMark.y * 9., ${DETAIL.rubber})).r + .6 * texture(uDetail, vec3(vMark.z * .31 + .4, vMark.y * 31., ${DETAIL.rubber})).r - 1.25;
  float much = vMark.w * (1. - smoothstep(.55, 1.05, abs(vMark.x) + 1.6 * lines)) * (1. + 2.4 * lines);
  there = mix(smoothstep(-.2, .2, high - 1. + min(.95 * much, .68)) * smoothstep(0., .12, much), min(much, 1.) * .9, far) * .94;
  stones = (high - .66) * .5;` : ''}

  vec3 none = vec3(0), up = vec3(0, 1, 0), way = vWorld - uEye.xyz, n = normalize(vNormal);
  float rough = .9, flood = 0.;
  soak(vWorld, distance, none, rough, up, flood);
  there *= 1. - flood;

  // smoother than asphalt, so the tops of the stones shine a little against the sun: GGX with a roughness of .85
  vec3 middle = normalize(uSun.xyz - normalize(way));
  float sun = max(dot(n, uSun.xyz), 0.) * sunlight(vWorld, n), nh = max(dot(n, middle), 0.), lh = dot(uSun.xyz, middle), q = 1. - .48 * nh * nh, f = 1. - lh;
  vec3 light = envDiffuse(n) * (uFog.w * .03) + uSunColor.rgb * (sun * (.0095 + (.04 + .96 * f * f * f * f * f) * max(.02 + .1 * stones, 0.) / (q * q * max(lh * lh, .05))));${COVERED ? `
  vec2 edge = textureLod(uDetail, vec3(vWorld.xz * ${(0.5 / LOT).toFixed(8)} + .5, ${DETAIL.cover}), 0.).rg - .5;
  float earth = 1. - smoothstep(-.01, .01, edge.x), clods = texture(uDetail, vec3(vWorld.xz / 1.3, ${DETAIL.dirt})).r - .6; // no rubber there: the ground is pressed down, damp and dark, with the blocks of the tread in it
  vec3 pressed = mix(vec3(.062, .056, .018), vec3(.098, .058, .032), smoothstep(-.02, .02, edge.y)) * (1. + .7 * clods);
  float blocks = .8 + .2 * smoothstep(-.3, .3, sin(vMark.z * 52. + 2. * abs(vMark.x)));
  light = mix(light, pressed * (envDiffuse(n) * uFog.w + uSunColor.rgb * (sun * .318)), earth);
  there = mix(there, vMark.w * (1. - smoothstep(.55, 1., abs(vMark.x) + .8 * clods)) * blocks * clamp(1. - 1.2 * clods, .3, 1.), earth);` : ''}
  light = haze(light, way, distance);
  color = vec4(${quality.hdr ? 'light' : 'grade(light)'} * there, there);
}`;

// Wet ground: darker, and smooth enough to shine. It dries in patches, from the edges and the tops of the stones.
const WET_FS = (quality) => `#version 300 es
precision highp float; precision highp int; precision mediump sampler2DArray;${BLOCKS}
uniform sampler2DArray uDetail;
${quality.photo ? '' : 'uniform float uNow;\n'}${ENV_GLSL}${SHADOW_GLSL(quality)}${HAZE_GLSL}${quality.hdr ? '' : GRADE_GLSL}${WATER_GLSL(quality)}
in vec3 vWorld;
in vec4 vMark;
flat in vec3 vNormal;
out vec4 color;
${quality.photo ? FINE_GLSL + WET_TRACK_FS(WET.dry) : `void main() {
  float distance = 1. / gl_FragCoord.w, stones = texture(uDetail, vec3(vWorld.xz / 1.5, ${DETAIL.asphalt})).r - .36, patches = texture(uDetail, vec3(vWorld.xz / 5., ${DETAIL.concrete})).r - .5;
  float left = vMark.w * (1. - (uNow - vMark.z) / ${WET.dry}.), there = smoothstep(.02, .4, left - (1. - left) * (1.2 * stones + patches)) * (1. - smoothstep(.65, 1., abs(vMark.x) + stones));
  vec3 damp = vec3(1), up = vec3(0, 1, 0), way = vWorld - uEye.xyz, v = -normalize(way), n = normalize(vNormal);
  float rough = .9, flood = 0.;
  soak(vWorld, distance, damp, rough, up, flood);
  there *= .56 * (1. - flood) * clamp(2. * damp.g - 1., 0., 1.); // what is wet already does not get any darker

  vec3 middle = normalize(uSun.xyz + v);
  float nv = max(dot(n, v), 0.), nh = max(dot(n, middle), 0.), lh = 1. - dot(uSun.xyz, middle), q = 1. - .97 * nh * nh, f = 1. - nv; // GGX with a roughness of .42
  vec3 shine = envSpecular(reflect(-v, n), .42) * (uFog.w * (.02 + .3 * f * f * f * f * f)) + uSunColor.rgb * (max(dot(n, uSun.xyz), 0.) * sunlight(vWorld, n) * (.02 + lh * lh * lh * lh * lh) * .0025 / (q * q));
  vec3 light = haze(shine / .56, way, distance);
  color = vec4(${quality.hdr ? 'light' : 'grade(light)'} * there, there);
}`}`;

const UP = new Vector3(0, 1, 0), ALONG = new Vector3(0, 0, 1), ahead = new Vector3(), p = new Vector3(), q = new Vector3(), n = new Vector3(), way = new Vector3(), side = new Vector3(), ground = { d: 0, x: 0, y: 1, z: 0 };
/** Moves a point to just above the ground next to it, whose normal goes to n. */
function settle(v) {
  contact(v.x, v.y, v.z, ground);
  return v.addScaledVector(n.set(ground.x, ground.y, ground.z), LIFT - ground.d);
}
/** Where a tyre touches the ground, to p: a leaned one does so with its shoulder, well beside the hub. False past an edge, where that place hangs in the air. */
function touch(wheel, R) {
  const up = way.copy(wheel.n).addScaledVector(R, -wheel.n.dot(R)).normalize();
  settle(p.copy(wheel.pos).addScaledVector(up, CROWN - WHEEL_RADIUS).addScaledVector(wheel.n, -CROWN));
  return !!ground.on || p.y < heightAt(p.x, p.z) + 0.03;
}

/** Where a body lies on the ground, to p; false while it is in the air. */
const lies = (at) => { settle(p.copy(at)); return ground.d < 0.5; };

/** What one wheel draws. wide, long: half the size of its contact patch. open: the piece it is on, whose far end goes with the wheel. */
const trail = (name, wide, long) => ({
  name, wide, long, open: new Float32Array(SIZE), slot: -1, reach: 0, path: 0, on: false, touching: false,
  water: 0, // how wet the tyre looks, 0 to 1
  black: 0, burnt: 0, // the rubber under the tyre: of a skid, 1 for a locked wheel, and what more a wheel spinning on the spot leaves
  at: new Vector3(), dir: new Vector3(), last: new Vector3(), // where it touched in the picture before; which way this piece goes, and which way the one before went
});

/** A ring of `count` pieces on the graphics card, drawn by the fragment shader fs; along: it asks for vAlong, metres from where its piece begins. */
function ring(gl, count, fs, along) {
  const marks = program(gl, VS(count, along), fs, { late: true }), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, count * SIZE * 4, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SIZE * 4, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  return {
    send({ open, slot }) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, slot % count * SIZE * 4, open);
    },
    /** laid: pieces so far; now: seconds, for a shader that asks. */
    draw(laid, now) {
      if (!laid || !marks.done) return; // what was laid meanwhile shows then
      marks.use();
      gl.bindVertexArray(vao);
      gl.uniform1i(marks.at.uNext, laid % count);
      if (marks.at.uNow) gl.uniform1f(marks.at.uNow, now);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, min(laid, count));
      gl.disable(gl.BLEND); gl.depthMask(true);
    },
  };
}

/** The wet tracks. update(bike, dt) once per picture; draw() after everything solid, into the same picture. */
export function createWetTracks(gl, quality) {
  const { send, draw } = ring(gl, WET.count, WET_FS(quality), quality.photo), trails = [trail('front', 0.03, 0.065), trail('rear', 0.05, 0.08)], fallen = [trail('wreck', 0.14, 0.6), trail('rider', 0.2, 0.3)];
  let count = 0, now = 0, last = -Infinity, ridden; // pieces so far; seconds, and when the last piece was laid

  /** wet: 0 to 1; ahead: which way the tyre or the body points; down(): whether it touches the ground, and then where, to p. */
  function lay(t, wet, ahead, down, wheels) {
    const { open, at, dir } = t;
    if (wheels !== ridden) t.water = t.touching = 0;
    t.water = max(t.water, wet);
    if (t.water < 0.03 || !down()) { t.on = t.touching = false; return; }
    if (!t.touching || wet === 1) { t.touching = true; t.on = false; at.copy(p); return; } // one that stands in water leaves no track there
    const far = way.subVectors(p, at).length();
    if (far < 0.001) return;
    for (let left = far; left > 0;) {
      if (!t.on) { t.reach = 0; t.slot = count++; dir.copy(way).divideScalar(far); }
      const step = min(left, WET.piece - t.reach);
      left -= step; t.reach += step; t.water *= exp(-step / WET.way);
      settle(q.copy(p).lerp(at, left / far));
      if (t.on) { way.set(q.x - open[0], q.y - open[1], q.z - open[2]); if (way.length() > 0.02) dir.copy(way).normalize(); }
      const straight = dir.dot(ahead);
      side.crossVectors(n, dir).setLength(hypot(t.wide * straight, t.long * sqrt(max(0, 1 - straight * straight))));
      open.set([q.x, q.y, q.z, t.water, side.x, side.y, side.z, now], 8);
      if (!t.on) { t.on = true; settle(q.copy(at)); open.copyWithin(4, 12, 16); open[0] = q.x; open[1] = q.y; open[2] = q.z; open[3] = t.water; }
      send(t); last = now;
      if (t.reach > WET.piece - 1e-6) { open.copyWithin(0, 8, 16); t.reach = 0; t.slot = count++; }
    }
    at.copy(p);
  }

  return {
    tracks: true,
    update(bike, dt) {
      if (!dt) return; // `ridden` stays as well, or a reset in a picture without time would go unseen
      now += dt;
      const { wheels, crashed, ragdoll, R } = bike;
      for (const t of trails) { const wheel = wheels[t.name]; lay(t, wheel.wet, wheel.t, () => !crashed && wheel.grounded && touch(wheel, R), wheels); }
      fallen.forEach((t, i) => {
        const body = i ? ragdoll : bike;
        if (crashed) { ahead.copy(i ? UP : ALONG).applyQuaternion(body.quat).y = 0; ahead.normalize(); }
        lay(t, crashed ? body.wet : 0, ahead, () => crashed && lies(body.pos), wheels);
      });
      ridden = bike.wheels;
    },
    draw() { if (now - last < WET.dry) draw(count, now); },
  };
}

/** The black marks. update(bike, dt) once per picture; draw() after everything solid, into the same picture. */
export function createSkids(gl, quality) {
  const COUNT = 4096 << min(quality.fine, 1), trails = [trail('front', 0.025, 0.065), trail('rear', 0.045, 0.08)];
  const pieces = new Float32Array(COUNT * SIZE), laid = new Uint8Array(COUNT), rubber = new Uint16Array(CELLS); // the ring once more, which of its pieces count, and how much rubber they leave in each cell
  let count = 0, ridden; // pieces so far; the wheels of the last picture, for a reset makes new ones
  const { send, draw } = ring(gl, COUNT, FS(quality));

  /** Adds a piece of the ring to the cells it covers; with sign -1 it takes it away again, with 0 it only looks. Returns how much room they had, 0 to 1. */
  function spread(i, sign) {
    const o = i * SIZE, x = pieces[o], z = pieces[o + 2], dx = pieces[o + 8] - x, dz = pieces[o + 10] - z, sx = pieces[o + 12], sz = pieces[o + 14];
    const along = hypot(dx, dz), across = 2 * hypot(sx, sz), n = ceil(along / CELL), m = ceil(across / CELL);
    const load = sign * ceil(LAYER * (0.1 + max(pieces[o + 3], pieces[o + 11])) * along * across / (n * m * CELL * CELL)); // pale marks count a little too, or there would be no end to them
    let room = 0;
    for (let j = 0; j < n * m; j++) {
      const u = (j % n + 0.5) / n, v = (floor(j / n) + 0.5) / m * 2 - 1;
      const cell = (floor((x + dx * u + sx * v) / CELL) * 73856093 ^ floor((z + dz * u + sz * v) / CELL) * 19349663) & CELLS - 1; // scattered: neighbours that share with others do so with others far from each other
      room += max(0, FULL - rubber[cell]);
      rubber[cell] += load;
    }
    return room / (n * m * FULL);
  }
  function take(t) { // a place in the ring, unless the last piece left its own
    if (t.slot >= 0 && count - t.slot < COUNT / 2) return;
    t.slot = count++;
    const i = (t.slot + ceil(COUNT / 10)) % COUNT; // begins to fade now, see VS, so it no longer counts
    if (laid[i]) { spread(i, -1); laid[i] = 0; }
  }
  function done(t) { // the piece stays, unless enough rubber lies there already: then the next one gets its place in the ring
    const i = t.slot % COUNT;
    pieces.set(t.open, i * SIZE);
    if (spread(i, 0) > BARE) { spread(i, 1); laid[i] = 1; t.slot = -1; }
  }
  function next(t) { // a new piece from the end of the last one
    done(t);
    t.open.copyWithin(0, 8, 16);
    t.last.copy(t.dir); t.reach = 0;
    take(t);
  }
  function stop(t) {
    if (!t.on) return;
    t.on = false;
    next(t);
    const { open } = t;
    settle(q.set(open[0], open[1], open[2]).addScaledVector(t.dir, 1.5 * t.long));
    open[8] = q.x; open[9] = q.y; open[10] = q.z; open[11] = 0;
    send(t);
    done(t);
  }

  function lay(t, { wheels, crashed, R }, dt) {
    const wheel = wheels[t.name], { open, at, dir, last } = t;
    if (crashed || !wheel.grounded || wheels !== ridden) { stop(t); t.touching = false; }
    if (crashed || !wheel.grounded) return;
    if (!touch(wheel, R)) { stop(t); t.touching = false; return; }
    if (!t.touching) { t.touching = true; at.copy(p); return; }
    const far = way.subVectors(p, at).length(), along = way.dot(wheel.t), aside = sqrt(max(0, far * far - along * along));
    const slid = smoothstep(wheel.slip, 0.02, 0.3) * min(1, wheel.N / 4) * (1 - wheel.wet) * hypot(wheel.speed * dt - along, aside) + (wheel.soil + 0.5 * wheel.turf) * min(1, wheel.N / 4) * 0.11 * far; // metres of rubbing; a wheel with little weight on it leaves little, a wet one nothing, and one that only rolls presses its track into dirt
    if (count - t.slot >= COUNT / 2) stop(t); // or others would overwrite its open piece
    if (!t.on) {
      if (slid < 0.05 * dt) { at.copy(p); return; }
      t.on = true; t.black = t.burnt = t.reach = 0;
      take(t);
      if (far > 0.01) dir.copy(way).divideScalar(far); else dir.copy(wheel.t);
      last.set(0, 0, 0);
      settle(q.copy(at).addScaledVector(dir, -0.3)); // a spinning tyre throws its rubber back
      open[0] = q.x; open[1] = q.y; open[2] = q.z; open[3] = 0; open[7] = t.path;
    } else if (!slid && far < 0.001) return;

    for (let left = far; ;) { // the same pieces, however far apart the pictures are
      const room = PIECE - t.reach, full = left >= room, step = full ? room : left, share = far ? step / far : 1;
      left -= step; t.reach += step; t.path += step;
      const keep = exp(-step / PATCH);
      t.black = min(1.2, t.black * keep + slid * share * (step > 1e-4 ? (1 - keep) / step : 1 / PATCH));
      t.burnt = t.burnt * keep; t.burnt += (1 - t.burnt) * min(1, slid * share / 30);
      settle(q.copy(p).lerp(at, far ? left / far : 0));
      way.set(q.x - open[0], q.y - open[1], q.z - open[2]);
      if (abs(way.dot(n)) > 0.06) { open[0] = q.x; open[1] = q.y; open[2] = q.z; last.set(0, 0, 0); } // down from the side of a pad
      else if (way.length() > 0.02) dir.copy(way).normalize();
      const straight = dir.dot(wheel.t);
      side.crossVectors(n, dir).setLength(hypot(t.wide * straight, t.long * sqrt(max(0, 1 - straight * straight))) * (1 + 1.2 * t.burnt)); // turned against its path, the patch sweeps wider
      if (last.dot(dir) < 0.3) { open[4] = side.x; open[5] = side.y; open[6] = side.z; } // the first piece, or a sharp turn back
      open[8] = q.x; open[9] = q.y; open[10] = q.z; open[11] = 0.78 * (1 - exp(-8 * t.black)) + 0.22 * t.burnt;
      open[12] = side.x; open[13] = side.y; open[14] = side.z; open[15] = t.path;
      send(t);
      if (!full) break;
      next(t);
    }
    at.copy(p);
    if (!slid && t.black < 0.01) { t.on = false; done(t); }
  }

  return {
    tracks: true,
    update(bike, dt) {
      if (!dt) return;
      for (const t of trails) lay(t, bike, dt);
      ridden = bike.wheels;
    },
    draw() { draw(count); },
  };
}
