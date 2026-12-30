{
const $ = i => document.getElementById(i), S = Score, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const all = Object.values(SENTENCES).flat();
let DICT, map, ready = false, mode = 'given', sentence = '', words = [], result = null, pcm = null, prob = null, stream, chunks, recorder, busy = false, attempts = [], db, sample, tts, token = 0, ctx, saved = {}, timer, drill = null, talk = null, tick, live = null;
const say = (t, bad) => { $('msg').textContent = t; $('msg').style.fontWeight = bad ? 700 : 400; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---- the sentence
const tok = t => t.replace(/[\u2018\u2019]/g, "'").replace(/[-\u2013\u2014/]/g, ' ').split(/\s+/).map(x => x.replace(/^[^\w]+|[^\w]+$/g, '')).filter(Boolean);
const look = w => { const k = w.toLowerCase(); return DICT[k] || saved[k]; };
async function learn(miss) { // asks Claude how to say words that are not in the dictionary
  if (!sample || !miss.length) return;
  try {
    const r = await sample.json(`Give the General American pronunciation of each word in ARPAbet as in the CMU dictionary, with stress digits on vowels. Words: ${JSON.stringify(miss)}. Answer with only a JSON object from word to a string such as "HH AH0 L OW1".`);
    for (const w of miss) if (typeof r?.[w] === 'string' && r[w].split(' ').every(p => S.ID[S.base(p)])) saved[w] = [r[w]];
    store.set('extraWords', saved);
  } catch {}
}
async function setSentence(t, keep) {
  const my = ++token, list = tok(t);
  if (list.some(w => /\d/.test(w))) { say('Write numbers as words, so I know how they should sound.', 1); return false; }
  const miss = [...new Set(list.map(w => w.toLowerCase()).filter(w => !look(w)))];
  if (miss.length) {
    if (!sample) { say(`I don't know how to pronounce: ${miss.join(', ')}. Try another word.`, 1); return false; }
    say(`Looking up: ${miss.join(', ')}`);
    await learn(miss);
    if (my !== token) return false;
    const still = miss.filter(w => !look(w));
    if (still.length) { say(`I couldn't find a pronunciation for: ${still.join(', ')}.`, 1); return false; }
    say('');
  }
  if (!list.length) return false;
  sentence = t.trim(); words = list.map(w => ({text: w, prons: look(w)})); result = null;
  if (!keep) { pcm = prob = null; $('mine').hidden = true; }
  $('detail').hidden = true; draw(); return true;
}
function draw() {
  const L = $('line'); L.replaceChildren();
  if (mode === 'free' && !words.length) { L.append(el('h2', '', 'Say any sentence, and I will write down the sounds I hear.')); return; }
  words.forEach((w, i) => { const b = tile(w, i, result); b.onclick = () => word(i, b); L.append(b); });
}
function tile(w, i, result) {
    const b = el('button', 'w'), h = el('b'), s = el('span'); b.type = 'button';
    if (!result) { h.textContent = w.text; s.textContent = w.prons[0].split(' ').map(S.ipa).join(''); }
    else {
      const R = result.sounds.filter(x => x.w === i), sp = S.letters(w.text, R.map(x => x.exp)), cls = Array(w.text.length).fill('');
      R.forEach((r, k) => { if (r.ok !== 'ok') for (let j = sp[k][0]; j < sp[k][1]; j++) if (cls[j] !== 'x') cls[j] = r.ok === 'wrong' ? 'x' : 'q'; });
      let j = 0; while (j < cls.length) { let e = j; while (e < cls.length && cls[e] === cls[j]) e++; h.append(cls[j] ? el('i', cls[j], w.text.slice(j, e)) : w.text.slice(j, e)); j = e; }
      R.forEach(r => s.append(r.ok === 'ok' ? S.ipa(r.exp) : el('i', r.ok === 'wrong' ? 'x' : 'q', S.ipa(r.exp))));
      const bad = R.filter(r => r.ok === 'wrong').length; b.setAttribute('aria-label', w.text + (bad ? `, ${bad} to fix` : ', good'));
    }
    b.append(h, s); return b;
}
function word(i, b) {
  document.querySelectorAll('.w.sel').forEach(x => x.classList.remove('sel')); b?.classList.add('sel');
  if (!result) { speak(words[i].text); return; }
  const R = result.sounds.filter(x => x.w === i), D = $('detail'), X = result.extra.filter(x => x.w === i); D.replaceChildren(); D.hidden = false;
  const head = el('p'); head.append(el('b', '', words[i].text), `  should be /${R.map(r => S.ipa(r.exp)).join('')}/. I heard /${R.map(r => r.ok === 'ok' ? S.ipa(r.exp) : r.heard ? S.IPA[r.heard] : '').join('')}/.`); D.append(head);
  R.filter(r => r.ok !== 'ok').forEach(r => {
    const p = el('p'); p.append(el('b', '', S.ipa(r.exp)), ' ' + (r.heard ? `sounded like ${S.IPA[r.heard]}` : 'was missing') + (r.ok === 'unsure' ? ', but I am not sure. ' : '. ') + TIPS[S.base(r.exp)]); D.append(p);
  });
  X.forEach(x => D.append(el('p', '', `There was an extra ${S.IPA[x.heard]} sound.`)));
  if (R.every(r => r.ok === 'ok') && !X.length) D.append(el('p', '', 'Every sound was right.'));
  const own = pcm, row = el('div', 'row'), a = el('button', '', 'Hear it said right'), c = el('button', '', 'Hear how I said it');
  a.onclick = () => speak(words[i].text); c.onclick = () => { pcm = own; play(Math.max(0, R[0].t[0] * map.stride - 1600), (R[R.length - 1].t[1] + 1) * map.stride + 1600); };
  row.append(a, c); D.append(row);
}
// ---- sound in and out
async function speak(t) {
  try { if (tts) return await tts.speak(t, {language: 'en', rate: .9}); } catch (e) { if (e?.code === 'viewer_stopped') return; }
  try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { say('This browser cannot read the sentence aloud.', 1); }
}
// iPhones play sound quietly, or not at all with the ringer off, unless the page says what it is doing
const route = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch {} };
let awake; const stayOn = async on => { try { if (on) awake ||= await navigator.wakeLock.request('screen'); else { await awake?.release(); awake = null; } } catch { awake = null; } }; // a locked screen would stop the download or the recording
const audio = () => ctx ||= new (window.AudioContext || webkitAudioContext)();
function play(a = 0, b = pcm.length) {
  route('playback'); const c = audio(); c.resume(); const d = pcm.slice(a, b); if (!d.length) return; const buf = c.createBuffer(1, d.length, 16000); buf.copyToChannel(d, 0);
  const n = c.createBufferSource(); n.buffer = buf; n.connect(c.destination); n.start();
}
async function to16k(blob) {
  const a = await audio().decodeAudioData(await blob.arrayBuffer()), o = new OfflineAudioContext(1, Math.ceil(a.duration * 16000), 16000), n = o.createBufferSource();
  n.buffer = a; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0);
}
const long = () => mode === 'talk' || mode === 'place';
async function record() {
  if (recorder?.state === 'recording') { recorder.stop(); return; }
  route('play-and-record'); audio().resume();
  try { stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: true}}); }
  catch (e) { route('playback'); if (e?.name === 'NotFoundError') say('I could not find a microphone on this device.', 1); else { say('The microphone is blocked here.', 1); blocked(); } if (mode === 'place') Game.placeFailed(); return; }
  stayOn(true); store.set('micOk', 1); $('gate').hidden = true;
  chunks = []; recorder = new MediaRecorder(stream); recorder.ondataavailable = e => chunks.push(e.data);
  recorder.onstop = async () => {
    clearTimeout(timer); clearInterval(tick); live?.stop(); stream.getTracks().forEach(t => t.stop()); route('playback'); audio().resume(); stayOn(false); $('rec').classList.remove('live'); $('rec').textContent = 'Record'; lock(false); Game.busy(false);
    if (live?.n && !live.buf.some(b => b.some(v => Math.abs(v) > .0005))) live = null; // some phones hand over silence: use the recording itself
    try { await heard(live?.n ? null : await to16k(new Blob(chunks, {type: recorder.mimeType}))); } catch (e) { say('That recording did not work: ' + (e?.message || e), 1); setBusy(false); }
  };
  live = long() ? await follow(stream) : null;
  recorder.start(); lock(true); Game.busy(true); Game.mood('listen'); $('rec').classList.add('live'); $('rec').textContent = 'Stop'; $('detail').hidden = true;
  say(mode === 'place' ? 'Listening. Read the whole paragraph at your normal speed, then press Stop.' : mode === 'talk' ? 'Listening. Talk about anything, up to five minutes, then press Stop.' : mode === 'free' ? 'Listening. Say one sentence, then press Stop.' : 'Listening. Read the sentence, then press Stop.');
  timer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), long() ? 300000 : 15000);
  if (mode === 'talk') { talk = null; $('talk').hidden = true; const t0 = Date.now(), c = el('div'); c.id = 'clock'; $('line').replaceChildren(c); (tick = setInterval(show, 250)); show(); function show() { c.textContent = clock((Date.now() - t0) / 1000); } }
}
const setBusy = b => { busy = b; Game.busy(b); if (mode === 'play' && b) Game.mood('think'); $('rec').disabled = b || !ready; };
let worker, wait = {}, nid = 0;
const run = x => new Promise((ok, no) => { const id = ++nid; wait[id] = {ok, no}; worker.postMessage({id, pcm: x}); });
const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
async function heard(x) {
  if (long()) return longTalk(x);
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  if (x.length < 6400 || pk < .01) { say('I could not hear anything. Try again, a little closer to the microphone.', 1); return; }
  // trim silence, keeping a quarter second each side
  const hop = 320, thr = pk * .04; let a = 0, b = x.length; const loud = i => { let m = 0; for (let j = i; j < i + hop; j++) m = Math.max(m, Math.abs(x[j] || 0)); return m > thr; };
  while (a < b && !loud(a)) a += hop; while (b > a && !loud(b - hop)) b -= hop;
  pcm = x.slice(Math.max(0, a - 4000), Math.min(x.length, b + 4000)); $('mine').hidden = false;
  setBusy(true); lock(true); say('Working out the sounds');
  try { const r = await run(pcm); prob = {lp: S.classes(r.logits, r.T, r.V, map.map), T: r.T}; } finally { setBusy(false); lock(false); Game.mood(''); }
  mode === 'free' ? await guess() : compare();
}
async function guess() {
  const g = S.greedy(prob.lp, prob.T); if (!g.length) { say('I could not make out any speech.', 1); return; }
  words = []; draw(); $('line').replaceChildren(el('h2', '', '/' + g.map(x => S.IPA[x.p]).join('') + '/'));
  if (!sample) { $('txt').focus(); say('That is what I heard. Type what you meant to say below, and I will compare them.'); return; }
  say('That is what I heard. Working out what you meant');
  try {
    const r = await sample.json(`A person said one English sentence, possibly with a non-native accent. A phoneme recognizer that makes mistakes wrote it in ARPAbet with no word boundaries: ${g.map(x => x.p).join(' ')}\nWhat sentence did they most likely mean? Use natural everyday English, spell out numbers. Answer with only JSON: {"sentence":"..."}`);
    const t = String(r?.sentence || ''); $('txt').value = t;
    if (await setSentence(t, true)) { compare(); say($('msg').textContent + ' If that is not what you meant, correct the sentence below and press Use it.'); }
  } catch { say('I could not guess the sentence. Type what you meant below, and I will compare them.', 1); }
}
function compare() {
  result = S.analyse(prob.lp, prob.T, words);
  const bad = result.sounds.filter(r => r.ok === 'wrong'), n = result.sounds.length;
  if (result.clear < .4) { result = null; draw(); say('The recording was too faint or cut off, so I have not counted it. Try again, closer to the microphone.', 1); Game.result(null); return; }
  if (result.fit < .6) { result = null; draw(); say('That did not match this sentence, so I have not counted it. Try again.', 1); Game.result(null); return; }
  if (!Game.tune()) draw();
  if (Game.tune()) say(''); else say(bad.length ? `${n - bad.length} of ${n} sounds right. Tap a marked word to see what to change.` : `All ${n} sounds right.`);
  const w = bad.sort((a, b) => S.FREQ[S.base(b.exp)] - S.FREQ[S.base(a.exp)])[0]; if (w && !Game.tune()) word(w.w, $('line').children[w.w]);
  const tune = Game.tune(), sung = tune && sing(tune);
  save({at: Date.now(), text: sentence, mode, ...(sung ? {melody: {hit: tune.hit, top: sung.top, end: tune.end, turn: sung.turn, flat: sung.flat, stressOk: sung.stress, endOk: sung.end}} : {}), sounds: result.sounds.map(r => [words[r.w].text.toLowerCase(), r.exp, r.heard, r.ok, r.w]), extra: result.extra.map(x => [words[x.w].text.toLowerCase(), x.heard])});
  sung ? Game.sung(sung) : Game.result(result);
}
function sing(tune) { // the melody of the last recording
  const k = Melody.track(pcm, result.sounds, words.length); return {...Melody.judge(k, tune), shape: Melody.shape(k)};
}
// ---- a longer talk
const IDEAS = ['Tell me about your day so far.', 'Describe the place where you grew up.', 'Explain what you do for work.', 'Talk about a film or show you enjoyed.', 'Tell the story of a trip you took.', 'What would you do with a free month?'];
function idle() { if (mode === 'place') { paragraph(); return; } $('line').replaceChildren(el('h2', '', IDEAS[Math.floor(Math.random() * IDEAS.length)])); if (ready) say('Press Record and talk about this, or anything else. One to five minutes works best.'); }
// Works through the talk while it is still being recorded, so there is little to wait for at the end
async function follow(stream) {
  const L = {buf: [], n: 0, from: 0, parts: [], jobs: Promise.resolve(), error: null};
  try {
    L.ctx = new AudioContext({sampleRate: 16000}); await L.ctx.audioWorklet.addModule('tap.js');
    const src = L.ctx.createMediaStreamSource(stream), tap = new AudioWorkletNode(L.ctx, 'tap', {channelCount: 1, channelCountMode: 'explicit'});
    tap.port.onmessage = e => { L.buf.push(e.data); L.n += e.data.length; }; src.connect(tap); tap.connect(L.ctx.destination); L.node = tap; await L.ctx.resume();
  } catch { L.ctx?.close(); return null; } // the whole recording is then worked through at the end
  const join = () => { const x = new Float32Array(L.n); let o = 0; for (const b of L.buf) { x.set(b, o); o += b.length; } return x; };
  const add = p => L.jobs = L.jobs.then(async () => { const q = await sounds(p); if (q) L.parts.push(q); }).catch(e => { L.error = e; });
  L.pump = end => {
    const x = join().subarray(L.from), cuts = S.split(x), keep = end ? cuts : cuts.filter((c, i) => i < cuts.length - 1 && c[1] < x.length - 16000);
    keep.forEach(c => add(x.slice(...c))); if (keep.length && !end) L.from += keep[keep.length - 1][1];
  };
  L.timer = setInterval(() => L.pump(false), 4000);
  L.stop = () => { clearInterval(L.timer); L.node.disconnect(); L.ctx.close(); };
  return L;
}
async function sounds(p) {
  const r = await run(p), lp = S.classes(r.logits, r.T, r.V, map.map), g = S.greedy(lp, r.T);
  return g.length > 1 ? {pcm: p, lp, T: r.T, voice: r.voice, heard: g.map(y => y.p), text: '', words: [], result: null} : null;
}
async function longTalk(x) {
  if (live?.n) {
    const L = live; live = null; setBusy(true); lock(true); say('Finishing the last part');
    try { L.pump(true); await L.jobs; if (L.error) throw L.error; await (mode === 'place' ? placed : finishTalk)(L.parts, L.n / 16000); } finally { setBusy(false); lock(false); }
    return;
  }
  const cuts = S.split(x); if (!cuts.length) { idle(); say('I could not hear anything. Try again, a little closer to the microphone.', 1); if (mode === 'place') Game.placeFailed(); return; }
  setBusy(true); lock(true);
  try {
    const parts = [];
    for (let i = 0; i < cuts.length; i++) {
      say(`Working out the sounds, part ${i + 1} of ${cuts.length}`);
      const q = await sounds(x.slice(...cuts[i])); if (q) parts.push(q);
    }
    await (mode === 'place' ? placed : finishTalk)(parts, x.length / 16000);
  } finally { setBusy(false); lock(false); }
}
// ---- the first reading
function paragraph() { $('line').replaceChildren(el('p', '', READING)); $('line').firstChild.id = 'para'; }
function place() { drill = null; pick('place'); token++; result = null; sentence = READING; words = tok(READING).map(w => ({text: w, prons: look(w)})); paragraph(); if (ready) say('Press Record when you are ready. It takes about a minute.'); }
function placed(parts, secs) {
  const sorry = t => { paragraph(); say(t, 1); Game.placeFailed(); };
  if (!parts.length) return sorry('I could not make out any speech. Try again, a little closer to the microphone.');
  // puts the pieces back together, so the whole paragraph is compared in one go
  const T = parts.reduce((n, p) => n + p.T, 0), lp = new Float64Array(T * S.N), x = new Float32Array(T * map.stride); let t = 0;
  for (const p of parts) { lp.set(p.lp, t * S.N); x.set(p.pcm.subarray(0, p.T * map.stride), t * map.stride); t += p.T; }
  if (T < words.length * 4) return sorry('I only heard part of the paragraph. Read all of it, then press Stop.');
  const r = S.analyse(lp, T, words), by = words.map((_, i) => r.sounds.filter(s => s.w === i));
  // a word with nearly every sound wrong was skipped or misread, which says nothing about pronunciation
  const skip = new Set(by.flatMap((s, i) => s.filter(y => y.ok === 'wrong' || y.e < .3).length / s.length >= .7 ? [i] : [])), kept = r.sounds.filter(s => !skip.has(s.w));
  if (skip.size > words.length * .3 || r.clear < .4) return sorry('I could not follow enough of the paragraph. Try again somewhere quiet, reading every word.');
  pcm = x; result = r; draw(); say('');
  const a = {at: Date.now(), text: READING, mode: 'place', secs: Math.round(secs), sounds: kept.map(s => [words[s.w].text.toLowerCase(), s.exp, s.heard, s.ok, s.w]), extra: r.extra.filter(e => !skip.has(e.w)).map(e => [words[e.w].text.toLowerCase(), e.heard])};
  save(a); Game.placed({at: a.at, right: kept.filter(s => s.ok !== 'wrong').length, total: kept.length, skipped: skip.size, rank: S.rank([a]), accent: typeof Accent === 'object' ? Accent.guess(parts) : null});
}
async function finishTalk(parts, secs) {
  if (!parts.length) { say('I could not make out any speech.', 1); idle(); return; }
  talk = {at: Date.now(), secs, parts};
  let ok = false;
  if (sample) {
    say('Working out what you meant');
    try {
      const r = await sample.json(`A person talked in English, possibly with a non-native accent. The recording was cut at pauses, and a phoneme recognizer that makes mistakes wrote each part in ARPAbet with no word boundaries.\nWork out the words the person meant. Use the whole talk to understand the topic, and expect the same sounds to be swapped again and again because of the accent: choose the word that makes sense, not the word that matches the wrong sound. Keep repeated words, "um" and "uh" as they were said. Do not fix grammar or add words that were not said. Write numbers as words.\nParts:\n${parts.map((p, i) => `${i + 1}: ${p.heard.join(' ')}`).join('\n')}\nAnswer with only JSON: {"parts":["words of part 1","words of part 2", ...]} with exactly ${parts.length} strings. Use "" for a part you cannot make out.`);
      if (Array.isArray(r?.parts) && r.parts.length === parts.length) { parts.forEach((p, i) => p.text = String(r.parts[i] || '')); ok = true; }
    } catch {}
    const miss = [...new Set(parts.flatMap(p => tok(p.text)).map(w => w.toLowerCase()).filter(w => !look(w)))]; if (miss.length) await learn(miss);
  }
  parts.forEach(match); showTalk(); keepTalk();
  if (!ok) say('I could not guess your words. Type what you said under each part, and I will compare them.', 1);
}
function match(p) {
  p.words = tok(p.text).filter(look).map(w => ({text: w, prons: look(w)})); p.result = null; p.poor = false;
  if (!p.words.length || p.words.reduce((n, w) => n + w.prons[0].split(' ').length, 0) > p.T * .9) return;
  const r = S.analyse(p.lp, p.T, p.words); if (r.fit < .6 || r.clear < .4) p.poor = true; else p.result = r;
}
function talkSounds() {
  let k = 0; const sounds = [];
  talk.parts.forEach(p => { if (p.result) p.result.sounds.forEach(r => sounds.push([p.words[r.w].text.toLowerCase(), r.exp, r.heard, r.ok, k + r.w])); k += p.words.length; });
  return sounds;
}
function keepTalk() {
  const sounds = talkSounds(); if (!sounds.length) return;
  save({at: talk.at, text: talk.parts.map(p => p.text).join(' ').slice(0, 6000), mode: 'talk', secs: Math.round(talk.secs), sounds, extra: talk.parts.filter(p => p.result).flatMap(p => p.result.extra.map(x => [p.words[x.w].text.toLowerCase(), x.heard]))});
}
function patternRow(p, live) {
  const d = el('div', 'pat'), c = el('p'); d.append(el('h3', '', p.name)); c.append(el('strong', '', `${p.bad} of ${p.n} times`), ', in ' + p.words.slice(0, 6).join(', ')); d.append(c, el('p', '', p.tip || TIPS[p.sound]));
  if (live) { const row = el('div', 'row'); p.words.slice(0, 3).forEach(w => {
    const q = talk.parts.find(q => q.result?.sounds.some(r => r.ok === 'wrong' && q.words[r.w].text.toLowerCase() === w)); if (!q) return;
    const i = q.result.sounds.find(r => r.ok === 'wrong' && q.words[r.w].text.toLowerCase() === w).w, b = el('button', '', `Your "${w}"`), h = el('button', '', `Correct "${w}"`);
    b.onclick = () => slice(q, i); h.onclick = () => speak(w); row.append(b, h); }); d.append(row); }
  return d;
}
function slice(q, i) { pcm = q.pcm; const R = q.result.sounds.filter(r => r.w === i); play(Math.max(0, R[0].t[0] * map.stride - 1600), (R[R.length - 1].t[1] + 1) * map.stride + 1600); }
function showTalk() {
  const B = $('talk'), sounds = talkSounds(), bad = sounds.filter(s => s[3] === 'wrong').length, P = S.patterns([{sounds}]); B.replaceChildren(); B.hidden = false; $('detail').hidden = true;
  $('line').replaceChildren(el('h2', '', P.length ? (P.length === 1 ? 'I found one pattern' : `I found ${P.length} patterns`) : 'No clear pattern in this talk'));
  say(sounds.length ? `${sounds.length - bad} of ${sounds.length} sounds right in ${clock(talk.secs)} of recording.` : 'Nothing to compare yet.');
  P.slice(0, 5).forEach(p => B.append(patternRow(p, true)));
  if (!P.length && sounds.length) B.append(el('p', '', sounds.length < 300 ? 'A pattern needs the same mistake in several words. A longer talk gives it more to go on.' : 'The marked sounds below look like one-off slips, not a habit.'));
  B.append(el('h3', '', 'What you said'));
  talk.parts.forEach((p, n) => {
    const d = el('div', 'part'), w = el('div'), row = el('div', 'row'), a = el('button', '', 'Hear me'), f = el('button', '', p.text ? 'Correct the words' : 'Type the words');
    if (p.result) p.words.forEach((x, i) => { const b = tile(x, i, p.result); b.onclick = () => { words = p.words; result = p.result; pcm = p.pcm; d.append($('detail')); word(i, b); }; w.append(b); });
    else w.append(el('span', '', (p.text ? p.text + '  ' : '') + '/' + p.heard.map(x => S.IPA[x]).join('') + '/'), el('span', 'soft', p.poor ? 'This did not match well, so it is not counted.' : ''));
    a.onclick = () => { pcm = p.pcm; play(); };
    f.onclick = () => {
      const g = el('form', 'row'), t = el('input'), o = el('button', '', 'Compare again'); t.type = 'text'; t.id = 'fix' + n; t.value = p.text; t.setAttribute('aria-label', 'What you said in this part'); g.append(t, o); row.replaceWith(g); t.focus();
      g.onsubmit = async e => { e.preventDefault(); o.disabled = true; p.text = t.value.trim(); await learn([...new Set(tok(p.text).map(x => x.toLowerCase()).filter(x => !look(x)))]); park(); match(p); showTalk(); keepTalk(); };
    };
    row.append(a, f); d.append(w, row); B.append(d);
  });
}
const park = () => { $('detail').hidden = true; $('talk').before($('detail')); };
const lock = b => ['mPlay', 'mGiven', 'mFree', 'mTalk'].forEach(i => $(i).disabled = b);
// ---- history and focus
async function save(a) {
  a.id = 'a' + a.at; attempts = attempts.filter(x => x.id !== a.id); attempts.push(a); stats();
  if (db) try { const {id, ...d} = a; await db.doc('attempts/' + id).set(d); return; } catch { say($('msg').textContent + ' I could not save this attempt online, so it is kept in this browser.'); }
  store.set('attempts', [...store.get('attempts', []).filter(x => x.id !== a.id), a].slice(-300));
}
async function drop(a) {
  attempts = attempts.filter(x => x !== a); store.set('attempts', store.get('attempts', []).filter(x => x.id !== a.id)); stats();
  if (db) try { await db.doc('attempts/' + a.id).delete(); } catch {}
}
function stats() {
  const F = $('focus'), R = S.rank(attempts), top = R.find(s => s.bad >= 2 && s.rate >= .15); F.replaceChildren(); $('sounds').replaceChildren(); $('log').replaceChildren();
  if (!top) F.append(el('h2', '', attempts.length ? 'No repeated mistake yet' : 'Your sound to fix'), el('p', '', attempts.length ? 'Keep going. Once the same sound goes wrong twice, it shows here.' : 'Record a few sentences. The sound that would improve your speech the most will show here.'));
  else {
    F.className = 'focus'; const d = el('div'); F.append(el('div', 'big', S.IPA[top.p]), d);
    d.append(el('h2', '', 'Fix this sound first'), el('p', '', `It went wrong ${top.bad} of the ${top.n} times you needed it` + (top.top === '-' ? ', mostly by dropping it' : `, mostly turning into ${S.IPA[top.top]}`) + `. It is ${S.FREQ[top.p] < 1 ? 'under 1%' : 'about ' + Math.round(S.FREQ[top.p]) + '%'} of the sounds in everyday English.`), el('p', '', TIPS[top.p]), el('p', '', 'Words it went wrong in: ' + top.words.slice(0, 6).join(', ')));
    const b = el('button', '', 'Practise this sound'); b.onclick = () => { drill = {p: top.p, i: -1}; pick('given'); next(); scrollTo({top: 0, behavior: 'smooth'}); }; d.append(b);
  }
  if (!top) F.className = '';
  const bad = R.filter(s => s.bad).sort((a, b) => (b === top) - (a === top)); if (bad.length) $('sounds').append(el('h3', '', 'Sounds that went wrong, most useful to fix first'));
  bad.slice(0, 12).forEach(s => { const r = el('div', 's'), t = el('div'), i = el('i'); i.style.width = s.rate * 100 + '%'; t.append(i); r.append(el('b', '', S.IPA[s.p]), t, el('span', '', `${s.bad} of ${s.n} wrong`)); $('sounds').append(r); });
  const P = S.patterns(attempts.slice(-60)); if (P.length) { $('sounds').append(el('h3', '', 'Patterns across everything you have recorded')); P.slice(0, 6).forEach(p => $('sounds').append(patternRow(p))); }
  if (attempts.length) $('log').append(el('h3', '', 'Your attempts'));
  attempts.slice(-20).reverse().forEach(a => {
    const r = el('div', 'a'), d = el('div', '', (a.mode === 'talk' ? `Talk, ${clock(a.secs)}: ` : a.mode === 'place' ? `First reading, ${clock(a.secs)}: ` : '') + (a.text.length > 140 ? a.text.slice(0, 140) + '...' : a.text)), n = a.sounds.filter(x => x[3] === 'wrong').length, b = el('button', '', 'Remove');
    d.append(el('small', '', `${new Date(a.at).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}, ${a.sounds.length - n} of ${a.sounds.length} sounds right`)); b.onclick = () => drop(a); r.append(d, b); $('log').append(r);
  });
}
// ---- controls
const count = (t, p) => tok(t).reduce((n, w) => n + (look(w)?.[0].split(' ').filter(x => S.base(x) === p).length || 0), 0) / tok(t).length;
function next() {
  const list = drill ? all.slice().sort((a, b) => count(b, drill.p) - count(a, drill.p)).slice(0, 8) : SENTENCES[$('cat').value];
  const i = drill ? ++drill.i : list.indexOf(sentence) + 1; say(drill ? `Practising ${S.IPA[drill.p]}. Choose a topic to go back to normal sentences.` : ready ? 'Press Record and read it aloud.' : $('msg').textContent); setSentence(list[i % list.length]);
}
function pick(m) {
  mode = m; if (m !== 'play' && m !== 'place') Game.leave(); $('mPlay').classList.toggle('on', m === 'play'); $('mPlay').ariaPressed = m === 'play'; park(); talk = null; $('talk').hidden = true; $('talk').replaceChildren(); $('own').hidden = m === 'talk' || m === 'place'; $('mine').hidden = true;
  $('mTalk').classList.toggle('on', m === 'talk'); $('mTalk').ariaPressed = m === 'talk'; $('mGiven').classList.toggle('on', m === 'given'); $('mFree').classList.toggle('on', m === 'free'); $('mGiven').ariaPressed = m === 'given'; $('mFree').ariaPressed = m === 'free';
  $('next').hidden = $('cat').hidden = $('hear').hidden = !['given', 'play', 'place'].includes(m); $('txt').placeholder = m === 'free' ? 'What you meant to say' : 'Or type your own sentence';
}
$('mPlay').onclick = () => Game.home();
$('mGiven').onclick = () => { pick('given'); next(); };
$('mFree').onclick = () => { drill = null; pick('free'); token++; words = []; result = null; prob = null; $('detail').hidden = true; $('txt').value = ''; draw(); if (ready) say('Press Record and say one sentence.'); };
$('mTalk').onclick = () => { drill = null; pick('talk'); token++; words = []; result = null; prob = null; idle(); };
$('rec').onclick = record; $('hear').onclick = () => Game.model() || speak(sentence); $('mine').onclick = () => play(); $('next').onclick = next;
$('cat').onchange = () => { drill = null; next(); };
$('own').onsubmit = async e => { e.preventDefault(); const t = $('txt').value.trim(); if (!t) return; const again = mode === 'free' && prob; if (await setSentence(t, again)) again ? compare() : (pick('given'), say(ready ? 'Press Record and read it aloud.' : 'Loading the speech model')); };
$('cat').append(...Object.keys(SENTENCES).map(k => new Option(k, k)));

Game.start({place, levels: () => { drill = null; pick('play'); token++; }, count, el, say, store, audio, clear: () => { result = null; $('detail').hidden = true; draw(); }, setSentence, ready: () => ready, db: () => db, rank: () => S.rank(attempts), dense: p => all.slice().sort((a, b) => count(b, p) - count(a, p))});
saved = store.get('extraWords', {}); attempts = store.get('attempts', []); stats();
fetch('data/dict.json').then(r => r.json()).then(d => { DICT = d; Game.home(); }).catch(() => say('The dictionary did not load. Reload the page.', 1));
// ---- phones: ask for the microphone before the big download, because allowing it reloads the page
const phone = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /; wv\)/.test(navigator.userAgent) || (/iPhone|iPad|iPod/.test(navigator.userAgent) && !/Safari\//.test(navigator.userAgent)); // apps that show web pages often have no microphone
const LINK = location.href;
function notice(title, text, link, ...buttons) {
  const G = $('gate'), row = el('div', 'row'); G.replaceChildren(el('h2', '', title), el('p', '', text));
  if (link) { const a = el('input'); a.type = 'text'; a.readOnly = true; a.value = LINK; a.setAttribute('aria-label', 'Link to this page'); a.onclick = () => a.select(); G.append(a); }
  row.append(...buttons.map(([t, f], i) => { const b = el('button', i ? '' : 'main', t); b.onclick = () => f(b); return b; })); G.append(row); G.hidden = false; $('msg').textContent = ''; if (!worker) $('bar').hidden = true;
}
async function copyLink(b) { try { await navigator.clipboard.writeText(LINK); b.textContent = 'Copied'; } catch { const a = $('gate').querySelector('input'); a.select(); a.setSelectionRange(0, 999); let ok = false; try { ok = document.execCommand('copy'); } catch {} b.textContent = ok ? 'Copied' : 'Hold the link to copy it'; } }
function blocked() {
  if (!phone) return say('The microphone is not available here. Open this page in Chrome or Safari and allow the microphone.', 1);
  notice('No microphone here', 'Apps that open web pages often block the microphone. Copy this link and open it in Safari or Chrome. If you are already in the browser, allow the microphone for this site in its settings and reload.', 1, ['Copy the link', copyLink], ...(worker ? [] : [['Try here anyway', () => begin()]]));
  $('gate').scrollIntoView({block: 'center'});
}
async function allow(b) {
  b.disabled = true; store.set('micAsked', 1); route('play-and-record');
  try { (await navigator.mediaDevices.getUserMedia({audio: true})).getTracks().forEach(t => t.stop()); route('playback'); store.set('micOk', 1); begin(); }
  catch (e) { route('playback'); await new Promise(ok => setTimeout(ok, 2500)); b.disabled = false; store.set('micAsked', 0); blocked(); } // when it was just allowed, the page reloads before this
}
function boot() {
  if (!phone) return begin();
  if (inApp && !store.get('micOk', 0)) return blocked();
  if (store.get('starting', 0)) { store.set('starting', 0); return notice('This phone ran out of memory', 'The page closed while the speech model was starting. Close other tabs and apps, then try again. If it happens again, use a computer.', 0, ['Try again', () => begin()]); }
  if (store.get('micOk', 0) || store.get('micAsked', 0)) return begin();
  notice('Set up on this phone', 'First allow the microphone. Then the speech model downloads once, 122 MB, so Wi-Fi is best. Keep this page open until it is done.', 0, ['Allow the microphone', allow]);
}
function begin() { try {
  $('gate').hidden = true; $('bar').hidden = false; say('Loading the speech model'); if (phone) stayOn(true);
  worker = new Worker('engine.js');
  worker.onerror = e => { $('bar').hidden = true; say('The speech model could not start: ' + (e.message || 'blocked by this browser'), 1); };
  worker.onmessage = ({data: m}) => {
    if (m.type === 'progress') { $('bar').firstChild.style.width = m.got / m.size * 100 + '%'; say(`Loading the speech model, ${Math.round(m.got / 1e6)} of ${Math.round(m.size / 1e6)} MB. This is only slow the first time.`); }
    if (m.type === 'starting') { say('Starting the speech model'); if (phone) store.set('starting', 1); }
    if (m.type === 'ready' || m.type === 'dead') { store.set('starting', 0); stayOn(false); }
    if (m.type === 'ready') { map = m; ready = true; $('bar').hidden = true; setBusy(false); mode === 'place' ? say('Press Record when you are ready. It takes about a minute.') : mode === 'play' ? say(document.body.dataset.view === 'map' ? '' : 'Press Record and read it aloud.') : mode === 'talk' ? say('Press Record and start talking.') : say(mode === 'free' ? 'Press Record and say one sentence.' : 'Press Record and read it aloud.'); }
    if (m.type === 'dead') { $('bar').hidden = true; say('The speech model could not start: ' + m.message, 1); if (mode === 'place') Game.placeFailed(); }
    if (m.type === 'result') { wait[m.id].ok(m); delete wait[m.id]; }
    if (m.type === 'fail') { wait[m.id].no(Error(m.message)); delete wait[m.id]; }
  };
} catch (e) { say('The speech model could not start: ' + e.message, 1); } }
boot();
const use = n => window.claude?.use ? claude.use(n).catch(() => null) : Promise.resolve(null);
use('sample').then(x => sample = x); use('tts').then(x => tts = x);
use('db').then(async d => {
  if (!d) return;
  try {
    const q = await d.collection('attempts').orderBy('at', 'desc').limit(200).get(), got = q.docs.map(x => ({id: x.id, ...x.data()})), ids = new Set(got.map(a => a.id));
    const mine = attempts.filter(a => !ids.has(a.id)); db = d; Game.sync(d); attempts = [...got, ...mine].sort((a, b) => a.at - b.at); stats();
    for (const a of mine) { const {id, ...x} = a; await d.doc('attempts/' + id).set(x); } store.set('attempts', []);
  } catch { db = null; }
});
window.__test = {talk: () => talk, heard, state: () => ({sentence, result, attempts}), setSentence};
}
