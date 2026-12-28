/* PLAY — the game beside the sandbox. It has its own dummy, its own save and its own screen, and uses the same body, brain and learning.
   A round: guess, watch the fifty, see why, change one thing, let them practise. Nothing is acted out: every number is what really happened. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP, L = CM.Lines, challenge = CM.CHALLENGES.walk;
  const SLOT = 'crash-test-dummy/play', MUTE = 'crash-test-dummy/mute', FLAG = 4, STARS = [10, 25, 40], PRACTICE = 8; // seconds of practice between rounds
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* not remembered */ } return null; };
  const stage = new D.Stage($('g-stage'));
  let open = false, step = 'guess', training = null, crew = null, trials = [], lead = null, game = null, visit = 0, owed = 0, before = 0, guess = 25;

  /* ---------- Talking: speech bubbles always, voices if this computer has them ---------- */
  let turn = 0, timer = 0, mute = store(MUTE) === '1'; const said = {};
  const synth = window.speechSynthesis;
  /* Only voices stored on this computer, so nothing is ever sent anywhere. British ones first. */
  function voices() {
    const all = synth ? synth.getVoices().filter(v => v.localService && /^en/i.test(v.lang)) : [], gb = all.filter(v => /GB|UK/i.test(v.lang)), pool = gb.length ? gb : all;
    const find = names => { for (const n of names) { const v = pool.find(q => q.name.includes(n)); if (v) return v; } return null; };
    const prof = find(['Daniel', 'Arthur', 'Oliver', 'Grandpa', 'Reed']) || pool[0] || null;
    return { P: prof, D: find(['Eddy', 'Rocko', 'Oliver', 'Arthur'].filter(n => !prof || !prof.name.includes(n))) || pool.find(v => v !== prof) || prof };
  }
  const pick = (list, key) => { const i = said[key] === undefined ? 0 : (said[key] + 1) % list.length; said[key] = i; return list[i]; }; // works through the jokes in order, so none repeats too soon
  function hush() { turn++; clearTimeout(timer); if (synth) synth.cancel(); $('g-talk').classList.remove('prof', 'dummy'); }
  function talk(lines) {
    hush(); const mine = turn; let i = 0;
    const next = () => {
      if (mine !== turn) return; clearTimeout(timer);
      if (i >= lines.length) { $('g-talk').classList.remove('prof', 'dummy'); $('g-next').hidden = true; return; }
      const line = lines[i++], at = i; $('g-who').textContent = line.who === 'P' ? 'Professor' : 'Dummy'; $('g-line').textContent = line.text; $('g-next').hidden = i >= lines.length;
      $('g-talk').classList.toggle('prof', line.who === 'P'); $('g-talk').classList.toggle('dummy', line.who === 'D');
      const reading = 1400 + line.text.length * 62, on = () => { if (mine === turn && at === i) { clearTimeout(timer); timer = setTimeout(next, 350); } };
      const v = !mute && synth && voices()[line.who];
      if (v) { const u = new SpeechSynthesisUtterance(line.text); u.voice = v; u.lang = v.lang; u.pitch = line.who === 'P' ? 0.75 : 1.35; u.rate = line.who === 'P' ? 0.92 : 1; u.onend = on; synth.speak(u); talk.last = u; timer = setTimeout(next, reading * 2.2 + 2000); } // if a voice gets stuck, carry on anyway
      else timer = setTimeout(next, reading);
    };
    talk.next = () => { if (synth) synth.cancel(); next(); }; next();
  }

  /* ---------- The game ---------- */
  function start(saved) {
    training = new CM.Training(Math.floor(Math.random() * 1e9), challenge); game = { round: 1, stars: 0, guesses: 0, good: 0, last: null };
    if (saved) { training.restore(saved.brain); Object.assign(game, saved.game); }
    training.items = []; training.finish = FLAG;
  }
  function save() { if (training.best) store(SLOT, JSON.stringify({ game, brain: CM.Memory.pack(training) })); }
  function load() {
    try {
      const d = JSON.parse(store(SLOT) || 'null'), brain = d && CM.Memory.unpack(d.brain), g = d && d.game, n = v => Number.isInteger(v) && v >= 0;
      return brain && g && [g.round, g.stars, g.guesses, g.good].every(n) && g.stars <= 3 ? { brain, game: { round: g.round, stars: g.stars, guesses: g.guesses, good: g.good, last: n(g.last) ? g.last : null } } : null;
    } catch (e) { return null; }
  }
  function lineUp() { trials = training.jobs().map(j => new CM.Trial(j.genes, j.seed, challenge, j.help, false, j.coach, j.world, j.lesson, j.keep)); lead = trials[0]; }
  function show(next) { step = next; for (const s of ['guess', 'watch', 'result', 'practise']) $('g-' + s).hidden = s !== next; board(); }
  function board() {
    $('g-round').textContent = `Round ${game.round}`; $('g-gen').textContent = `Generation ${training.generation}`;
    $('g-cable').textContent = training.help > 0 ? `Harness ${Math.max(1, Math.round(training.help * 100))}%` : 'No harness';
    $('g-stars').textContent = '★'.repeat(game.stars) + '☆'.repeat(3 - game.stars); $('g-stars').setAttribute('aria-label', `${game.stars} of 3 stars`);
    $('g-score').textContent = game.guesses ? `Good guesses: ${game.good} of ${game.guesses}` : 'Good guesses: none yet';
    $('g-count').textContent = guess; $('g-hint').textContent = game.last === null ? 'Nobody has tried yet, so this is a wild guess.' : `Last round, ${game.last} made it.`;
  }
  function asking(lines) { lineUp(); show('guess'); talk(lines); }

  $('g-slide').oninput = () => { guess = +$('g-slide').value; board(); };
  $('g-go').onclick = () => { show('watch'); owed = 0; talk(pick(L.go, 'go')); };
  const across = () => trials.filter(t => t.scorer.crossed).length;
  async function finished() {
    const mine = visit, made = across(), off = Math.abs(made - guess), helped = trials[0].body.help > 0, results = trials.map(t => t.scorer.result());
    const stars = Math.min(helped ? 2 : 3, STARS.filter(s => made >= s).length), won = stars > game.stars;
    game.guesses++; if (off <= 5) game.good++; game.last = made; if (won) game.stars = stars;
    $('g-made').textContent = `${made} of 50 reached the flag`; $('g-off').textContent = off ? `You guessed ${guess}, so you were ${off} out.` : `You guessed ${guess}. Exactly right.`;
    const ends = {}; for (const t of trials) if (!t.scorer.crossed) ends[t.scorer.ending] = (ends[t.scorer.ending] || 0) + 1;
    const [why, most] = Object.entries(ends).sort((a, b) => b[1] - a[1])[0] || [];
    show('result'); for (const b of document.querySelectorAll('#g-advice button')) b.disabled = true;
    const mood = made === 0 ? 'none' : made < 25 ? 'few' : 'many', verdict = !off ? 'exact' : off <= 5 ? 'close' : guess > made ? 'high' : 'low';
    talk([...pick(L[mood], mood), ...pick(L[verdict], verdict), ...(most > (50 - made) / 2 && L.why[why] ? pick(L.why[why], why) : []),
      ...(won ? pick(L.star[stars], 'star' + stars) : made >= STARS[2] && helped ? pick(L.harness, 'harness') : []), ...(won && stars === 3 ? pick(L.end, 'end') : pick(L.coach, 'coach'))]);
    // The round you just watched is itself a generation of learning.
    const t = training, runs = await work(t.checks(results)); if (t !== training) return;
    t.absorb(results, runs); save(); if (mine !== visit) return;
    for (const b of document.querySelectorAll('#g-advice button')) b.disabled = false; board();
  }

  /* Attempts run on the spare processor cores, or here if the browser will not allow that. */
  async function work(jobs) {
    if (!jobs.length) return [];
    if (!crew && crew !== false) try { crew = new CM.Crew(); } catch (e) { crew = false; }
    if (crew) try { return await crew.run(jobs, 'walk'); } catch (e) { crew = false; }
    const out = []; for (const j of jobs) { out.push(CM.runJob(j, challenge)); if (out.length % 2 === 0) await new Promise(ok => setTimeout(ok)); } return out;
  }
  async function practise(advice) {
    const mine = visit, t = training; if (advice !== 'none') t.setCoach({ [advice]: Math.min(0.8, t.coach[advice] + 0.15) });
    show('practise'); talk([...pick(L.chosen[advice], advice), ...pick(L.learn, 'learn')]);
    const began = performance.now(), from = t.generation; let gone = 0;
    while (gone < PRACTICE || t.generation - from < 3) {
      const first = await work(t.jobs()), results = t.together(first, await work(t.more())), runs = await work(t.checks(results)); if (t !== training) return;
      t.absorb(results, runs); if (mine !== visit) return save();
      gone = (performance.now() - began) / 1000; $('g-bar').style.width = Math.min(100, gone / PRACTICE * 100) + '%'; $('g-done').textContent = `${t.generation - from} generations of practice so far. That is ${(t.generation - from) * 50} attempts.`; board();
    }
    game.round++; save(); $('g-bar').style.width = 0; $('g-done').textContent = ''; asking(pick(L.ask, 'ask'));
  }
  for (const b of document.querySelectorAll('#g-advice button')) b.onclick = () => practise(b.dataset.advice);

  function tick() {
    let running = 0;
    for (const t of trials) if (!t.done) { running++; t.step(); } else if ((t.flop = (t.flop || 0) + 1) < 150) t.step();
    if (!running && (trials.rest = (trials.rest || 0) + 1) > 60) finished();
  }
  function frame(now) {
    if (!open) return;
    const dt = Math.min(0.05, (now - before) / 1000 || 0); before = now;
    if (step === 'watch') {
      const until = performance.now() + 14;
      for (owed += dt; owed >= STEP && step === 'watch'; owed -= STEP) { tick(); if (performance.now() > until) { owed = 0; break; } }
      let far = null; for (const t of trials) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t;
      if (far && (lead.done ? lead.flop > 90 : far.scorer.distance > lead.scorer.distance + 0.6)) lead = far;
      const n = across(), text = `${n} there, ${trials.filter(t => t.done && !t.scorer.crossed).length} down, ${trials.filter(t => !t.done).length} still going`; if ($('g-live').textContent !== text) $('g-live').textContent = text;
    }
    const track = [-0.9, FLAG + 1.1], v = stage.view; // the whole track fits, so the picture never slides
    stage.draw({ trials, star: lead, ghosts: true, dt, level: challenge.level, floorPx: 46, line: { x: FLAG }, track, zoom: v ? Math.min(1, v.w / (track[1] - track[0]) / v.base) : 1 });
    requestAnimationFrame(frame);
  }

  /* ---------- The front door ---------- */
  function enter() {
    $('door').hidden = true; $('play').hidden = false; open = true; visit++; CM.Lab.sleep(true); before = performance.now();
    const saved = training ? null : load(), again = !!(training || saved); if (!training) start(saved);
    asking(pick(again ? L.back : L.welcome, again ? 'back' : 'welcome')); requestAnimationFrame(frame);
  }
  function door() { if (open) visit++; open = false; hush(); if (training) save(); CM.Lab.sleep(true); $('play').hidden = true; $('door').hidden = false; }
  function sandbox() { $('door').hidden = true; CM.Lab.sleep(false); }
  $('d-play').onclick = enter; $('d-lab').onclick = sandbox; $('g-exit').onclick = door; $('home').onclick = door;
  $('g-next').onclick = () => talk.next && talk.next();
  const showMute = () => { $('g-mute').textContent = mute ? 'Voices off' : 'Voices on'; $('g-mute').setAttribute('aria-pressed', String(!mute)); };
  $('g-mute').onclick = () => { mute = !mute; store(MUTE, mute ? '1' : '0'); if (mute && synth) synth.cancel(); showMute(); }; showMute();
  let sure = 0;
  $('g-again').onclick = () => {
    if (performance.now() > sure) { sure = performance.now() + 4000; $('g-again').textContent = 'Sure? He forgets it all'; setTimeout(() => { $('g-again').textContent = 'Start again'; }, 4000); return; }
    sure = 0; $('g-again').textContent = 'Start again'; visit++; try { localStorage.removeItem(SLOT); } catch (e) { /* nothing saved */ } start(null); $('g-bar').style.width = 0; asking(pick(L.welcome, 'welcome'));
  };
  window.addEventListener('pagehide', () => { if (synth) synth.cancel(); });
  if (synth) synth.getVoices(); // some browsers only fetch the list once asked
  if (location.hash === '#sandbox') sandbox(); else door();
  CM.playDebug = () => ({ step, training, trials, game, guess, crew, open, voices: voices() });
})(globalThis.CM);
