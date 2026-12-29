// Bundles src/ into one self-contained index.html that runs from file://.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const { outputFiles: [bundle] } = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false });
const code = bundle.text.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--'); // neither may end or comment out the inline script
const page = await readFile('src/template.html', 'utf8');
const html = page.split('<!--GAME-->').join(code); // not replace(): the bundle contains `$&`
await writeFile('index.html', html);
console.log(`index.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
