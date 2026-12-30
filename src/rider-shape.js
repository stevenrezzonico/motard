// The rider's shapes, all of them.
import { addTrunk } from './rider-body.js';
import { addHelmet } from './rider-helmet.js';
import { addLimbs } from './rider-limbs.js';
import { PROFILES } from './quality.js';
export { THIGH, SHIN, UPPER_ARM, FOREARM } from './rider-limbs.js';

/** The profile says how finely the leather is folded and what small parts there are. */
export function addRider(g, { fine } = PROFILES.fast) {
  addTrunk(g, fine);
  addHelmet(g, fine);
  addLimbs(g, fine);
}
