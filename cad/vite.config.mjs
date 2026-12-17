import { fileURLToPath } from 'node:url';
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

// 7c ships a complete worker and compressed SolidCraft parts. Prefer a freshly
// generated engine when present. Preserve the worker's ../../engine/ URL.
const snapshot = join(root, 'designs/mobile-archive-01');
const worker = 'app/assets/engine.worker-Cs593Y6g.js';
const prebuilt = !existsSync(join(root,'engine/pkg/flashcraft_cad_engine_bg.wasm'));
function mobileAssets(mode) {
  return {
    name: 'flashcraft-mobile-engine',
    writeBundle({dir}) {
      if (mode === 'lab') return;
      cpSync(join(snapshot,'licenses'), join(dir,'licenses'), {recursive:true});
      if (!prebuilt) return;
      const engine = join(snapshot,'engine');
      for (const file of JSON.parse(readFileSync(join(engine,'chunks.json'),'utf8'))) {
        const digest = createHash('sha256').update(readFileSync(join(engine,file))).digest('hex');
        if (file !== digest.slice(0,16)+'.bin') throw Error('Fragmento del motor inválido '+file);
      }
      cpSync(engine, join(dir,'engine'), {recursive:true});
      mkdirSync(join(dir,'app/assets'), {recursive:true});
      cpSync(join(snapshot,worker), join(dir,worker));
    },
  };
}

// The CAD editor: relative paths so the same build works on the web and inside the Android app.
export default defineConfig(({ mode }) => ({
  root,
  base: './',
  plugins: [mobileAssets(mode)],
  define: { __CAD_BUNDLED_WORKER__: JSON.stringify(worker) },
  cacheDir: fileURLToPath(new URL('../node_modules/.vite-cad', import.meta.url)),
  resolve: {
    alias: {
      '#cad-worker': prebuilt && mode !== 'lab'
        ? join(root,'src/core/bundled-worker.js')
        : join(root,'src/core/engine.worker.js')+'?worker&url',
      '#cad-engine-wasm?url': fileURLToPath(new URL(mode === 'lab' ? './engine/pkg/SOLIDCRAFT_VERSION' : `./engine/pkg/flashcraft_cad_engine_bg.wasm${mode === 'portal' ? '.gz' : ''}`, import.meta.url)) + '?url',
    },
  },
  worker: { format: 'es' },
  server: { host: '0.0.0.0', port: 4190, strictPort: true },
  preview: { host: '0.0.0.0', port: 4191, strictPort: true },
  build: {
    outDir: fileURLToPath(new URL('../dist/cad', import.meta.url)),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 0,
  },
}));
