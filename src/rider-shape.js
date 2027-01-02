// The rider's shapes, all of them.
import { addTrunk } from './rider-body.js';
import { shapeOf } from './livery.js';
import { addCross } from './rider-helmet.js';
import { addClosed, addOpen } from './rider-helmets.js';
import { addLimbs } from './rider-limbs.js';
import { PROFILES } from './quality.js';
export { THIGH, SHIN, UPPER_ARM, FOREARM } from './rider-skin.js';

/** The profile says how finely the leather is folded and what small parts there are. */
export function addRider(g, { fine } = PROFILES.fast) {
  g.fine = fine;
  addTrunk(g, fine);
  const helmet = shapeOf('helmet');
  if (helmet === 'cross') addCross(g, fine); else if (helmet === 'open') addOpen(g, fine); else addClosed(g, fine, helmet);
  addLimbs(g, fine);
}
