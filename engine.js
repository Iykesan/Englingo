// Speech -> sound probabilities. Runs in a worker so that the page stays responsive.
importScripts('ort.wasm.min.js');
let ses, cfg;
const here = new URL('.', self.location.href).href;
// Writes one part of the model straight into buf, so that no second copy is held. Phones run out of memory otherwise.
async function part(url, buf, at, end, on) {
  let cache; try { cache = await caches.open('speech-model'); } catch {}
  for (let go = 0; ; go++) {
    let o = at;
    try {
      const hit = go ? null : await cache?.match(url).catch(() => null), r = hit || await fetch(url); if (!r.ok) throw Error('Model file ' + r.status);
      const rd = r.body.getReader();
      for (;;) { const {done, value} = await rd.read(); if (done) break; buf.set(value, o); o += value.length; on(o); }
      const want = Math.min(PART, end - at); if (o - at !== want) { await cache?.delete(url).catch(() => {}); throw Error('A part of the speech model was cut off'); }
      if (!hit) try { await cache?.put(url, new Response(buf.subarray(at, o))); } catch {}
      return o;
    } catch (e) { if (go === 3) throw e; await new Promise(ok => setTimeout(ok, 1500 * (go + 1))); } // a phone often loses its connection for a moment
  }
}
const PART = 25000000;
async function load() {
  cfg = await (await fetch(here + 'model/config.json')).json();
  // A few more steps for the model, which also give the average voice for the accent guess. ONNX files can be joined end to end, so the big parts stay as they are.
  let extra = new Uint8Array(0); if (cfg.accent) try { const r = await fetch(here + 'model/' + cfg.accent); if (r.ok) extra = new Uint8Array(await r.arrayBuffer()); } catch {}
  let buf = new Uint8Array(cfg.size + extra.length), o = 0; buf.set(extra, cfg.size);
  for (const p of cfg.parts) o = await part(here + 'model/' + p, buf, o, cfg.size, got => postMessage({type: 'progress', got, size: cfg.size}));
  if (o !== cfg.size) throw Error('The speech model did not download fully');
  postMessage({type: 'starting'});
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = here;
  ses = await ort.InferenceSession.create(buf, {executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false}); buf = null;
  postMessage({type: 'ready', map: cfg.map, stride: cfg.stride});
}
onmessage = async e => {
  const {id, pcm} = e.data;
  try {
    let m = 0, v = 0; for (const x of pcm) m += x; m /= pcm.length; for (const x of pcm) v += (x - m) ** 2;
    const s = Math.sqrt(v / pcm.length + 1e-7), x = pcm.map(y => (y - m) / s);
    const out = await ses.run({[ses.inputNames[0]]: new ort.Tensor('float32', x, [1, x.length])}), t = out[ses.outputNames[0]];
    postMessage({type: 'result', id, logits: t.data, T: t.dims[1], V: t.dims[2], voice: out.voice?.data});
  } catch (err) { postMessage({type: 'fail', id, message: String(err?.message || err)}); }
};
load().catch(err => postMessage({type: 'dead', message: String(err?.message || err)}));
