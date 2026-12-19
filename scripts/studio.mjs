// SPDX-License-Identifier: GPL-3.0-only
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=file=>readFile(path.join(root,'studio',file),'utf8');
async function bundle(entry,define={}){
  const result=await build({absWorkingDir:root,entryPoints:['studio/'+entry],bundle:true,
    platform:'browser',target:'es2022',format:'iife',write:false,minify:true,charset:'utf8',define});
  return result.outputFiles[0].text;
}
const worker=await bundle('worker.mjs');
const app=await bundle('standalone.mjs',{MR_EMBEDDED:'false',ANALYSIS_WORKER:JSON.stringify(worker)});
const css=await read('style.css');
const html=(await read('index.html')).replace('/* style */',()=>css)
  .replace('/* app */',()=>app.replace(/<\/script/gi,'<\\/script'));
const out=path.join(root,'dist','FlowLyrics-Studio.html');
await mkdir(path.dirname(out),{recursive:true});
await writeFile(out,html);
console.log('FlowLyrics Studio',Buffer.byteLength(html),'bytes',out);
