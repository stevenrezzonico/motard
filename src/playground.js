// The world that never moves, one part after the other. Each part has a file of its own.
import { addAirfield } from './airfield-look.js';
import { BONE } from './bones.js';
import { addBarriers } from './barriers.js';
import { addBuildings } from './buildings.js';
import { addContainers } from './containers.js';
import { addGround } from './ground.js';
import { addHorizon } from './horizon.js';
import { addLogs } from './logs.js';
import { addPark } from './park-look.js';
import { addRamps } from './ramps.js';
import { addStands } from './stands.js';
import { addTrees } from './trees.js';

const PARTS = [addGround, addHorizon, addBuildings, addTrees, addStands, addRamps, addPark, addLogs, addBarriers, addContainers, addAirfield];

/** quality: a row of quality.js; its `fine` says how much small stuff is worth building. from, to: only these parts. */
export function addPlayground(g, quality, from = 0, to = PARTS.length) {
  for (const add of PARTS.slice(from, to)) add(g.bone(BONE.world).casts(false).shade(1), quality);
}
