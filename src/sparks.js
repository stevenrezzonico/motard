// Sparks where the rear fender drags on the ground, bits of steel that burn in the air, and the drops that a wheel, a wreck or its rider throws out of a puddle; in `photo` also the clods and the blades of grass that a sliding tyre tears out. Each is drawn as the streak it leaves while the shutter is open.
import { OPEN } from './blur.js';
import { BLOCKS, program } from './gl.js';
import { GRADE_GLSL } from './grade.js';
import { Vector3 } from './math.js';
import { wetness } from './detail/puddles.js';
import { rng } from './noise.js';
import { TAIL, WHEEL_RADIUS } from './physics.js';
import { contact } from './world.js';

const { abs, cos, exp, hypot, max, min, sin } = Math, TAU = 2 * Math.PI, ALONG = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0);
const FLOATS = 9; // what the shader gets of each
const SKIN = 0.005; // metres above a surface where they start and bounce
const HEAD = '#version 300 es\nprecision highp float;';

// The quad round a streak, on the screen: from where the spark is back to where it was when the shutter opened, seen from where the camera was then.
const VS = ({ photo }) => `${HEAD}${BLOCKS}
layout(location = 0) in vec4 aPlace; // position, heat 1 to 0
layout(location = 1) in vec4 aWay; // velocity, seconds of its life that the shutter saw
layout(location = 2) in float aThick; // metres; < 0: a drop of water, < -1: a clod of earth, < -2: a blade of grass
flat out vec3 vLight;
${photo ? 'flat out float vSolid;\n' : ''}flat out vec2 vSize; // length of the streak and half the width of its soft edge, pixels
out vec3 vAt; // pixels along the streak and across it, distance from the eye
void main() {
  vec4 now = uViewProj * vec4(aPlace.xyz, 1.), before = uViewProj * vec4(aPlace.xyz - aWay.xyz * aWay.w${photo ? ' + (aThick < -2. ? .035 * sin(aPlace.w * vec3(31, 43, 37) + aThick * 9e3) : vec3(0))' : ''}, 1.), last = uLastViewProj * vec4(aPlace.xyz, 1.);
  if (min(now.w, min(before.w, last.w)) < .15) { gl_Position = vec4(2, 2, 2, 1); return; }
  float heat = aPlace.w, k = float(gl_VertexID & 1), side = float(gl_VertexID & 2) - 1.;
  vec2 to = now.xy / now.w, from = before.xy / before.w - (to - last.xy / last.w) * (aWay.w / max(uRight.w, 1e-3)), way = (to - from) * uSize.xy * .5;
  float far = length(way), thick = ${photo ? '(aThick < 0. ? fract(-aThick) : aThick)' : 'abs(aThick)'} * uSize.y * .5 / length(uUp.xyz) / now.w, wide = max(thick, 1.2);
  way = far > .01 ? way / far : vec2(1, 0);
  // a streak shares out the light of the spark over its length, and one drawn wider than it is over its width
  vLight = vec3(1., ${photo ? '.15 + .6 * heat, .42' : '.62 * heat, .25'} * heat * heat * heat) * (heat * heat * 300. * thick / wide * thick / (thick + max(far, 3.)));
  if (aThick < 0.) vLight = (uFog.rgb * .5 + uSunColor.rgb * ${photo ? '(.02 + .5 * pow(max(dot(normalize(aPlace.xyz - uEye.xyz), uSun.xyz), 0.), 6.))) * (thick / wide * min(1., 4. * heat) * (.35 + .65 * 2. * thick / (2. * thick + far)))' : '.02) * (thick / wide * min(1., 3. * heat))'}; // it shows the sky, and the sun when that stands behind it
  vSize = vec2(far, wide);${photo ? `
  vSolid = 0.;
  if (aThick < -1.) {
    vLight = (aThick < -2. ? vec3(.1, .14, .035) : vec3(.16, .113, .072)) * (.6 + .8 * fract(aThick * 977.)) * (uSunColor.rgb * .22 + uFog.rgb * .35);
    vSolid = min(1., 5. * heat) * min(1., thick / wide * (aThick < -2. ? 1.5 : (thick * 2. + 1.) / (thick * 2. + far)));
  }` : ''}
  vec4 at = mix(before, now, k);
  vAt = vec3(k * far + (k * 2. - 1.) * wide, side * wide, at.w);
  gl_Position = vec4(from + (way * vAt.x + vec2(-way.y, way.x) * vAt.y) * uSize.zw * 2., at.z / at.w, 1.);
}`;
// vec4 shown(vec3 light, float dist): what to add to the picture for light that comes from dist metres along uAhead.
const SHOWN = ({ hdr, blur }) => `${HEAD}${BLOCKS}${hdr ? '' : GRADE_GLSL}${blur ? 'uniform highp sampler2D uDepth, uBlurred;' : ''}
vec4 shown(vec3 light, float dist) {
${blur ? `  vec2 uv = gl_FragCoord.xy * uSize.zw;
  light *= clamp((distanceOf(textureLod(uDepth, uv, 0.).r) / dist - 1.) * 50. + 1., 0., 1.); // the picture has no depth of its own any more
  light /= 1. - textureLod(uBlurred, uv, 0.).a; // that much of it shows, see lit() in blur.js
` : ''}  return vec4(${hdr ? 'light' : 'grade(light)'}, 1.);
}`;
const FS = ({ photo }) => `
flat in vec3 vLight; flat in vec2 vSize; in vec3 vAt;${photo ? ' flat in float vSolid;' : ''}
out vec4 color;
void main() {
  vec2 off = vec2(max(-vAt.x, vAt.x - vSize.x), vAt.y) / vSize.y;
  off.x = max(off.x, 0.);
  float soft = max(1. - dot(off, off), 0.);
  color = shown(vLight * (soft * soft * (.4 + .6 * clamp(vAt.x / max(vSize.x, 1.), 0., 1.))), vAt.z);${photo ? `
  if (vSolid > 0.) {
    vec2 uv = gl_FragCoord.xy * uSize.zw;
    vec4 smeared = textureLod(uBlurred, uv, 0.);
    off += .15 * sin(off.yx * 3. + vLight.xy * 90.); // no two have the same outline
    float body = 1. - dot(off, off), cover = vSolid * smoothstep(0., .35, body) * clamp((distanceOf(textureLod(uDepth, uv, 0.).r) / vAt.z - 1.) * 50. + 1., 0., 1.);
    color = vec4((vLight * (.9 + .5 * sin(off.x * 3. + off.y * 2. + vLight.z * 300.)) - smeared.rgb) * cover / (1. - smeared.a), cover); // it stands before the smear as well
  } else color.a = 0.;` : ''}
}`;

// Their light on the ground round the contact.
const REACH = 1.3; // metres
const GLOW_VS = `${HEAD}${BLOCKS}
uniform vec4 uSpot; // position, strength
uniform vec3 uFlat; // the normal of what the tail drags on
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * ${(REACH * 2).toFixed(2)} - ${REACH.toFixed(2)};
  vec3 u = normalize(cross(uFlat, vec3(0, 0, 1)));
  gl_Position = uViewProj * vec4(uSpot.xyz + u * vAt.x + cross(uFlat, u) * vAt.y, 1.);
}`;
const GLOW_FS = `
uniform vec4 uSpot;
in vec2 vAt; out vec4 color;
void main() {
  float far = dot(vAt, vAt), edge = max(1. - far * ${(1 / REACH ** 2).toFixed(4)}, 0.), k = .01 / (.01 + far), hot = 4e-4 / (4e-4 + far); // as from a small light 10 cm above the ground; and where the steel itself glows
  color = shown((vec3(1.5, .75, .24) * (k * sqrt(k) * edge * edge) + vec3(12., 7., 2.5) * hot * hot) * uSpot.w, 1. / gl_FragCoord.w);
}`;

export function createSparks(gl, quality) {
  const COUNT = quality.photo ? 4000 : 1000; // sparks and drops at most
  const rand = rng(5), some = (k) => (rand() * 2 - 1) * k, data = new Float32Array(COUNT * FLOATS), tip = new Vector3(), way = new Vector3(), under = Object.assign(new Vector3(), { d: 0 }); // under: the normal of the nearest surface, and how far it is
  const sparks = Array.from({ length: COUNT }, () => ({ p: new Vector3(), v: new Vector3(), age: 0, life: 0, burst: 0, free: 0, thick: 0, drop: false, solid: 0 }));
  const fallen = [0, 0]; // how far `plunge` of the wreck and of the rider had grown in the last picture
  let live = 0, owed = 0, wetted = 0, dug = 0, time = 0, glow = 0; // the live ones come first, in `sparks` and in `data`
  const spot = new Vector3(), flat = new Vector3(0, 1, 0);

  const streaks = program(gl, VS(quality), SHOWN(quality) + FS(quality)), light = program(gl, GLOW_VS, SHOWN(quality) + GLOW_FS);
  const none = gl.createVertexArray(), vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [4, 4, 1].forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(i, 1); });
  gl.bindVertexArray(null);

  function make(life, thick, drop = false) {
    const s = sparks[live < COUNT ? live++ : COUNT - 1];
    s.age = 0; s.life = life; s.thick = thick; s.burst = Infinity; s.free = 0; s.drop = drop; s.solid = 0;
    return s;
  }
  function fly(s, dt) {
    s.age += dt;
    s.v.multiplyScalar(1 - 1.5 * dt).y -= 9.8 * dt;
    s.p.addScaledVector(s.v, dt);
    if ((s.free -= s.v.length() * dt) < 0) { // since the last look it may have come to a surface: ground, ramp or wall
      const gap = contact(s.p.x, s.p.y, s.p.z, under).d - SKIN;
      if (gap < (s.drop ? 0 : -0.3)) s.life = 0; // inside of something, or back in the water
      else if (gap < 0) {
        s.p.addScaledVector(under, -gap);
        s.v.multiplyScalar(s.solid ? 0.5 : 0.7).addScaledVector(under, (s.solid ? -1.2 : -1.6) * min(s.v.dot(under), 0));
      }
      s.free = max(gap, 0);
    }
    if (s.age < s.burst) return;
    for (let i = 3 + rand() * 3 | 0; i--;) {
      const bit = make(0.2 + rand() * 0.1, s.thick * 0.7);
      bit.p.copy(s.p);
      bit.v.set(s.v.x + some(1.6), s.v.y + some(1.6), s.v.z + some(1.6));
    }
    s.life = 0;
  }

  /** For `photo`: water leaves in strings that break up, so the drops come in rows: some more beside `s`, each a little faster or slower. age: seconds since they left. */
  function string(s, many, age) {
    for (; many; many--) {
      const d = make(s.life * (0.6 + 0.6 * rand()), s.thick * (0.35 + 0.6 * rand() ** 2), true);
      d.p.copy(s.p); d.v.copy(s.v).multiplyScalar(1 + some(0.2)); d.v.x += some(0.3); d.v.y += some(0.3); d.v.z += some(0.3);
      fly(d, age * rand());
    }
  }
  /** One drop from the water under a wheel at v m/s: pressed out to both sides, or carried up by the rear tyre and thrown off behind it. */
  function splash(wheel, { vel, R }, v, rear, dt) {
    const { pos, n, t } = wheel, s = make(0.3 + 0.4 * rand(), 0.004 + 0.007 * rand() ** 2, true), up = 0.25 + 1.3 * rand(), aside = rand() < 0.5 ? -1 : 1;
    s.p.copy(pos).addScaledVector(R, some(0.05));
    if (rear && rand() < 0.55) {
      s.p.addScaledVector(n, -cos(up) * WHEEL_RADIUS).addScaledVector(t, -sin(up) * WHEEL_RADIUS);
      s.v.copy(vel).addScaledVector(t, -0.85 * cos(up) * wheel.speed).addScaledVector(n, 0.6 * sin(up) * abs(wheel.speed)).addScaledVector(R, some(0.08 * v));
    } else {
      s.p.addScaledVector(n, 0.02 - WHEEL_RADIUS);
      s.v.copy(vel).multiplyScalar(0.2 + 0.4 * rand()).addScaledVector(R, aside * v * (0.08 + 0.25 * rand())).addScaledVector(n, v * (0.05 + 0.2 * rand()));
    }
    const age = rand() * dt;
    s.p.addScaledVector(vel, -age);
    if (quality.photo) { s.thick *= 0.6; string(s, 6, age + 0.02); }
    fly(s, age);
  }

  /** Drops from the water in which a body lies, `half` metres long to either side of its middle along `axis`. hit: how hard it has just struck the water, m/s: that throws a crown of them. What it slides through it pushes up before it and out to both sides. */
  function plough({ pos, quat, vel, deep }, axis, half, hit, dt) {
    const v = hypot(vel.x, vel.z), fx = vel.x / (v || 1), fz = vel.z / (v || 1), up = min(6, 1.8 + 0.5 * hit), crown = min(300, 40 * hit);
    for (wetted += crown + deep * min(1, v / 7) ** 2 * 1500 * dt; wetted >= 1; wetted--) {
      way.copy(axis).applyQuaternion(quat).multiplyScalar(some(half)).add(pos);
      const struck = hit > 0, a = rand() * TAU, edge = struck ? 0.25 : 0, side = some(0.3), on = v * (0.3 + 0.8 * rand()), aside = v * (side + some(0.25)), out = up * (0.2 + 0.4 * rand());
      const x = way.x + cos(a) * edge + 0.25 * fx + side * fz, z = way.z + sin(a) * edge + 0.25 * fz - side * fx;
      if (wetness(x, z) < 0) continue; // this end of it lies on the shore
      const s = make(0.5 + 0.6 * rand(), 0.004 + 0.012 * rand() ** 2, true);
      s.p.set(x, 0.02, z);
      if (struck) s.v.set(cos(a) * out + 0.6 * vel.x, up * (0.3 + 0.7 * rand()), sin(a) * out + 0.6 * vel.z);
      else s.v.set(fx * on + fz * aside, v * (0.06 + 0.4 * rand() ** 1.5), fz * on - fx * aside);
      if (quality.photo) { s.thick *= 0.6; string(s, 3, dt + 0.02); }
      fly(s, rand() * dt);
    }
  }

  /** For `photo`: what the blocks of a tyre tear out of earth and grass. It flies the way the tyre slides over the ground, at some of its speed. */
  function dig(wheel, { vel, R }, dt) {
    const { pos, n, t, soil, turf } = wheel;
    way.copy(vel).addScaledVector(n, -vel.dot(n)).addScaledVector(t, -wheel.speed);
    const slides = way.length(), age = dt * rand();
    for (dug += (soil + turf) * min(1, wheel.N / 5) * (min(1, 0.1 * slides) * 700 + min(30, 2 * abs(wheel.speed))) * dt; dug >= 1; dug--) {
      const blade = rand() * (soil + turf) > soil && rand() < 0.7, s = make(0.5 + 0.7 * rand(), blade ? 0.0025 : 0.0015 + 0.0085 * rand() ** 4);
      s.solid = blade ? 2 : 1;
      s.p.copy(pos).addScaledVector(n, 0.01 - WHEEL_RADIUS).addScaledVector(R, some(0.07));
      s.v.copy(way).multiplyScalar(0.15 + 0.55 * rand()).addScaledVector(n, (0.5 + 0.35 * slides) * rand() ** 1.5 + 0.03 * abs(wheel.speed) * rand()).addScaledVector(R, some(0.4 + 0.12 * slides));
      if (blade) s.v.multiplyScalar(0.6);
      s.p.addScaledVector(vel, -age);
      fly(s, age);
    }
  }

  function draw() {
    if (!live) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, quality.hdr ? gl.ONE : gl.ONE_MINUS_SRC_COLOR); gl.depthMask(false); // the second for colours that are graded already: near enough to a sum of light
    if (glow > 0.01) {
      light.use();
      gl.uniform4f(light.at.uSpot, spot.x, spot.y, spot.z, glow);
      gl.uniform3f(light.at.uFlat, flat.x, flat.y, flat.z);
      gl.bindVertexArray(none);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    streaks.use();
    if (quality.photo) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, live * FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, live);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  return {
    update(bike, dt) {
      const { pos, vel, U, F } = bike;
      for (let i = live; i--;) { // from the end: there the new bits come in, and one of the last fills a gap
        const s = sparks[i];
        fly(s, dt);
        if (s.age >= s.life) { sparks[i] = sparks[--live]; sparks[live] = s; }
      }
      time += dt;
      glow *= exp(-25 * dt);
      if (!bike.scrape) owed = 0;
      else {
        tip.copy(pos).addScaledVector(U, TAIL.y).addScaledVector(F, TAIL.z);
        contact(tip.x, tip.y, tip.z, under);
        tip.addScaledVector(flat.copy(under), SKIN - under.d);
        spot.copy(tip).addScaledVector(flat, 0.01);
        way.copy(vel).addScaledVector(flat, -vel.dot(flat)); // along the surface
        const speed = way.length(), out = 0.3 + 0.12 * speed, rub = min(1, speed / 9) ** 2 * (0.6 + 0.4 * sin(time * 71) * sin(time * 47)); // the tail chatters over the stones
        glow = max(rub, glow);
        owed += rub * 2600 * dt;
        for (; owed >= 1; owed--) { // they leave slower than the bike, so they trail behind it
          const big = rand() ** 3, life = 0.2 + (0.3 * rand() + 0.7 * big) * 0.7, s = make(life, 0.0009 + 0.0018 * big), carry = 0.6 * rand();
          if (rand() < 0.12) s.burst = life * (0.2 + 0.4 * rand());
          s.p.set(tip.x + some(0.025), tip.y, tip.z + some(0.025));
          s.v.set(some(out), 0, 0).addScaledVector(flat, 0.2 + rand() ** 2 * 0.4 * speed).addScaledVector(way, carry); s.v.z += some(out);
          const age = rand() * dt; // made at any moment since the last picture
          s.p.addScaledVector(way, -age);
          fly(s, age);
        }
      }
      [bike, bike.ragdoll].forEach((body, i) => {
        const plunge = body?.plunge ?? 0, hit = max(0, plunge - fallen[i]);
        fallen[i] = plunge; // `deep` may be 0 again: it bounces off within the same picture
        if (bike.crashed && (hit || body.deep)) plough(body, i ? UP : ALONG, i ? 0.45 : 0.9, hit, dt);
      });
      if (!bike.crashed) for (const [name, wheel] of Object.entries(bike.wheels)) if (wheel.deep) {
        const speed = max(abs(wheel.speed), vel.length());
        for (wetted += wheel.deep * min(1, speed / 12) ** 2 * 900 * dt; wetted >= 1; wetted--) splash(wheel, bike, speed, name === 'rear', dt);
      } else if (quality.photo && wheel.soil + wheel.turf > 0.1) dig(wheel, bike, dt);
      for (let i = 0; i < live; i++) {
        const { p, v, age, life, thick, drop, solid } = sparks[i], o = i * FLOATS, heat = max(0, 1 - age / life);
        data[o] = p.x; data[o + 1] = p.y; data[o + 2] = p.z; data[o + 3] = heat;
        data[o + 4] = v.x; data[o + 5] = v.y; data[o + 6] = v.z; data[o + 7] = min(age, quality.photo && drop ? OPEN * 0.4 : OPEN); data[o + 8] = solid ? -solid - thick : drop ? -thick : thick;
      }
    },
    /** Adds their light to the picture: after the motion blur if there is one, because it would smear the streaks once more, with the ground behind them. */
    draw() { if (!quality.blur) draw(); },
    late() { if (quality.blur) draw(); },
  };
}
