import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = new URL('.', import.meta.url);
const source = new URL('../../engine/pkg/flashcraft_cad_engine_bg.wasm',here);
const bytes = gzipSync(await readFile(source), {level: 6});
const size = 7 * 1024 * 1024;
const chunks = [];
const folder = new URL('engine/',here);
await mkdir(folder,{recursive:true});
for(let offset=0; offset<bytes.length; offset+=size){
  const part=bytes.subarray(offset,offset+size);
  const name=createHash('sha256').update(part).digest('hex').slice(0,16)+'.bin';
  await writeFile(new URL(name,folder),part);
  chunks.push(name);
}
await writeFile(new URL('chunks.json',folder),JSON.stringify(chunks));
const outDir=fileURLToPath(new URL('app/',here));
await build({configFile:fileURLToPath(new URL('../../vite.config.mjs',here)),mode:'lab',build:{outDir}});
// Older wasm-bindgen glue emits an unused default URL even with an explicit module.
const { readdir, unlink } = await import('node:fs/promises');
for(const file of await readdir(outDir+'/assets')) {
  if(file.endsWith('.wasm') || file.startsWith('SOLIDCRAFT_VERSION-')) await unlink(outDir+'/assets/'+file);
}
const page=outDir+'/index.html';
await writeFile(page,(await readFile(page,'utf8')).replace('</head>', '<link rel="stylesheet" href="../lab.css"></head>')
  .replace('Cargando el motor CAD…','Abriendo FlashCraft · 40 MB…'));
