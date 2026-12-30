// The game around the practice: levels, points, stars, sounds and the parrot. app.js calls Game.start and Game.result.
const Game = (() => {
  const $ = i => document.getElementById(i), PER = 5;
  // Two levels per topic from its own sentences, then one built from the sound the player misses most
  const LEVELS = Object.entries(SENTENCES).flatMap(([unit, list], u) => [0, 1, 2].map(k => ({id: `u${u}-${k}`, unit, k, list: k < 2 ? list.slice(k * PER, k * PER + PER) : null})));
  LEVELS.push({id: 'm-0', unit: 'Melody', k: 3, list: TUNES.map(t => t.text)}); // each sentence twice: first the sounds, then the melody
  let MODEL = {}, voice; // the reference recordings: pitch lines and audio
  let A, P = {stars: {}, points: 0, days: [], place: null}, skipped = false, R = null, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, mute = false, timer, saving = Promise.resolve();
  const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const streak = () => { const s = new Set(P.days), d = new Date(); let n = 0; if (!s.has(today(d))) d.setDate(d.getDate() - 1); while (s.has(today(d))) { n++; d.setDate(d.getDate() - 1); } return n; };
  const plan = () => P.place?.plan || [], weak = () => P.place?.weak || [], at = id => LEVELS.findIndex(l => l.id === id);
  const target = i => { const w = weak(), top = A.rank().find(s => s.bad); return w.length ? w[Math.floor(i / 3) % w.length].p : top ? top.p : ['TH', 'R', 'V', 'IH', 'L'][Math.floor(i / 3)]; };
  // the levels picked from the first reading come first, then the rest in order
  const following = () => { const p = plan().map(at).find(i => i >= 0 && !P.stars[LEVELS[i].id]); return p ?? LEVELS.findIndex((l, i) => open(i) && !P.stars[l.id]); };
  const open = i => i === 0 || LEVELS[i].k === 3 || plan().includes(LEVELS[i].id) || P.stars[LEVELS[i].id] > 0 || P.stars[LEVELS[i - 1].id] > 0;
  const el = (t, c, x) => A.el(t, c, x);

  // ---- sounds, made on the spot
  function tone(f, at, len, type = 'triangle', vol = .16, to) {
    const c = A.audio(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + .02);
  }
  const SFX = {
    tap: () => tone(520, 0, .07, 'sine', .1),
    good: () => [523, 659].forEach((f, i) => tone(f, i * .09, .22)),
    perfect: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .08, .32)); [2093, 2637, 3136].forEach((f, i) => tone(f, .34 + i * .06, .18, 'sine', .05)); },
    again: () => { tone(330, 0, .2, 'sine', .14, 290); tone(262, .17, .3, 'sine', .14, 225); },
    level: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, i * .12, .2, 'square', .05)); [523, 659, 784, 1047].forEach(f => tone(f, .52, .9, 'triangle', .09)); },
  };
  const play = n => { if (!mute) try { A.audio().resume(); SFX[n](); } catch {} };

  // ---- the parrot
  const BIRD = `<svg class="bird" viewBox="0 0 200 220" role="img" aria-label="Parrot"><ellipse class="shade" cx="100" cy="207" rx="52" ry="8"/><g class="all">
   <path fill="#0b7a75" d="M112 150c22 18 34 38 38 58-16-4-34-18-46-40z"/><path fill="#1f4fbf" d="M100 156c14 18 20 36 20 54-14-8-26-26-30-46z"/>
   <path fill="#d92332" d="M52 92c0-44 24-72 54-72 32 0 50 28 50 66 0 56-22 98-54 98S52 146 52 92z"/><path fill="#b01526" d="M106 184c32 0 50-42 50-98 0-20-5-37-14-49 6 60-6 116-52 143 5 3 10 4 16 4z"/>
   <path fill="#fff7e0" d="M58 92c-6-28 8-48 30-48 20 0 30 16 28 36-2 24-18 36-34 34-12-1-21-9-24-22z"/>
   <g class="crest"><path fill="#ffb000" d="M96 24c-6-14 0-22 8-24 0 10 4 16 6 22zM112 22c0-12 8-18 16-17-4 8-4 14-6 20z"/></g>
   <g class="eye"><circle cx="86" cy="70" r="12" fill="#fff"/><circle class="pup" cx="83" cy="70" r="7" fill="#1d1a10"/><circle cx="80.500" cy="67" r="2.300" fill="#fff"/></g>
   <path class="low" fill="#3a3428" d="M44 104c6 12 16 16 26 12l4-14z"/><path fill="#1d1a10" d="M76 78c-24-4-44 8-44 34 8-8 16-10 26-8 10 1 18-6 18-26z"/><path fill="#5a5240" d="M66 82c-14 1-24 8-28 20 8-10 17-14 28-15z"/>
   <g class="wing"><path fill="#ffb000" d="M124 88c24 6 34 34 26 74-22-8-36-34-34-60 1-8 4-13 8-14z"/><path fill="#0b7a75" d="M122 112c10 16 20 24 32 28-1 8-2 15-4 22-20-8-32-28-34-50z"/><path fill="#1f4fbf" d="M122 136c8 12 18 18 30 20l-2 10c-14-5-24-16-28-30z"/></g>
   <path fill="none" stroke="#3a3428" stroke-width="6" stroke-linecap="round" d="M88 182v20m-10 2h20M114 182v20m-10 2h20"/></g></svg>`;
  const mood = (m, ms) => { const b = $('bird'); b.dataset.m = ''; void b.offsetWidth; b.dataset.m = m; clearTimeout(mood.t); if (ms) mood.t = setTimeout(() => b.dataset.m = '', ms); };

  // ---- confetti made of phonetic symbols
  function burst(n) {
    if (calm) return; const c = $('confetti'), g = c.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, t0 = performance.now(), sy = 'θʃæŋɹʊðʒəɪʌɔ', col = ['#d92332', '#1f4fbf', '#0b7a75', '#ff7a1a', '#ffffff'];
    c.width = W * k; c.height = H * k; c.hidden = false; g.scale(k, k); g.textAlign = 'center'; const id = burst.id = (burst.id || 0) + 1;
    const p = Array.from({length: n}, (_, i) => ({x: W * (i % 2 ? .1 : .9), y: H * .75, vx: (i % 2 ? 1 : -1) * (120 + Math.random() * W * .7), vy: -500 - Math.random() * 600, r: Math.random() * 6, w: (Math.random() - .5) * 9, s: 16 + Math.random() * 24, ch: sy[i % sy.length], c: col[i % col.length]}));
    (function f(now) {
      if (id !== burst.id) return; const t = (now - t0) / 1000; g.clearRect(0, 0, W, H); if (t > 2.6) { c.hidden = true; return; }
      for (const q of p) { g.save(); g.globalAlpha = Math.min(1, (2.6 - t) * 2); g.translate(q.x + q.vx * t * (1 - t * .15), q.y + q.vy * t + 520 * t * t); g.rotate(q.r + q.w * t); g.fillStyle = q.c; g.font = `700 ${q.s}px Andika,sans-serif`; g.fillText(q.ch, 0, 0); g.restore(); }
      requestAnimationFrame(f);
    })(t0);
  }

  // ---- saving
  function load(d) { // joins what this browser and the database know, never losing progress
    if (!d) return; for (const k in d.stars || {}) P.stars[k] = Math.max(P.stars[k] || 0, d.stars[k]);
    if (d.place && (!P.place || d.place.at > P.place.at)) P.place = d.place;
    P.points = Math.max(P.points, d.points || 0); P.days = [...new Set([...P.days, ...(d.days || [])])].sort().slice(-400);
  }
  function save() { const d = {stars: {...P.stars}, points: P.points, days: [...P.days], place: P.place}; A.store.set('game', d); saving = saving.then(() => A.db()?.doc('game/progress').set(d)).catch(() => {}); }

  // ---- the map
  const starRow = n => { const s = el('span', 'stars'); s.setAttribute('aria-label', `${n} of 3 stars`); s.innerHTML = [1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i <= n ? 'full' : ''}"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.300 6.700L12 17.500l-6 3.300 1.300-6.700-5-4.600 6.800-.8z"/></svg>`).join(''); return s; };
  function tally() {
    const n = streak(), s = Object.values(P.stars).reduce((a, b) => a + b, 0);
    $('tally').replaceChildren(...[[P.points, P.points === 1 ? 'point' : 'points'], [n, n === 1 ? 'day in a row' : 'days in a row'], [s, `of ${LEVELS.length * 3} stars`]].map(([a, b]) => { const d = el('div'); d.append(el('b', '', a), ' ' + b); return d; }));
  }
  const title = (l, i) => l.k === 3 ? 'Stress and endings' : l.k === 2 ? 'Your sounds' : `Level ${i + 1}`;
  const WAVE = '<svg class="wave" viewBox="0 0 40 24"><path d="M3 17c5 0 6-13 12-13s6 14 12 14 6-9 10-12"/></svg>';
  function node(i, now, pre) {
    const l = LEVELS[i], mine = plan().includes(l.id), b = el('button', 'node' + (i === now ? ' now' : '') + (l.k >= 2 ? ' own' : '') + (P.stars[l.id] ? ' done' : '')), can = open(i), name = title(l, i);
    b.id = pre + l.id; b.disabled = !can; b.setAttribute('aria-label', `${l.unit}, ${name}${mine ? ', picked for you' : ''}${can ? '' : ', locked'}`);
    const face = el('span', 'face'); if (l.k === 3) face.innerHTML = WAVE; else if (can) face.textContent = l.k === 2 ? Score.IPA[target(i)] : i + 1; else face.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0110 0v3h1.500v11h-13V10zm2.500 0h5V7a2.500 2.500 0 00-5 0z"/></svg>';
    b.append(face, el('span', 'nm', i === now ? 'Start' : name), starRow(P.stars[l.id] || 0)); b.onclick = () => begin(i); return b;
  }

  // ---- the first reading
  function intro() {
    R = null; clearTimeout(timer); A.place(); document.body.dataset.view = 'intro'; $('sheet').hidden = true; $('detail').hidden = true; $('bird').dataset.m = '';
    $('hello').textContent = 'Read this paragraph aloud. I will guess your accent and pick your levels.'; $('later').hidden = !P.place && !skipped; $('later').textContent = P.place ? 'Back to levels' : 'Skip for now'; scrollTo(0, 0);
  }
  function placeFailed() { mood('no', 1200); play('again'); $('later').hidden = false; if (!P.place) $('later').textContent = 'Skip for now'; }
  // the accent guess, which the reader can confirm or correct
  function accentCard(list) {
    const d = el('div'), [a, b, c] = list, sure = a.p >= Accent.sure(), maybe = a.p >= Accent.maybe(), ask = el('div', 'row'), other = el('select'); d.id = 'accent';
    const kind = x => x.native ? `${x.name} English` : x.name, title = el('h2', '', sure ? (a.native ? `You sound like you grew up with ${kind(a)}` : `I hear ${/^[AEIOU]/.test(a.name) ? 'an' : 'a'} ${a.name} accent`) : maybe ? `My best guess is ${kind(a)}` : 'Your accent is hard to place');
    d.append(title, el('p', '', sure ? `People from ${a.where} often sound like this. Did I get it right?` : maybe ? `I am not sure. It could also be ${kind(b)}, or ${kind(c)}. Which one is it?` : `The closest I found are ${kind(a)}, ${kind(b)} and ${kind(c)}. Is it one of them?`));
    const done = (id, name) => { P.place.accent.said = id; save(); ask.remove(); title.textContent = id === a.id ? 'I guessed your accent!' : 'Thank you for telling me'; d.querySelector('p').textContent = id === a.id ? `${name} it is.` : id === '?' ? 'That one is not on my list yet.' : `${name} it is. I will remember that.`; if (id === a.id) { play('perfect'); burst(50); mood('yes', 1800); } else play('tap'); };
    [a, b, c].forEach(x => ask.append(btn(kind(x), () => done(x.id, kind(x)))));
    other.setAttribute('aria-label', 'Another accent'); other.append(new Option('Something else', '')); const rest = Accent.all().filter(x => ![a, b, c].some(y => y.id === x.id)).sort((x, y) => kind(x).localeCompare(kind(y))); rest.forEach(x => other.append(new Option(kind(x), x.id))); other.append(new Option('Not on this list', '?'));
    other.onchange = () => { if (other.value) done(other.value, other.selectedOptions[0].textContent); }; ask.append(other);
    d.append(ask, el('p', 'small', 'This is a guess from your voice, made on this device. It can be wrong, and it does not change your levels.')); return d;
  }
  function placed(r) {
    if (document.body.dataset.view !== 'intro') return;
    const w = r.rank.filter(s => s.bad >= 2 && s.rate >= .2).slice(0, 4).map(s => ({p: s.p, bad: s.bad, n: s.n, said: s.top, words: s.words.slice(0, 4), gain: s.impact}));
    // how much each level uses the sounds that went wrong; the plan mixes the best sentence levels with a level made for each of the two worst sounds
    const fit = LEVELS.map((l, i) => ({id: l.id, i, s: l.list && l.k < 3 ? w.reduce((n, x) => n + x.gain * l.list.reduce((m, t) => m + A.count(t, x.p), 0), 0) : 0})).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
    P.place = {at: r.at, right: r.right, total: r.total, weak: w, plan: w.length ? (own => [own[0], fit[0]?.id, own[1], fit[1]?.id, fit[2]?.id].filter(Boolean).slice(0, 4))(w.slice(0, 2).map((_, k) => LEVELS[k * 3 + 2].id)) : []}; if (!P.days.includes(today())) P.days.push(today()); if (r.accent) P.place.accent = {guess: r.accent.slice(0, 3).map(c => [c.id, +c.p.toFixed(2)])}; save();
    A.levels(); document.body.dataset.view = 'plan'; $('hello').textContent = w.length ? (w.length === 1 ? 'I found the sound to work on' : `I found ${w.length} sounds to work on`) : 'No sound went wrong twice. Lovely reading!';
    const E = $('plan'), row = el('div', 'row'), next = following(); E.replaceChildren(el('p', '', `${r.right} of ${r.total} sounds were right.` + (r.skipped ? ` I left out ${r.skipped} ${r.skipped === 1 ? 'word' : 'words'} that I could not match.` : ''))); if (r.accent) E.prepend(accentCard(r.accent));
    w.forEach(x => { const d = el('div', 'weak'), t = el('div'); t.append(el('strong', '', `${x.bad} of ${x.n} times` + (x.said === '-' ? ', often left out' : `, often heard as ${Score.IPA[x.said]}`)), el('span', '', 'In ' + x.words.join(', ')), el('span', '', TIPS[x.p])); d.append(el('b', '', Score.IPA[x.p]), t); E.append(d); });
    if (w.length) { const p = el('div', 'path four'); plan().forEach(id => p.append(node(at(id), next, 'pick-'))); E.append(el('h2', '', 'Your levels'), p); }
    row.append(btn(w.length ? 'Start my first level' : 'Start level 1', () => begin(next), 1), btn('See all levels', map)); E.append(row); tally(); mood('party'); play('level'); burst(80); scrollTo(0, 0);
  }
  const home = () => P.place || skipped ? map() : intro();

  function map() {
    A.levels(); R = null; clearTimeout(timer); document.body.dataset.view = 'map'; $('tune').hidden = true; $('sheet').hidden = true; $('detail').hidden = true; tally(); $('bird').dataset.m = '';
    const now = following(), M = $('map'); M.replaceChildren();
    $('hello').textContent = now < 0 ? 'You finished every level. Go back for more stars.' : plan().some(id => !P.stars[id]) ? 'Your next level is picked for you.' : now === 0 ? 'Read each sentence aloud and try to get every sound right.' : 'Ready for the next level?';
    if (plan().length) { const row = el('div', 'unit'), path = el('div', 'path four'), side = el('div'), redo = el('button', 'small', 'Read the paragraph again'); redo.onclick = A.place2; side.append(el('h2', '', 'Picked for you'), el('p', '', 'For ' + weak().map(w => Score.IPA[w.p]).join('  ')), redo); plan().forEach(id => path.append(node(at(id), now, 'plan-'))); row.append(side, path); M.append(row); }
    { const i = at('m-0'), row = el('div', 'unit'), path = el('div', 'path one'), side = el('div'); side.append(el('h2', '', 'Melody'), el('p', '', 'Get the sounds right, then say it again with the right tune.')); path.append(node(i, now, 'node-')); row.append(side, path); M.append(row); }
    Object.keys(SENTENCES).forEach((u, k) => {
      const row = el('div', 'unit'), path = el('div', 'path'); row.append(el('h2', '', u), path);
      LEVELS.forEach((l, i) => {
        if (l.unit === u) path.append(node(i, now, 'node-'));
      }); M.append(row);
    });
    A.say(A.ready() ? '' : $('msg').textContent);
  }

  // ---- a level
  function begin(i) {
    const l = LEVELS[i]; let list = l.list, sound = null;
    if (!list) { sound = target(i); list = A.dense(sound).slice(0, PER); }
    play('tap'); A.levels(); R = {i, list, n: 0, best: Array(list.length).fill(0), tries: 0, combo: 0, points: 0, sound, tunes: l.k === 3 ? TUNES : null, sing: false}; if (R.tunes) models(); document.body.dataset.view = 'round'; ask(); scrollTo(0, 0);
  }
  async function ask() {
    $('sheet').hidden = true; $('tune').hidden = true; R.tries = 0; R.sing = false; progress(); $('rec').textContent = 'Record';
    const want = R; await A.setSentence(R.list[R.n]); if (R !== want) return;
    if (R.tunes) { A.say(!A.ready() ? $('msg').textContent : `${R.tunes[R.n].cue} First get the sounds right. Press Record and read it aloud.`); return; }
    A.say(!A.ready() ? $('msg').textContent : R.sound && !R.n ? `This level is full of ${Score.IPA[R.sound]}, ${weak().length || A.rank().some(s => s.bad) ? 'a sound you often miss' : 'a tricky one'}. Press Record and read it aloud.` : 'Press Record and read it aloud.');
  }
  function progress() { $('prog').firstChild.style.width = (R.n + (R.sing ? .5 : 0)) / R.list.length * 100 + '%'; $('prog').setAttribute('aria-valuenow', R.n); $('combo').textContent = R.combo > 1 ? `${R.combo} perfect in a row` : `${R.n + 1} of ${R.list.length}`; $('combo').classList.toggle('hot', R.combo > 1); }
  function step() { clearTimeout(timer); if (!R) return; R.n++; $('prog').firstChild.style.width = R.n / R.list.length * 100 + '%'; R.n < R.list.length ? ask() : finish(); }
  const btn = (t, f, main) => { const b = el('button', main ? 'main' : '', t); b.onclick = f; return b; };
  function sheet(kind, title, text, buttons) {
    const s = $('sheet'), row = el('div', 'row'); row.append(...buttons); s.className = kind; s.replaceChildren(el('strong', '', title), el('p', '', text), row); s.hidden = false; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = '';
  }
  // r is null when the recording could not be compared with the sentence
  function result(r) {
    if (!R || document.body.dataset.view !== 'round') return;
    if (!r) { mood('no', 1200); play('again'); return; }
    if (R.tunes) return first(r);
    const n = r.sounds.length, bad = r.sounds.filter(s => s.ok === 'wrong').length, share = (n - bad) / n, stars = !bad ? 3 : share >= .9 ? 2 : share >= .8 ? 1 : 0;
    const before = R.best[R.n]; R.best[R.n] = Math.max(before, stars); R.tries++;
    const worth = [0, 5, 10, 20]; let won = Math.max(0, worth[stars] - worth[before]);
    if (stars === 3) { R.combo++; if (R.combo > 1 && won) won += Math.min(25, 5 * (R.combo - 1)); } else R.combo = 0;
    R.points += won; P.points += won; if (!P.days.includes(today())) P.days.push(today()); save(); progress(); A.say('');
    const plus = won ? `Plus ${won} points.` : '';
    if (stars === 3) {
      document.querySelectorAll('#line .w').forEach((w, i) => { w.style.animationDelay = i * 60 + 'ms'; w.classList.add('hop'); });
      mood('yes', 2200); play('perfect'); burst(60 + 20 * Math.min(R.combo, 4)); sheet('win', ['Perfect!', 'Every sound right!', 'Spot on!', 'Beautiful!'][(R.n + R.tries) % 4], `All ${n} sounds. ${plus}`, [btn('Continue', step, 1)]);
      timer = setTimeout(step, 2600);
    } else if (stars) { mood('yes', 1200); play('good'); sheet('ok', 'Nearly there', `${bad} ${bad === 1 ? 'sound' : 'sounds'} to fix. ${plus} Record again for a perfect score, or move on.`, [btn('Move on', step)]); }
    else { mood('no', 1500); play('again'); sheet('miss', 'Not yet', `${bad} sounds to fix. Listen, then record it again.`, [btn('Hear it', () => $('hear').click()), ...(R.tries > 1 ? [btn('Skip for now', step)] : [])]); }
    if (stars < 3) $('rec').textContent = 'Try again';
  }
  // ---- the melody level
  function models() { // loads the reference lines once, and each recording when it is needed
    if (!MODEL.nine) fetch('data/melody.json').then(x => x.json()).then(d => { MODEL = d; if (R?.sing) draw(R.sung); }).catch(() => {});
  }
  async function model() { // plays the reference recording. The computer voice of the browser is the fallback.
    const id = R.tunes[R.n].id, m = MODEL[id] || {}, c = A.audio(); c.resume();
    try { m.sound ||= await c.decodeAudioData(await (await fetch(`data/melody/${id}.mp3`)).arrayBuffer()); try { voice?.stop(); } catch {} voice = c.createBufferSource(); voice.buffer = m.sound; voice.connect(c.destination); voice.start(); } catch { A.say('The example did not load. Check your connection and try again.', 1); }
  }
  // first pass: the sounds
  function first(r) {
    const n = r.sounds.length, bad = r.sounds.filter(s => s.ok === 'wrong').length, good = (n - bad) / n >= .8; R.tries++;
    if (good) { const won = R.tries === 1 || !R.paid ? 5 : 0; R.paid = 1; R.points += won; P.points += won; if (!P.days.includes(today())) P.days.push(today()); save(); mood('yes', 1200); play('good'); sheet('ok', bad ? 'Good sounds' : 'Every sound right!', `${n - bad} of ${n} sounds. Now say the same sentence with its melody.`, [btn('Now the melody', second, 1)]); $('rec').textContent = 'Try again'; }
    else { mood('no', 1500); play('again'); sheet('miss', 'Not yet', `${bad} sounds to fix. Listen, then record it again.`, [btn('Hear it', () => $('hear').click()), ...(R.tries > 1 ? [btn('Go on to the melody', second)] : [])]); $('rec').textContent = 'Try again'; }
  }
  function second() { // second pass: the melody
    clearTimeout(timer); $('sheet').hidden = true; R.sing = true; R.tries = 0; R.paid = 0; R.sung = null; progress(); A.clear(); $('mine').hidden = true; $('rec').textContent = 'Record'; const t = R.tunes[R.n];
    if (t.hit != null) $('line').children[t.hit]?.classList.add('hit'); $('line').classList.toggle('up', t.end > 0); draw(null); A.say(A.ready() ? 'Listen, then press Record.' : $('msg').textContent); model();
  }
  function sung(r) {
    if (!R?.sing) return; const t = R.tunes[R.n], w = R.list[R.n].split(' ').map(x => x.replace(/[^\w']/g, '')), badS = r.stress === false, badE = !r.end, stars = badS && badE || (t.hit == null && badE) ? 0 : badS || badE ? 1 : 3;
    const before = R.best[R.n], worth = [0, 5, 10, 20]; R.best[R.n] = Math.max(before, stars); R.tries++; R.sung = r.shape; draw(r.shape);
    const won = Math.max(0, worth[stars] - worth[before]); R.points += won; P.points += won; R.combo = stars === 3 ? R.combo + 1 : 0; save(); progress(); $('combo').textContent = `${R.n + 1} of ${R.list.length}`; A.say('');
    const say = [badS ? `"${w[r.top]}" stood out most. It should be "${w[t.hit]}": make it higher, louder and longer, and keep the other words small.` : t.hit != null ? `"${w[t.hit]}" stood out, as it should.` : '',
      badE ? (t.end > 0 ? 'Your voice did not climb at the end, so it sounds like a statement. Let the last word go up.' : 'Your voice went up at the end, so it sounds unsure. Let the last word drop.') : r.turn === 0 ? 'The ending was close enough.' : t.end > 0 ? 'Your voice rose at the end, as it should.' : 'Your voice dropped at the end, as it should.',
      r.flat ? 'The whole sentence was rather flat. Let your voice move more, like the blue line.' : ''].filter(Boolean).join(' ');
    const on = btn(R.n + 1 < R.list.length ? 'Next sentence' : 'Finish', step, 1);
    if (stars === 3) { mood('yes', 2200); play('perfect'); burst(70); sheet('win', r.flat ? 'Right tune, a bit flat' : ['That sounds right!', 'Lovely tune!', 'You nailed it!'][R.n % 3], `${say}${won ? ` Plus ${won} points.` : ''}`, [on]); }
    else if (stars) { mood('no', 1200); play('good'); sheet('ok', 'Half right', say, [btn('Hear the example', model), btn('Move on', step)]); }
    else { mood('no', 1500); play('again'); sheet('miss', 'Not yet', say, [btn('Hear the example', model), ...(R.tries > 1 ? [btn('Skip for now', step)] : [])]); }
    $('rec').textContent = 'Try again'; $('ctl').scrollIntoView({block: 'end', behavior: calm ? 'auto' : 'smooth'});
  }
  // Two lines over the words: the example in blue, the player in red. Each word gets the same space in both, so the shapes can be compared.
  function draw(mine) {
    const B = $('tune'), t = R.tunes[R.n], m = MODEL[t.id]; B.hidden = false; const tip = el('p', 'tip'); tip.append(el('b', '', t.cue), ' ' + t.how); B.replaceChildren(tip); if (!m) return;
    const words = R.list[R.n].split(' '), W = Math.max(260, B.clientWidth - 32), H = 210, top = 14, low = 164, NS = 'http://www.w3.org/2000/svg', s = (n, a, x) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; return e; };
    const size = words.map((w, i) => Math.max(m.shape[i].len, w.length * 7 + 4)), sum = size.reduce((a, b) => a + b, 0), at = size.reduce((a, b) => [...a, a[a.length - 1] + b / sum * W], [0]);
    const all = [...m.shape, ...(mine || [])].flatMap(w => w.pts.map(p => p[1])), hi = Math.min(16, Math.max(6, ...all)), lo = Math.max(-14, Math.min(-5, ...all)), y = v => low - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (low - top);
    const g = s('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Pitch of the example${mine ? ' and of your voice' : ''}, word by word. ${t.how}`});
    words.forEach((w, i) => { if (i === t.hit) g.append(s('rect', {x: at[i] + 1, y: 0, width: at[i + 1] - at[i] - 2, height: H, rx: 10, class: 'band'})); g.append(s('text', {x: (at[i] + at[i + 1]) / 2, y: H - 12, 'text-anchor': 'middle', class: i === t.hit ? 'big' : ''}, w)); });
    const line = (shape, cls) => { const P = shape.flatMap((w, i) => w.pts.map(p => [at[i] + (p[0] * .9 + .05) * (at[i + 1] - at[i]), y(p[1]), i, p[0]])); if (!P.length) return; let solid = '', gap = '';
      P.forEach((p, i) => { const q = P[i - 1], far = q && (p[2] !== q[2] || p[3] - q[3] > .15 || Math.abs(p[1] - q[1]) > 24); solid += (!q || far ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); if (far) gap += `M${q[0].toFixed(1)} ${q[1].toFixed(1)}L${p[0].toFixed(1)} ${p[1].toFixed(1)}`; });
      g.append(s('path', {d: gap, class: cls + ' gap'}), s('path', {d: solid, class: cls})); };
    line(m.shape, 'ex'); if (mine) line(mine, 'me');
    const key = el('div', 'key'); key.append(el('span', 'ex', 'Example')); if (mine) key.append(el('span', 'me', 'You')); key.append(el('span', '', 'Higher line, higher voice')); B.append(key, g);
  }
  function finish() {
    const l = LEVELS[R.i], avg = R.best.reduce((a, b) => a + b, 0) / R.best.length, stars = avg >= 2.6 ? 3 : avg >= 1.8 ? 2 : 1, perfect = R.best.filter(b => b === 3).length, got = R.points, i = R.i;
    P.stars[l.id] = Math.max(P.stars[l.id] || 0, stars); save(); document.body.dataset.view = 'end'; $('tune').hidden = true; $('sheet').hidden = true; $('detail').hidden = true; tally();
    const nx = following(), E = $('end'), row = el('div', 'row'); row.append(...(nx < 0 ? [] : [btn('Next level', () => begin(nx), 1)]), btn('Play again', () => begin(i)), btn('All levels', map));
    E.replaceChildren(el('h2', '', l.k === 3 ? 'Stress and endings complete' : l.k === 2 ? `${Score.IPA[R.sound]} level complete` : `Level ${i + 1} complete`), starRow(stars), el('p', '', `${perfect} of ${R.best.length} sentences ${l.k === 3 ? 'with the right melody' : 'perfect'}. You won ${got} points${streak() > 1 ? ` and practised ${streak()} days in a row` : ''}.`), row);
    R = null; mood('party'); play('level'); burst(stars * 60); A.say(''); scrollTo(0, 0);
  }
  return {
    start(a) {
      A = a; A.place2 = () => { play('tap'); intro(); }; $('later').onclick = () => { skipped = true; map(); }; mute = A.store.get('mute', false); $('bird').innerHTML = BIRD; load(A.store.get('game', null));
      const m = $('mute'), show = () => { m.textContent = mute ? 'Sound is off' : 'Sound is on'; m.ariaPressed = !mute; }; m.onclick = () => { mute = !mute; A.store.set('mute', mute); show(); play('tap'); }; show();
      $('quit').onclick = () => { play('tap'); map(); };
    },
    async sync(db) { try { const s = await db.doc('game/progress').get(); if (s.exists) { load(s.data()); A.store.set('game', P); } const v = document.body.dataset.view; if (v === 'map' || (v === 'intro' && P.place && !$('quit').disabled)) map(); else tally(); } catch {} },
    tune: () => R?.sing ? R.tunes[R.n] : null, sung, model: () => { if (!R?.tunes) return false; model(); return true; },
    map, home, placed, placeFailed, result, leave() { clearTimeout(timer); R = null; $('tune').hidden = true; document.body.dataset.view = ''; $('sheet').hidden = true; }, mood: m => { if (document.body.dataset.view) mood(m); }, hold: () => clearTimeout(timer),
    busy: b => { $('quit').disabled = $('later').disabled = b; $('sheet').querySelectorAll('button').forEach(x => x.disabled = b); if (b) clearTimeout(timer); },
  };
})();
