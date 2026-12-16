// SPDX-License-Identifier: GPL-3.0-only
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = new URL('../flowlyrics.js', import.meta.url);
// The same classic script runs in MR, Web Workers and the Node tests.
// Keep the entry local and load the media encoder only during export.
const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/entry.mjs'],
  platform: 'browser',
  target: 'es2022',
  charset: 'utf8',
  bundle: true,
  format: 'iife',
  globalName: 'flowLyricsEntry',
  external: ['./flowlyrics-media.js'],
  write: false,
  minify: true,
  metafile: true,
  banner: {js: '// SPDX-License-Identifier: GPL-3.0-only\n// FlowLyrics for Mineradio 2.2.0. Generated from src/ by npm run build.\n(()=>{'},
  footer: {js: 'flowLyricsEntry.start(typeof module==="object" ? module : null);})();'},
});

const visited = new Set();
function visit(id, chain = []) {
  if (chain.includes(id)) throw Error('Circular import: ' + [...chain, id].join(' -> '));
  if (visited.has(id)) return;
  visited.add(id);
  for (const dep of result.metafile.inputs[id].imports) {
    if (!dep.external) visit(dep.path, [...chain, id]);
  }
}
visit('src/entry.mjs');
const bundle = result.outputFiles[0].text;
if (process.argv.includes('--check')) {
  const current = await readFile(output, 'utf8');
  if (current.replaceAll('\r\n', '\n') !== bundle) throw Error('Stale flowlyrics.js. Run npm run build.');
} else {
  await writeFile(output, bundle);
}
console.log('FlowLyrics:', visited.size, 'modules,', Buffer.byteLength(bundle), 'bytes');
