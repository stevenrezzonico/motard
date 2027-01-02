import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('index.html is one self-contained page', () => {
  const page = html.slice(0, html.indexOf('<script>'));
  assert.equal(html.match(/<\/script/gi).length, 1, 'nothing in the bundle may close the script early');
  assert.doesNotMatch(html, /<script[^>]+src=|<img|@import|url\(\s*["']?http/i);
  assert.deepEqual([...page.matchAll(/(?:href|src)="([^"]*)"/g)].map((m) => m[1]), ['data:,']);
});

test('the pause menu names the version of package.json', () => {
  const [one, two] = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version.split('.');
  assert.ok(html.slice(html.indexOf('id="paused"'), html.indexOf('id="settings"')).includes(`<p>Version ${one}.${two}</p>`));
});

test('the inlined bundle still parses', () => {
  new Script(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')));
});

test('a helper can run it: nothing at the top of a module needs the page', () => { // else the helpers of crew.js die, and the start takes twice as long without a word
  const said = [], code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  runInNewContext(code, { WorkerGlobalScope: 1, MessageChannel: class { port1 = {}; port2 = {}; }, setTimeout() {}, postMessage: (...what) => said.push(what) });
  assert.equal(said.length, 1);
});

test('it stays small, draws with plain WebGL 2 and says so when it cannot', () => {
  assert.ok(Buffer.byteLength(html) < 640 * 1024, `index.html is ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
  assert.doesNotMatch(html, /THREE/);
  assert.match(html, /getContext\(["'`]webgl2/);
  for (const text of ['The game could not start: ', 'the browser offers no WebGL 2']) assert.ok(html.includes(text), text);
});
