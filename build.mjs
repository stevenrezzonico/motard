// Bundles src/ into one self-contained index.html that runs from file://.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const { outputFiles: [bundle] } = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false });
const lean = bundle.text.replace(/[ \t]*\/\/ [^\n`"$]*(?=\n)/g, '').replace(/\n +/g, '\n'); // the comments and the indents of the shaders: the lines stay, for the numbers in their errors
const code = lean.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '<\\!--'); // neither may end or comment out the inline script
const version = JSON.parse(await readFile('package.json', 'utf8')).version.replace(/\.0$/, ''); // its second number goes up with every published change
const page = (await readFile('src/template.html', 'utf8')).replace('<!--VERSION-->', version);
const html = page.split('<!--GAME-->').join(code); // not replace(): the bundle contains `$&`
await writeFile('index.html', html);
console.log(`index.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
