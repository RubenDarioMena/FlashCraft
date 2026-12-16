// The SolidCraft engine runs here, off the UI thread: a 100 MB module and 100-500 ms rebuilds must
// never freeze touch input. One request at a time; the client queues and numbers them.
import init, { CadEngine } from '../../engine/pkg/flashcraft_cad_engine.js';
import wasmUrl from '#cad-engine-wasm?url';

let engine;

// Commands that only read the design: no snapshot is sent back after them.
const READ_ONLY = /^(inspect|model|engine|expr)\.|^(document\.inspect|parameters\.list|parameters\.users|parameters\.graph|timeline\.inspect|timeline\.dependents|selection\.get|doc\.info|edit\.checkpoint|sketch\.inspect|sketch\.glyphs|sketch\.solve|sketch\.snap)$/;

const ready = (async () => {
  const started = performance.now();
  let module = wasmUrl;
  if (import.meta.env.MODE === 'lab') {
    const base = new URL('../../engine/', self.location.href);
    const paths = await (await fetch(new URL('chunks.json', base))).json();
    const parts = await Promise.all(paths.map(async path => {
      const response = await fetch(new URL(path, base));
      if (!response.ok) throw new Error('CAD: HTTP ' + response.status);
      return response.arrayBuffer();
    }));
    const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'));
    module = await WebAssembly.compileStreaming(new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }));
  } else if (wasmUrl.endsWith('.gz')) {
    const response = await fetch(wasmUrl);
    if (!response.ok || !response.body) throw new Error(`WASM: HTTP ${response.status}`);
    const bytes = response.body.pipeThrough(new DecompressionStream('gzip'));
    module = await WebAssembly.compileStreaming(new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } }));
  }
  await init({ module_or_path: module });
  const compiled = performance.now();
  engine = new CadEngine();
  postMessage({ type: 'ready', compileMs: compiled - started, startMs: performance.now() - compiled });
})().catch(error => {
  postMessage({ type: 'fatal', error: String(error?.message ?? error) });
  throw error;
});

function execute(id, params = {}) {
  return JSON.parse(engine.execute(id, JSON.stringify(params)));
}

// Everything a UI needs after an edit: the design's state and the display meshes. The mesh
// buffers are transferred, not copied.
function snapshot() {
  const started = performance.now();
  const state = execute('document.inspect', { timeline: 'summary', bodies: 'names' });
  const meshes = Array.from(engine.displayMeshes());
  const transfer = [];
  for (const mesh of meshes) transfer.push(mesh.positions.buffer, mesh.normals.buffer, mesh.indices.buffer);
  return { value: { state, meshes, snapshotMs: performance.now() - started }, transfer };
}

// The first mobile WASM distribution predates executeEdit. Keep the undo boundaries
// of compound previews in sync with the engine's own checkpoints on that build.
let groups = [], depth = 0;
const savedGroups = new Map();
function legacyEdit(steps) {
  const { checkpoint } = execute('edit.checkpoint');
  try {
    const results = steps.map(([id, params]) => execute(id, params));
    execute('edit.restore_checkpoint', { checkpoint, forget: true });
    return results;
  } catch (error) {
    execute('edit.restore_checkpoint', { checkpoint });
    throw error;
  }
}
function trackHistory(method, [id, params], value) {
  if (method === 'reset' || method === 'load') { groups = []; savedGroups.clear(); }
  const next = value.state?.undo ?? depth;
  if (id === 'edit.checkpoint') savedGroups.set(value.result.checkpoint, groups.slice());
  else if (id === 'edit.restore_checkpoint') {
    if (!params.forget) groups = savedGroups.get(params.checkpoint)?.slice() ?? [];
    if (!params.keep) savedGroups.delete(params.checkpoint);
  } else if (next > depth && method !== 'redo') {
    groups = groups.filter(g => g.end <= depth);
    if (method === 'edit') groups.push({ start: depth, end: next });
  }
  depth = next;
}
function historyStep(back) {
  const group = groups.find(g => (back ? g.end : g.start) === depth);
  const count = group ? group.end - group.start : 1;
  for (let i = 0; i < count; i++) back ? engine.undo() : engine.redo();
  return snapshot();
}
const handlers = {
  run(id, params) {
    const started = performance.now();
    const result = execute(id, params);
    const ms = performance.now() - started;
    if (READ_ONLY.test(id)) return { value: { result, ms } };
    const shot = snapshot();
    return { value: { result, ms, ...shot.value }, transfer: shot.transfer };
  },
  // Several commands as one step for the UI (one snapshot at the end). Stops at the first error
  // and reports how many ran, so the caller can undo them.
  batch(steps) {
    const results = [];
    for (const [id, params] of steps) {
      try { results.push(execute(id, params)); }
      // The engine throws plain strings; wrap them so the count can travel with the message.
      catch (error) { throw Object.assign(new Error(String(error?.message ?? error)), { ran: results.length }); }
    }
    const shot = snapshot();
    return { value: { results, ...shot.value }, transfer: shot.transfer };
  },
  edit(steps) {
    const results = engine.executeEdit ? JSON.parse(engine.executeEdit(JSON.stringify(steps))) : legacyEdit(steps);
    const shot = snapshot();
    return { value: { results, ...shot.value }, transfer: shot.transfer };
  },
  undo() { return historyStep(true); },
  redo() { return historyStep(false); },
  snapshot,
  listCommands(filter) { return { value: JSON.parse(engine.listCommands(filter)) }; },
  exportBytes(format, bodies) {
    const bytes = engine.exportBytes(format, bodies);
    return { value: bytes, transfer: [bytes.buffer] };
  },
  save() { return { value: engine.saveDesign() }; },
  load(json) { engine.loadDesign(json); return snapshot(); },
  reset() { engine = new CadEngine(); return snapshot(); },
};

onmessage = async ({ data }) => {
  const { id, method, args = [] } = data;
  try {
    await ready;
    const handler = handlers[method];
    if (!handler) throw new Error(`unknown method ${method}`);
    const { value, transfer = [] } = handler(...args);
    if (!engine.executeEdit) trackHistory(method, args, value);
    postMessage({ id, ok: true, value }, transfer);
  } catch (error) {
    postMessage({ id, ok: false, error: String(error?.message ?? error), ran: error?.ran });
  }
};
