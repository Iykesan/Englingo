// Compares what was said with the correct phonetics. Pure functions, used by the page and by tests.
(function (root) {
const PH = 'AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' ');
const IPA = {AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',B:'b',CH:'tʃ',D:'d',DH:'ð',EH:'ɛ',ER:'ɝ',EY:'eɪ',F:'f',G:'ɡ',HH:'h',IH:'ɪ',IY:'i',JH:'dʒ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',UH:'ʊ',UW:'u',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ'};
const ID = Object.fromEntries(PH.map((p, i) => [p, i + 1])); // 0 is the CTC blank
const VOW = new Set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' '));
const N = PH.length + 1, INF = -1e30;
const base = p => p.replace(/\d/, ''), stress = p => /[12]/.test(p);
const ipa = p => p === 'AH0' ? 'ə' : p === 'ER0' ? 'ɚ' : IPA[base(p)];
const add = (a, b) => a < b ? (b - a > 30 ? b : b + Math.log1p(Math.exp(a - b))) : (a - b > 30 ? a : a + Math.log1p(Math.exp(b - a)));

// Model logits [T x V] -> log-probabilities over blank + 39 sounds. map[v] = class index, or -1 to drop.
function classes(logits, T, V, map) {
  const lp = new Float64Array(T * N).fill(0);
  for (let t = 0; t < T; t++) {
    let m = -Infinity, s = 0;
    for (let v = 0; v < V; v++) m = Math.max(m, logits[t * V + v]);
    for (let v = 0; v < V; v++) if (map[v] >= 0) { const e = Math.exp(logits[t * V + v] - m); lp[t * N + map[v]] += e; s += e; }
    for (let k = 0; k < N; k++) lp[t * N + k] = Math.log(Math.max(lp[t * N + k] / s, 1e-6));
  }
  return lp;
}
// CTC log-likelihood of seq (class ids) on frames [a, b)
function ctc(lp, a, b, seq) {
  const S = seq.length * 2 + 1; let p = new Float64Array(S).fill(INF);
  const lab = s => s & 1 ? seq[s >> 1] : 0;
  p[0] = lp[a * N]; if (S > 1) p[1] = lp[a * N + seq[0]];
  for (let t = a + 1; t < b; t++) {
    const q = new Float64Array(S).fill(INF);
    for (let s = 0; s < S; s++) {
      let x = p[s]; if (s > 0) x = add(x, p[s - 1]);
      if (s > 1 && (s & 1) && lab(s) !== lab(s - 2)) x = add(x, p[s - 2]);
      q[s] = x + lp[t * N + lab(s)];
    }
    p = q;
  }
  return S > 1 ? add(p[S - 1], p[S - 2]) : p[0];
}
// Best path: for each sound, the first and last frame it occupies
function align(lp, T, seq) {
  const S = seq.length * 2 + 1, bp = new Int8Array(T * S), lab = s => s & 1 ? seq[s >> 1] : 0;
  let p = new Float64Array(S).fill(INF); p[0] = lp[0]; if (S > 1) p[1] = lp[seq[0]];
  for (let t = 1; t < T; t++) {
    const q = new Float64Array(S).fill(INF);
    for (let s = 0; s < S; s++) {
      let x = p[s], k = 0;
      if (s > 0 && p[s - 1] > x) { x = p[s - 1]; k = 1; }
      if (s > 1 && (s & 1) && lab(s) !== lab(s - 2) && p[s - 2] > x) { x = p[s - 2]; k = 2; }
      q[s] = x + lp[t * N + lab(s)]; bp[t * S + s] = k;
    }
    p = q;
  }
  const out = seq.map(() => [T, -1]); let s = S > 1 && p[S - 2] > p[S - 1] ? S - 2 : S - 1;
  for (let t = T - 1; t >= 0; t--) {
    if (s & 1) { const o = out[s >> 1]; o[0] = Math.min(o[0], t); o[1] = Math.max(o[1], t); }
    s -= bp[t * S + s];
  }
  let last = 0;
  for (const o of out) { if (o[1] < 0) o[0] = o[1] = last; last = o[1]; }
  return out;
}
function greedy(lp, T) {
  const out = []; let prev = 0;
  for (let t = 0; t < T; t++) {
    let k = 0; for (let c = 1; c < N; c++) if (lp[t * N + c] > lp[t * N + k]) k = c;
    if (k && k !== prev) out.push({p: PH[k - 1], t}); prev = k;
  }
  return out;
}
// Differences that are normal in everyday American speech, so never marked
function fine(exp, heard, prev, next) {
  const e = base(exp), pair = (a, b) => (e === a && heard === b) || (e === b && heard === a);
  if (e === heard || pair('AA', 'AO')) return true;
  if ((e === 'T' || e === 'D') && (heard === 'D' || heard === 'T') && prev && VOW.has(base(prev)) && next && VOW.has(base(next)) && !stress(next)) return true;
  if (e === 'T' && heard === null && prev && base(prev) === 'N') return true;
  if ((e === 'T' || e === 'D') && heard === null && next && !VOW.has(base(next))) return true;
  if (/^(AH0|IH0|EH0|UH0)$/.test(exp) && ['AH', 'IH', 'EH', 'UH'].includes(heard)) return true;
  if (/^(IY0|UW0)$/.test(exp) && (heard === 'IH' || heard === 'AH' || heard === 'UH' || heard === 'IY')) return true;
  if (e === 'HH' && heard === null && prev) return true;
  if (e === 'N' && heard === 'NG' && next && /^(K|G)$/.test(base(next))) return true;
  if (e === 'ER' && heard === 'R' || e === 'R' && heard === 'ER') return true;
  if (e === 'AH' && heard === null && !stress(exp) && next && /^(L|N|M|R)$/.test(base(next))) return true;
  return false;
}
// Limits set on expert-marked recordings of learners (speechocean762, train part): log-likelihood gain of the best other sound
const LIM = {wrong: 5, unsure: 2.5, weak: 7.5, swap: 3};

// words: [{text, prons: ['DH AH0', ...]}]
function analyse(lp, T, words, lim = LIM) {
  let pick = words.map(w => w.prons[0].split(' '));
  const flat = () => { const f = []; pick.forEach((p, w) => p.forEach((x, k) => f.push({exp: x, w, k}))); return f; };
  const ids = f => f.map(x => ID[base(x.exp)]);
  let F = flat(), seq = ids(F), al = align(lp, T, seq);
  // choose the dictionary pronunciation closest to what was said
  let pos = 0; const choice = words.map((w, i) => {
    const a = pos, b = (pos += pick[i].length); if (w.prons.length < 2) return pick[i];
    const lo = Math.max(0, a - 1), hi = Math.min(seq.length, b + 1);
    const ta = lo ? al[lo][0] : 0, tb = hi < seq.length ? al[hi - 1][1] + 1 : T;
    let best = -Infinity, r = pick[i];
    for (const c of w.prons) {
      const q = c.split(' '), s = ctc(lp, ta, Math.max(tb, ta + 1), [...seq.slice(lo, a), ...q.map(x => ID[base(x)]), ...seq.slice(b, hi)]);
      if (s > best + .3) { best = s; r = q; }
    }
    return r;
  });
  pick = choice; F = flat(); seq = ids(F); al = align(lp, T, seq);
  const n = seq.length, said = seq.slice(), res = F.map(f => ({...f, heard: base(f.exp), d: 0}));
  const near = (from, to) => { // sounds with any real evidence in these frames
    const s = new Set();
    for (let t = from; t < to; t++) for (let c = 1; c < N; c++) if (lp[t * N + c] > -4.6) s.add(c);
    return s;
  };
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - 2), hi = Math.min(n - 1, i + 2);
    const ta = lo ? al[lo][0] : 0, tb = hi < n - 1 ? al[hi][1] + 1 : T;
    const L = said.slice(lo, i).filter(x => x), R = said.slice(i + 1, hi + 1).filter(x => x);
    const sc = m => ctc(lp, ta, Math.max(tb, ta + 1), [...L, ...m, ...R]);
    const own = sc([seq[i]]), wa = i ? al[i - 1][1] : 0, wb = i < n - 1 ? al[i + 1][0] + 1 : T;
    let best = own, h = seq[i];
    for (const c of near(wa, wb)) if (c !== seq[i]) { const s = sc([c]); if (s > best) { best = s; h = c; } }
    if (L.length + R.length) { const s = sc([]); if (s > best) { best = s; h = 0; } }
    const d = best - own; res[i].d = d; res[i].heard = h ? PH[h - 1] : null;
    said[i] = d > lim.swap ? h : seq[i];
  }
  res.forEach((r, i) => {
    r.ok = r.d <= lim.unsure || fine(r.exp, r.heard, res[i - 1]?.exp, res[i + 1]?.exp) ? 'ok' : r.d > (/^(AH|IH|UH|ER)0$/.test(r.exp) ? lim.weak : lim.wrong) ? 'wrong' : 'unsure'; // weak vowels vary a lot in normal speech
    r.t = al[i];
    // how clearly the recording carries any sound here, so that mumbled or cut-off speech is not called right
    let e = 0; for (let t = Math.max(0, al[i][0] - 1); t < Math.min(T, al[i][1] + 2); t++) e = Math.max(e, 1 - Math.exp(lp[t * N])); r.e = e;
    if (r.ok === 'ok') { if (r.heard === null && e < .3) r.ok = 'unsure'; else if (r.d <= lim.unsure) r.heard = base(r.exp); }
  });
  // extra sounds, such as a vowel added before or after a consonant
  const extra = [];
  for (let i = 0; i <= n; i++) {
    const lo = Math.max(0, i - 2), hi = Math.min(n, i + 2);
    const ta = lo ? al[lo][0] : 0, tb = hi < n ? al[hi - 1][1] + 1 : T;
    const L = said.slice(lo, i).filter(x => x), R = said.slice(i, hi).filter(x => x);
    if (!L.length && !R.length) continue;
    const own = ctc(lp, ta, Math.max(tb, ta + 1), [...L, ...R]);
    let best = own, h = 0;
    for (const c of near(i ? al[i - 1][1] : 0, i < n ? al[i][0] + 1 : T)) {
      const s = ctc(lp, ta, Math.max(tb, ta + 1), [...L, c, ...R]); if (s > best) { best = s; h = c; }
    }
    if (h && best - own > lim.wrong && h !== said[i - 1] && h !== said[i]) extra.push({at: i, w: F[Math.min(i, n - 1)].w, heard: PH[h - 1], d: best - own});
  }
  return {sounds: res, extra, fit: res.filter(r => r.ok !== 'wrong').length / n, clear: res.filter(r => r.e > .5).length / n};
}

// Which letters of a word spell which sound
const G = {AA:'o a ah ow e ea au',AE:'a ai au',AH:'u o a e i ou oo oe io ia eo y ai',AO:'o a au aw ou oa ough augh oo',AW:'ou ow ough',AY:'i y igh ie eye ei ai uy ey eigh',B:'b bb',CH:'ch tch t c',D:'d dd ed ld',DH:'th the',EH:'e ea ai a ie u ei eo ay',ER:'er ir ur or ear ar re our yr r err eur',EY:'a ai ay ey ei eigh ea e et ee',F:'f ff ph gh ft',G:'g gg gh gu gue',HH:'h wh',IH:'i e y u a ui ee ie o ey ea',IY:'e ee ea y ie i ey ei eo ey',JH:'j g ge dge dg d',K:'c k x ck ch cc q que kh lk',L:'l ll le',M:'m mm mb mn me',N:'n nn kn gn ne',NG:'ng n ngue',OW:'o ow oa oe ough ou ew oh',OY:'oi oy',P:'p pp',R:'r rr wr rh re',S:'s ss c ce sc st se ps',SH:'sh ti ci s ss ch si c t',T:'t tt ed te bt ght th pt',TH:'th',UH:'oo u ou oul o',UW:'oo u ew ue ui o ou wo oe eu ough',V:'v ve f lve',W:'w wh u o',Y:'y u i e',Z:'z zz s se es ze x ss',ZH:'s si g ge z ti'};
function letters(word, phones) {
  const w = word.toLowerCase(), W = w.length, P = phones.length, memo = {};
  const go = (i, k) => {
    if (k === P) return i === W ? [0, null] : [(W - i) * .6, null];
    const key = i * 99 + k; if (memo[key]) return memo[key];
    let b = [1e9]; const g = (G[base(phones[k])] || '').split(' ');
    for (const x of g) if (x && w.startsWith(x, i)) { const c = go(i + x.length, k + 1)[0] - .1 * (x.length - 1); if (c < b[0]) b = [c, x.length]; }
    { const c = go(i, k + 1)[0] + 1.5; if (c < b[0]) b = [c, 0]; }
    if (i < W) { const c = go(i + 1, k)[0] + .7; if (c < b[0]) b = [c, -1]; }
    return memo[key] = b;
  };
  go(0, 0); const out = []; let i = 0, k = 0;
  while (k < P) { const s = go(i, k)[1]; if (s === -1) i++; else { out.push(s ? [i, i + s] : [Math.max(0, i - 1), i || 1]); i += s; k++; } }
  return out;
}

// Share of everyday speech each sound makes up, in percent (word frequencies x CMU dictionary)
const FREQ = {AH:9.58,N:7.74,T:7.11,IH:6.39,S:5.14,R:4.45,L:4.02,D:4.01,K:3.25,IY:3.15,M:3,Z:2.97,EH:2.77,DH:2.53,AE:2.38,EY:2.32,ER:2.3,AY:2.25,P:2.16,UW:2.09,AA:2.03,W:2.03,F:1.81,B:1.8,V:1.77,AO:1.7,OW:1.52,HH:1.31,NG:1.03,Y:.96,G:.94,SH:.77,AW:.69,JH:.59,CH:.49,UH:.41,TH:.41,OY:.09,ZH:.05};
// attempts: [{sounds: [[word, exp, heard|null, 'ok'|'unsure'|'wrong'], ...]}], newest last. Ranks sounds by how much fixing them would help.
const usable = a => a.sounds.filter(x => x[2] === null && x[3] !== 'wrong').length < a.sounds.length * .4; // leaves out early recordings where little was heard
function rank(attempts) {
  const m = {};
  attempts.filter(usable).slice(-60).forEach(a => a.sounds.forEach(([w, e, h, ok]) => {
    if (ok === 'unsure') return;
    const p = base(e), s = m[p] ||= {p, n: 0, bad: 0, said: {}, words: {}};
    s.n++; if (ok === 'wrong') { s.bad++; const k = h || '-'; s.said[k] = (s.said[k] || 0) + 1; s.words[w] = (s.words[w] || 0) + 1; }
  }));
  return Object.values(m).map(s => {
    const rate = s.bad / s.n, sure = (s.bad + .3) / (s.n + 3); // pulled towards zero until there is enough data
    return {...s, rate, impact: s.bad ? sure * Math.sqrt(FREQ[s.p]) : 0, top: Object.entries(s.said).sort((a, b) => b[1] - a[1])[0]?.[0], words: Object.entries(s.words).sort((a, b) => b[1] - a[1]).map(x => x[0])};
  }).sort((a, b) => b.impact - a.impact || b.n - a.n);
}
// Habits that cut across sounds. Each rule: does it apply to this sound, and did it happen?
const voice = {B:'P',D:'T',G:'K',V:'F',Z:'S',JH:'CH',DH:'TH',ZH:'SH'}, glide = {EY:['EH','AE','IH'],OW:['AO','AA','AH','UH'],AY:['AA','AE','AH'],AW:['AA','AE','AO','AH']};
const swap = (a, b) => ({on: x => x.p === a || x.p === b, hit: x => x.h === (x.p === a ? b : a)});
const RULES = [
  {id:'th', name:'"Th" turns into another sound or goes missing', tip:'Let your tongue tip touch the edge of your top teeth, and keep air moving past it. Practise think, this, mother, both.', on: x => x.p === 'TH' || x.p === 'DH', hit: x => x.h !== 'TH' && x.h !== 'DH'},
  {id:'end', name:'Last consonant of a word goes missing', tip:'Finish each word before you start the next one. Say the last sound on purpose, then join it to the next word.', on: x => x.last && !VOW.has(x.p) && x.p !== 'R', hit: x => !x.h},
  {id:'devoice', name:'Voiced endings lose their voice', tip:'Hold the vowel longer and keep humming through the last sound, so that "bag" does not become "back".', on: x => x.last && voice[x.p], hit: x => x.h === voice[x.p]},
  {id:'glide', name:'Moving vowels stay still', tip:'The vowels in day, go, my and now move while you say them. Start in one place and slide to the next.', on: x => glide[x.p], hit: x => glide[x.p].includes(x.h)},
  {id:'ih', name:'"Sit" and "seat" vowels get mixed up', tip:'"Seat" is long with spread lips. "Sit" is short and loose, with the tongue a little lower.', ...swap('IH', 'IY')},
  {id:'ae', name:'"Bad" and "bed" vowels get mixed up', tip:'For "bad", drop your jaw further. For "bed", stop halfway.', ...swap('AE', 'EH')},
  {id:'uh', name:'"Full" and "fool" vowels get mixed up', tip:'"Fool" is long with tight round lips. "Full" is short and loose.', ...swap('UH', 'UW')},
  {id:'ah', name:'"Cup" vowel turns into another vowel', tip:'Keep your mouth barely open and your tongue in the middle, with no lip rounding.', on: x => x.p === 'AH' && x.stress, hit: x => VOW.has(x.h)},
  {id:'er', name:'"Er" loses its r', tip:'Pull your tongue back and hold it there for the whole sound, as in her, work and first.', on: x => x.p === 'ER', hit: x => VOW.has(x.h)},
  {id:'rl', name:'"R" and "l" get mixed up', tip:'For "l" the tongue tip touches the roof of your mouth. For "r" it touches nothing.', ...swap('R', 'L')},
  {id:'vw', name:'"V" and "w" get mixed up', tip:'For "v" your teeth touch your lip. For "w" they never do.', ...swap('V', 'W')},
  {id:'ng', name:'"Ng" and "n" get mixed up', tip:'For "ng" lift the back of your tongue, as in sing. The tip stays down.', ...swap('NG', 'N')},
];
const FILL = new Set(['um', 'uh', 'er', 'erm', 'hmm', 'mm', 'ah', 'oh']);
function patterns(attempts) {
  const all = [];
  attempts.filter(usable).forEach(a => {
    const s = a.sounds;
    s.forEach((x, i) => {
      const nw = s[i + 1] && (x.length > 4 ? s[i + 1][4] === x[4] : s[i + 1][0] === x[0]);
      if (x[3] !== 'unsure' && !FILL.has(x[0])) all.push({w: x[0], p: base(x[1]), stress: stress(x[1]), h: x[3] === 'ok' ? base(x[1]) : x[2], bad: x[3] === 'wrong', last: !nw});
    });
  });
  const used = new Set(), out = [];
  const put = (id, name, tip, on, hits) => {
    const words = {}; hits.forEach(x => words[x.w] = (words[x.w] || 0) + 1);
    // the checker itself marks about 1 good sound in 20, so a habit must stand well clear of that and show in more than one word
    if (hits.length < 3 || hits.length / on.length < .15 || Object.keys(words).length < 2) return;
    hits.forEach(x => used.add(x));
    out.push({id, name, tip, n: on.length, bad: hits.length, words: Object.entries(words).sort((a, b) => b[1] - a[1]).map(x => x[0]), gain: hits.length - .05 * on.length});
  };
  for (const r of RULES) { const on = all.filter(r.on); put(r.id, r.name, r.tip, on, on.filter(x => x.bad && r.hit(x))); }
  for (const p of PH) { // anything a rule above did not explain
    const on = all.filter(x => x.p === p), rest = on.filter(x => x.bad && !used.has(x)), by = {};
    rest.forEach(x => by[x.h || ''] = (by[x.h || ''] || 0) + 1);
    const [h, k] = Object.entries(by).sort((a, b) => b[1] - a[1])[0] || [];
    put(p, k > rest.length / 2 ? (h ? `${IPA[p]} turns into ${IPA[h]}` : `${IPA[p]} goes missing`) : `${IPA[p]} comes out differently each time`, null, on, rest);
  }
  return out.map(o => o.tip ? o : {...o, sound: o.id}).sort((a, b) => b.gain - a.gain);
}
// Cuts a long recording at the pauses. Returns [[from, to], ...] in samples at 16 kHz.
function split(x) {
  const H = 320, n = Math.floor(x.length / H), db = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < H; j++) s += x[i * H + j] ** 2; db[i] = 10 * Math.log10(s / H + 1e-9); }
  const so = [...db].sort((a, b) => a - b), lo = so[Math.floor(n * .05)], hi = so[Math.floor(n * .95)];
  if (!n || hi < -55) return [];
  const thr = Math.max(lo + .3 * (hi - lo), hi - 35), runs = [];
  for (let i = 0; i < n; i++) if (db[i] > thr) { const r = runs[runs.length - 1]; if (r && i - r[1] < 20) r[1] = i + 1; else runs.push([i, i + 1]); }
  const parts = []; // join short pieces to a close neighbour, up to 10 seconds
  for (const r of runs) { const p = parts[parts.length - 1]; if (p && r[0] - p[1] < 45 && (p[1] - p[0] < 100 || r[1] - r[0] < 60) && r[1] - p[0] < 500) p[1] = r[1]; else parts.push([...r]); }
  const out = [];
  const cut = (a, b) => { if (b - a <= 600) { if (b - a > 20) out.push([a, b]); return; } let k = a + 200; for (let i = a + 200; i < Math.min(b - 100, a + 600); i++) if (db[i - 1] + db[i] + db[i + 1] < db[k - 1] + db[k] + db[k + 1]) k = i; cut(a, k); cut(k, b); };
  parts.forEach(p => cut(...p));
  return out.map(([a, b], i) => [Math.max(i ? out[i - 1][1] : 0, a - 12) * H, Math.min(i < out.length - 1 ? out[i + 1][0] : n, b + 12) * H]);
}
root.Score = {patterns, split, FILL, PH, IPA, ID, N, FREQ, LIM, base, ipa, classes, ctc, align, greedy, analyse, letters, rank};
})(typeof self !== 'undefined' ? self : globalThis);
