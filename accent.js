// Guesses the accent of a speaker. The speech model already turns the voice into numbers to hear the sounds;
// this only averages those numbers and weighs them, so nothing leaves the browser. accent.json is made by training on open recordings.
const Accent = (() => {
  let M;
  const f32 = s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return new Float32Array(b.buffer); };
  const ready = fetch('model/accent.json').then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(d => { M = {...d, w: f32(d.w), b: f32(d.b), mean: f32(d.mean), scale: f32(d.scale)}; }).catch(() => {});
  // parts: [{voice, T}], one for each piece of the recording. Returns [{id, name, where, p}], most likely first, or null
  function guess(parts) {
    const use = parts.filter(p => p.voice), n = use.reduce((s, p) => s + p.T, 0); if (!M || n < 400) return null; // under 8 seconds is too little
    const D = M.mean.length, x = new Float64Array(D);
    for (const p of use) { if (p.voice.length !== D) return null; for (let i = 0; i < D; i++) x[i] += p.voice[i] * p.T / n; }
    for (let i = 0; i < D; i++) x[i] = (x[i] - M.mean[i]) / M.scale[i];
    const z = M.classes.map((_, k) => { let s = M.b[k]; for (let i = 0; i < D; i++) s += M.w[k * D + i] * x[i]; return s * M.sharp; }), top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0);
    return M.classes.map((c, k) => ({...c, p: e[k] / sum})).sort((a, b) => b.p - a.p);
  }
  return {guess, ready, all: () => M?.classes || [], sure: () => M?.sure ?? .6, maybe: () => M?.maybe ?? .3};
})();
