// The rider's shapes, all of them.
import { addTrunk } from './rider-body.js';
import { addHelmet } from './rider-helmet.js';
import { addLimbs } from './rider-limbs.js';
export { THIGH, SHIN, UPPER_ARM, FOREARM } from './rider-limbs.js';

export function addRider(g) {
  addTrunk(g);
  addHelmet(g);
  addLimbs(g);
}
