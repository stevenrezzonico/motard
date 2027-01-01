// The parts of the picture that take long to make: the textures, the mesh of the world and the mesh of what moves in it.
// At the start they come from kept.js, or helpers make them side by side, in shares of about the same size, while the page compiles its shaders; later the page makes them itself.
import { createBikeModel } from './bike.js';
import { Builder } from './builder.js';
import { addCones } from './cones.js';
import { ask, call, inbox } from './crew.js';
import { VERTEX_SIZE } from './gl.js';
import { keep, kept } from './kept.js';
import { LIVERY } from './livery.js';
import { DETAIL } from './look.js';
import { addPlayground } from './playground.js';
import { createLayers } from './textures.js';
import { createCones } from './world.js';

function shape(...parts) {
  const g = Builder();
  for (const add of parts) add(g);
  return g.mesh();
}
const NAMES = Object.keys(DETAIL), SHARES = 3; // of the layers
const JOBS = {
  world: ({ quality, from, to }) => shape((g) => addPlayground(g, quality, from, to)),
  movers: ({ quality, from, to, cones }) => shape((g) => createBikeModel().add(g, quality, from, to), (g) => cones && addCones(g, createCones())),
  layers: ({ share }) => createLayers(NAMES.filter((_, i) => i % SHARES === share)),
};
if (inbox) inbox.onmessage = ({ data: [[name, input], port] }) => {
  Object.assign(LIVERY, input.livery);
  const made = JOBS[name](input);
  port.postMessage(made, [made.vertices, made.indices?.buffer, made.owners?.buffer, made.data?.buffer].filter(Boolean));
};

/** Meshes as one: the same triangles in the same order as if one builder had made them all. */
function join(meshes) {
  const all = (size) => meshes.reduce((sum, mesh) => sum + size(mesh), 0), vertices = new Uint8Array(all((m) => m.vertices.byteLength)), indices = new Uint32Array(all((m) => m.indices.length)), owners = new Uint8Array(indices.length / 3), ends = [];
  let n = 0;
  for (const range of [(m) => [0, m.casters], (m) => [m.casters, m.solids], (m) => [m.solids, m.solids + m.cutCasters], (m) => [m.solids + m.cutCasters, m.indices.length]]) {
    let first = 0; // vertex of this mesh in the whole
    for (const mesh of meshes) {
      const [from, end] = range(mesh);
      if (mesh.owners) owners.set(mesh.owners.subarray(from / 3, end / 3), n / 3);
      for (let i = from; i < end; i++) indices[n++] = first + mesh.indices[i];
      first += mesh.vertices.byteLength / VERTEX_SIZE;
    }
    ends.push(n);
  }
  let at = 0;
  for (const mesh of meshes) { vertices.set(new Uint8Array(mesh.vertices), at); at += mesh.vertices.byteLength; }
  return { vertices: vertices.buffer, indices, casters: ends[0], solids: ends[1], cutCasters: ends[2] - ends[1], owners };
}

const kind = ({ fine, ao }) => `${fine} ${!!ao}`, dress = (bare) => JSON.stringify([LIVERY, !!bare]); // all that the meshes take from the profile, and the movers from the settings
const RIDER = 2; // among the parts of bike.js
const keyOf = { world: (parts) => parts.kind, movers: (parts) => `${parts.kind} ${parts.dress}`, detail: () => '' }, stored = {}; // what each part depends on besides the page and the map; the key of what is kept now
let wait = 0;
/** Keeps the parts for the next start, once nobody has changed them for a while. */
function save(parts) {
  clearTimeout(wait);
  wait = globalThis.indexedDB && setTimeout(async () => {
    const other = Object.keys(keyOf).filter((name) => stored[name] !== keyOf[name](parts));
    if (other.length) keep(await Promise.all(other.map(async (name) => ({ name, key: stored[name] = keyOf[name](parts), made: await parts[name] }))));
  }, 3000);
}
/** What createRenderer() needs for the first picture: { world, movers, detail }, as promises; what is made takes its promise's place. whole: a promise of them all. */
export function startParts(quality) {
  const order = (name, input) => { input = { quality, livery: LIVERY, ...input }; return ask([name, input], () => JOBS[name](input)); };
  const parts = { kind: kind(quality), dress: dress() }, make = {
    movers: () => Promise.all([order('movers', { from: 0, to: 2 }), order('movers', { from: 2, cones: true })]).then(join),
    world: () => Promise.all([order('world', { from: 0, to: 3 }), order('world', { from: 3, to: 6 }), order('world', { from: 6 })]).then(join),
    detail: () => Promise.all(Array.from({ length: SHARES }, (_, share) => order('layers', { share }))).then((shares) => {
      const { size } = shares[0], one = size * size * 4, data = new Uint8Array(one * NAMES.length);
      NAMES.forEach((_, i) => { const from = Math.floor(i / SHARES) * one; data.set(shares[i % SHARES].data.subarray(from, from + one), i * one); });
      return { size, layers: NAMES.length, data };
    }),
  };
  const all = Object.keys(make).map((name) => {
    const key = keyOf[name](parts), part = parts[name] = kept ? kept.then(({ [name]: old }) => (old?.key === key ? (stored[name] = key, old.made) : call().then(make[name]))) : make[name]();
    part.then((made) => { if (parts[name] === part) parts[name] = made; }); // unless newer ones came first
    return part;
  });
  parts.whole = Promise.all(all);
  parts.whole.then(() => save(parts));
  return parts;
}
/** Makes the meshes anew, here and now, if this profile or LIVERY wants others; returns whether the movers are new. bare: the bike without its rider. */
export function fitParts(parts, model, cones, quality, bare) {
  const other = parts.kind !== kind(quality), anew = other || parts.dress !== dress(bare);
  if (other) parts.world = JOBS.world({ quality });
  if (anew) parts.movers = shape((g) => { if (bare) { model.add(g, quality, 0, RIDER); model.add(g, quality, RIDER + 1); } else model.add(g, quality); }, (g) => addCones(g, cones));
  Object.assign(parts, { kind: kind(quality), dress: dress(bare) });
  if (anew && !bare) save(parts);
  return anew;
}
