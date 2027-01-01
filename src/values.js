// The inputs and the state of the bike as text, for a switch in the settings: a recording of the game then tells what happened in it.
import { SUSPENSION_TRAVEL } from './physics.js';

const DEG = 180 / Math.PI, { abs, acos, atan2, max, min, round } = Math;
const num = (v, digits = 2, wide = 6) => v.toFixed(digits).replace(/^-(0\.?0*)$/, '$1').padStart(wide); // never "-0.00"
/** A value as a bar of twelve: from its middle for -1 to 1, from its left end for 0 to 1. */
function bar(v, both) {
  const n = 12, from = both ? n / 2 : 0, to = from + round(max(-1, min(1, v)) * (n - from));
  return Array.from({ length: n }, (_, i) => (i >= min(from, to) && i < max(from, to) ? '█' : '·')).join('');
}
const input = (name, v, both) => `${name.padEnd(12)}${num(v)}  ${bar(v, both)}`;

function wheel(name, { grounded, n, soil, turf, wet, compression, N, slip }) {
  if (!grounded) return [`${name.padEnd(7)}in the air`, ''];
  return [`${name.padEnd(7)}${soil > 0.5 ? 'dirt' : turf > 0.5 ? 'grass' : 'hard'}${wet > 0.1 ? ', wet' : ''}, slope ${round(acos(min(1, abs(n.y))) * DEG)}°`, `${' '.repeat(7)}spring ${num(compression / SUSPENSION_TRAVEL * 100, 0, 3)} %  load ${num(N / 9.81, 1, 4)} g  slip ${num(slip, 2, 4)}`];
}

/** controls: what the physics was given in this step. place: the name of the map; picture: the graphics in use. Returns lines of text. */
export function readout(bike, controls, { time, dt, place, picture, landing }) {
  const { pos, vel, w, F, U, R, wheels: { front, rear }, risk } = bike, rate = (axis) => num(w.dot(axis) * DEG, 0, 5), heading = (atan2(F.x, F.z) * DEG + 360) % 360;
  return [
    `INPUT       ${controls.connected ? 'controller found' : 'no controller'}`,
    input('steer', controls.steer, true), input('body ahead', controls.weight, true), input('body right', controls.sway, true),
    input('gas', controls.throttle), input('front brake', controls.frontBrake), input('rear brake', controls.rearBrake), input('clutch', controls.clutch),
    '',
    `BIKE        ${bike.crashed ? `FALL: ${bike.crashed}` : !bike.grounded ? 'in the air' : bike.scrape ? 'tail on the ground' : bike.wheelie ? 'wheelie' : bike.stoppie ? 'stoppie' : 'riding'}`,
    `speed  ${num(vel.length() * 3.6, 1)} km/h  up ${num(vel.y, 1, 5)} m/s`,
    `gear   ${String(bike.gear).padStart(6)}       rpm ${num(bike.rpm * 100, 0, 4)} %`,
    `pitch  ${num(bike.pitch * DEG, 0)}°  turns ${rate(R)} °/s`,
    `lean   ${num(bike.lean * DEG, 0)}°  turns ${rate(F)} °/s`,
    `slide  ${num(bike.slide * DEG, 0)}°  yaw   ${num(-w.dot(U) * DEG, 0, 5)} °/s`,
    `body   ahead ${num(bike.rider, 2, 5)}  right ${num(bike.sway, 2, 5)}`,
    `loose  rear  ${num(bike.loose, 2, 5)}  front ${num(bike.tuck, 2, 5)}`,
    `risk   side ${num(risk.tip, 1, 4)} loop ${num(risk.loop, 1, 3)} bars ${num(risk.bars, 1, 3)} slide ${num(risk.slide, 1, 3)}`,
    ...wheel('front', front), ...wheel('rear', rear),
    `air    ${num(bike.airTime, 2)} s${landing ? `  last landing ${num(landing.impact, 1, 0)} m/s after ${num(landing.airTime, 1, 0)} s` : ''}`,
    '',
    place,
    `x ${num(pos.x, 1, 0)}  y ${num(pos.y, 1, 0)}  z ${num(pos.z, 1, 0)}  heading ${round(heading) % 360}°`,
    `time ${num(time, 1, 0)} s  ${num(1 / dt, 0, 3)} pictures/s  ${picture}`,
  ].join('\n');
}
