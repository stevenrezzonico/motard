import test from 'node:test';
import assert from 'node:assert/strict';
import { createContext, runInContext } from 'node:vm';

test('a job whose helper dies without a word is done by the page, once, and one that was answered is not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const jobs = [], map = '{ "name": "a \\"park\\"\u2028" }', { createObjectURL } = URL; let blob;
  globalThis.motardMap = map; t.mock.method(URL, 'createObjectURL', (b) => createObjectURL(blob = b));
  Object.assign(globalThis, {
    document: { currentScript: { textContent: 'got = globalThis.motardMap' } },
    Worker: class { constructor() { setImmediate(() => this.onmessage({ ports: [{ postMessage: (what) => jobs.push(what) }] })); } addEventListener() {} terminate() {} },
  });
  const { ask, up } = await import('../src/crew.js'), did = [];
  await up;
  const helper = createContext({}); runInContext(await blob.text(), helper);
  assert.equal(helper.got, map, 'a helper builds the same map as the page');
  const silent = ask('one', () => { did.push('one'); return 'by the page'; }), good = ask('two', () => did.push('two'));
  jobs[1][1].postMessage('by the helper');
  assert.equal(await good, 'by the helper');
  t.mock.timers.tick(5000); t.mock.timers.tick(500);
  assert.equal(await silent, 'by the page');
  assert.deepEqual(did, ['one']);
  for (const [, port] of jobs) port.close(); // or the test never ends
});
