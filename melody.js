// Pitch, loudness and length of each word, which word stands out, and how the sentence ends. Pure functions.
(function (root) {
const S = root.Score, SR = 16000, HOP = 160;
// Pitch in Hz every 10 ms, 0 where there is no voice. Normalized autocorrelation with a best path through the candidates.
// least: shortest period looked at, in 8 kHz samples. 20 stops at 400 Hz, which avoids octave slips; 15 reaches 530 Hz, for rising ends.
function pitch(x, least = 15) {
  const n = Math.max(0, Math.floor((x.length - 960) / HOP)), W = 320, lo = least, hi = 115, cand = []; // works at 8 kHz, from 70 Hz
  const y = new Float32Array(x.length >> 1); for (let i = 0; i < y.length; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2;
  let top = 0; const en = new Float32Array(n);
  for (let f = 0; f < n; f++) { let e = 0; for (let i = f * 80, z = i + W; i < z; i++) e += y[i] * y[i]; en[f] = e; if (e > top) top = e; }
  for (let f = 0; f < n; f++) {
    const c = [[0, .45]], o = f * 80; // unvoiced
    if (en[f] > top * 2e-4) {
      const r = new Float32Array(hi + 2);
      for (let l = lo - 1; l <= hi + 1; l++) { let a = 0, e2 = 0; for (let i = 0; i < W; i++) { const q = y[o + i + l] || 0; a += y[o + i] * q; e2 += q * q; } r[l] = a / Math.sqrt(en[f] * e2 + 1e-9); }
      for (let l = lo; l <= hi; l++) if (r[l] > .4 && r[l] >= r[l - 1] && r[l] > r[l + 1]) { const d = (r[l - 1] - r[l + 1]) / (2 * (r[l - 1] - 2 * r[l] + r[l + 1]) || 1); c.push([8000 / (l + d), r[l] - .0012 * l]); }
      if (c.length > 6) c.splice(1, c.length, ...c.slice(1).sort((a, b) => b[1] - a[1]).slice(0, 5));
    }
    cand.push(c);
  }
  let prev = null; const back = [];
  for (const c of cand) {
    const now = c.map(([h, s]) => { if (!prev) return [s, 0]; let b = -1e9, k = 0; prev.c.forEach(([g], i) => { const j = h && g ? .6 * Math.abs(Math.log2(h / g)) * 2 : h || g ? .12 : 0, v = prev.v[i] - j; if (v > b) { b = v; k = i; } }); return [b + s, k]; });
    back.push(now.map(q => q[1])); prev = {c, v: now.map(q => q[0])};
  }
  const out = new Float32Array(n); if (!n) return out; let k = prev.v.indexOf(Math.max(...prev.v));
  for (let f = n - 1; f >= 0; f--) { out[f] = cand[f][k][0]; k = back[f][k]; }
  for (let f = 0; f < n;) { if (!out[f]) { f++; continue; } let e = f; while (e < n && out[e]) e++; if (e - f < 4) out.fill(0, f, e); f = e; } // drops blips
  return out;
}
const loud = x => { const n = Math.max(0, Math.floor((x.length - 960) / HOP)), o = new Float32Array(n); for (let f = 0; f < n; f++) { let e = 0; for (let i = f * HOP; i < f * HOP + 640; i++) e += x[i] * x[i]; o[f] = 10 * Math.log10(e / 640 + 1e-8); } return o; };
const med = a => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; }, mean = a => a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0;
const LEN = {AA:12,AE:13,AH:7,AO:12,AW:16,AY:15,B:7,CH:12,D:6,DH:5,EH:9,ER:12,EY:14,F:11,G:8,HH:6,IH:7,IY:11,JH:10,K:10,L:7,M:8,N:7,NG:9,OW:14,OY:18,P:10,R:7,S:12,SH:13,T:8,TH:10,UH:7,UW:11,V:7,W:7,Y:6,Z:9,ZH:9}; // usual lengths, in 10 ms
// sounds: the aligned sounds from Score.analyse, t in 20 ms frames
function track(x, sounds, count) {
  const hz = pitch(x), low = pitch(x, 20), db = loud(x), n = hz.length, v = [...hz].filter(Boolean), m = med(v), st = Float32Array.from(hz, h => h ? 12 * Math.log2(h / m) : NaN), vl = [...low].filter(Boolean), ml = med(vl), sl = Float32Array.from(low, h => h ? 12 * Math.log2(h / ml) : NaN);
  const mid = i => sounds[i].t[0] + (sounds[i].t[1] - sounds[i].t[0]) / 2, edge = i => i <= 0 ? Math.max(0, mid(0) - 4) * 2 : i >= sounds.length ? Math.min(n / 2, mid(sounds.length - 1) + 7) * 2 : mid(i - 1) + mid(i); // between two sounds, in 10 ms
  const words = [];
  for (let w = 0; w < count; w++) {
    const ix = sounds.flatMap((s, i) => s.w === w ? [i] : []); if (!ix.length) { words.push(null); continue; }
    let a = Math.floor(edge(ix[0])), b = Math.min(n, Math.ceil(edge(ix[ix.length - 1] + 1)));
    const top = Math.max(...db.subarray(a, b)); while (b - a > 6 && db[a] < top - 28) a++; while (b - a > 6 && db[b - 1] < top - 28) b--; // leaves pauses out
    const p = [...sl.subarray(a, b)].filter(q => !Number.isNaN(q)).sort((p, q) => p - q);
    words.push({a, b, hi: p.length > 2 ? p[Math.floor(p.length * .92)] : null, lo: p.length > 2 ? p[Math.floor(p.length * .08)] : null, db: top, len: Math.log((b - a) / ix.reduce((s, i) => s + LEN[S.base(sounds[i].exp)], 0))});
  }
  const lv = sounds.length ? sounds.reduce((z, s, i) => /^[AEIOU]/.test(S.base(s.exp)) ? i : z, -1) : -1;
  return {st, sl, db, words, hz: m, voiced: v.length / n, vowel: lv < 0 ? null : [Math.floor(edge(lv)), Math.min(n, Math.ceil(edge(lv + 1)))]};
}
// How the voice ends. Only steady stretches count: at least 60 ms, not too faint, and not a jump into creak.
// up: semitones the end is above the lowest point just before it. down: how far the end is under the highest point of the last word.
// creak: share of the last vowel with no steady pitch, which is how a low ending often sounds.
const GATE = 24; // dB under the loudest point
function ending(k) {
  const last = k.words.filter(Boolean).pop(); if (!last) return null;
  const from = Math.max(0, Math.min(last.a - 8, last.b - 45)), to = Math.min(k.st.length, last.b + 3), top = Math.max(...k.db), runs = [];
  for (let f = from, r = null; f <= to; f++) {
    const v = f < to && k.db[f] > top - (r ? GATE + 12 : GATE) ? k.st[f] : NaN; // a stretch may fade out, but not start faint
    if (!Number.isNaN(v) && r && Math.abs(v - r[r.length - 1][1]) < 1.5) r.push([f, v]); else { if (r && r.length >= 6) runs.push(r); r = Number.isNaN(v) || k.db[f] <= top - GATE ? null : [[f, v]]; }
  }
  const all = [...k.st].filter((v, f) => !Number.isNaN(v) && k.db[f] > top - GATE).sort((a, b) => a - b), low = all[Math.floor(all.length * .1)], high = all[Math.floor(all.length * .9)];
  const [a, b] = k.vowel || [last.a, last.b]; let voiced = 0, off = 0; for (let f = a; f < b; f++) if (runs.some(r => f >= r[0][0] && f <= r[r.length - 1][0])) voiced++; else off++;
  const creak = off / Math.max(1, b - a); if (!runs.length) return {up: 0, down: 0, tail: null, creak, late: 1, low, high};
  const pts = runs.flat(), end = runs[runs.length - 1], tail = med(end.slice(-5).map(p => p[1])), late = (last.b - end[end.length - 1][0]) / Math.max(20, last.b - last.a);
  const pre = pts.slice(0, -5).map(p => p[1]).sort((p, q) => p - q), min = pre.length ? pre[Math.floor(pre.length * .1)] : tail, max = pre.length ? pre[Math.floor(pre.length * .9)] : tail;
  return {up: tail - min, down: max - tail, in: tail - end[0][1], tail, creak, late, low, high};
}
// 1: clearly rises, -1: clearly falls, 0: not clear enough to say
const turn = e => !e ? 0 : e.creak < .45 && e.tail !== null && e.up > 4 && e.tail > 2 ? 1 : e.tail === null || e.creak > .7 || (e.up < 3 && e.tail < 0) || e.down > 6 && e.up < 4 ? -1 : 0;
// How likely each word is the one that stands out most. Weights fitted on 185 human recordings with a known stressed word.
const MU = [0, .349, 0, 0, 1.2408, 0, .3754, .4777, .1441, .1441], SD = [4.041, 5.167, 4.0142, 3.4539, 4.13, .2896, 5.5506, 4.3511, .3512, .3512], WT = [.874, .1669, .6037, .5441, .6412, 2.3005, -.1511, .4036, -.7943, -.1401];
function stress(k) {
  const w = k.words, n = w.length; if (n < 2 || w.some(q => !q)) return null;
  const known = w.filter(q => q.hi !== null); if (known.length < 2) return null;
  const least = Math.min(...known.map(q => q.hi)), hi = w.map(q => Math.max(-12, Math.min(14, q.hi === null ? least : q.hi))), span = w.map((q, i) => Math.max(0, hi[i] - (q.lo === null ? hi[i] : Math.max(-12, Math.min(14, q.lo))))), db = w.map(q => q.db), len = w.map(q => q.len);
  const after = (a, i) => i < n - 1 ? a[i] - mean(a.slice(i + 1)) : a[i] - mean(a), next = (a, i) => i < n - 1 ? a[i] - a[i + 1] : a[i] - a[i - 1];
  const z = w.map((_, i) => [hi[i] - mean(hi), after(hi, i), span[i] - mean(span), db[i] - mean(db), after(db, i), len[i] - mean(len), next(hi, i), next(db, i), +(i === n - 1), +(i === 0)].reduce((s, v, j) => s + WT[j] * (v - MU[j]) / SD[j], 0));
  const top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0); return e.map(v => v / sum);
}
// Compares one recording with what the sentence needs. hit: index of the word to stress, or null. end: 1 to rise, -1 to fall.
// Only clear misses count: the model must give the wanted word under 15%, or the ending must clearly go the other way.
function judge(k, want) {
  const p = stress(k), e = ending(k), t = turn(e), top = Math.max(...k.db), a = [...k.sl].filter((v, f) => !Number.isNaN(v) && k.db[f] > top - GATE).sort((x, y) => x - y);
  const span = a.length > 15 ? a[Math.floor(a.length * .95)] - a[Math.floor(a.length * .05)] : null; // semitones the voice moves over
  return {stress: want.hit == null || !p ? null : p[want.hit] >= .15, top: p ? p.indexOf(Math.max(...p)) : null, end: t !== -want.end, turn: t, flat: span !== null && span < 5, span};
}
// The pitch line of each word, for drawing: points are [place in the word from 0 to 1, semitones]
function shape(k) {
  const top = Math.max(...k.db);
  return k.words.map(w => { if (!w) return {len: 0, pts: []}; const pts = []; for (let f = w.a; f < w.b; f++) { if (Number.isNaN(k.st[f]) || k.db[f] < top - 26) continue; const near = [...k.st.subarray(Math.max(0, f - 3), f + 4)].filter(v => !Number.isNaN(v)); pts.push([+((f - w.a) / (w.b - w.a)).toFixed(3), +med(near).toFixed(1)]); } return {len: w.b - w.a, pts}; });
}
root.Melody = {judge, shape, ending, turn, stress, pitch, loud, track};
})(typeof self !== 'undefined' ? self : globalThis);
