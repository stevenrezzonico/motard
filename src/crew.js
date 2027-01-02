// Helpers on other processor cores: each runs the page's own script once more, in which main.js starts no game and parts.js waits for jobs.
// The first import of main.js: while the page's own thread is busy no helper can start, so they are called before anything else, and the game waits until they are up. Not when the last start left everything they would make.
import { script, there } from './kept.js'; // without the script the page does everything itself
import { evening, own } from './stored.js';

const helpers = [], crew = []; // all that were called; [helper, port] of those that are up. What is posted to a helper itself waits until the page's thread has nothing to do; a port of its own does not.
let turn = 0, open = 0;

/** In a helper: where the jobs come in, as [job, port for the answer]. */
export let inbox;
if (globalThis.WorkerGlobalScope) {
  const { port1, port2 } = new MessageChannel();
  inbox = port1;
  postMessage(0, [port2]);
}

let called;
/** Calls the helpers, once. The promise is kept when they are up, at the latest after a third of a second. */
export function call() {
  if (called) return called;
  const all = [];
  if (script) try {
    const url = URL.createObjectURL(new Blob([`globalThis.motardEvening = ${evening};`, own === null ? '' : `globalThis.motardMap = ${JSON.stringify(own)};`, script]));
    for (let n = Math.min(8, Math.max(1, navigator.hardwareConcurrency - 1)); n--;) {
      const helper = new Worker(url);
      helpers.push(helper);
      all.push(new Promise((next) => { helper.onmessage = ({ ports }) => { crew.push([helper, ports[0]]); next(); }; helper.onerror = next; }));
    }
  } catch { /* a browser that allows none */ }
  return called = Promise.race([Promise.all(all), new Promise((late) => setTimeout(late, 333))]);
}
/** When the game may start. */
export const up = there ? Promise.resolve() : call();

/** Gives a helper a job; returns a promise of the answer, what self() returns. When no helper can do it, self() does. After the last answer all helpers go. */
export const ask = (job, self) => new Promise((done) => {
  open++;
  let end = (answer) => { end = () => {}; done(answer()); if (!--open) { crew.length = 0; for (const helper of helpers.splice(0)) helper.terminate(); } };
  if (!crew.length) return end(self);
  const [helper, port] = crew[turn++ % crew.length], { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }) => end(() => data);
  helper.addEventListener('error', (e) => { e.preventDefault(); end(self); });
  setTimeout(() => setTimeout(() => end(self), 500), 5000); // for a helper that died without a word; the second wait lets the answers in that came while the page's thread was busy
  port.postMessage([job, port2], [port2]);
});
