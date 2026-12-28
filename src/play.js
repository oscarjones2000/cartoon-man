/* PLAY — the game beside the sandbox. It has its own dummy, its own save and its own screen, and uses the same body, brain and learning.
   A round: guess, watch the fifty, see why, change one thing, let them practise. Nothing is acted out: every number is what really happened. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP, L = CM.Lines, challenge = CM.CHALLENGES.walk;
  const SLOT = 'crash-test-dummy/play', MUTE = 'crash-test-dummy/mute', STARS = [10, 25, 40], ENOUGH = 2, // stars that open the next level
     PRACTICE = 6, PACE = 0.7; // generations of practice between rounds, the same on every computer, and the least seconds each one is shown for
  /* THE LEVELS. boxes: [metres from the start, height and length in metres]. The same dummy goes through them all and keeps what he has learned.
     Try a new one out before adding it: he could not learn the ramp at all. */
  const LEVELS = [
    { name: 'The flag', flag: 4, boxes: [] },
    { name: 'The small box', flag: 4.5, boxes: [[2.5, 0.12]] },
    { name: 'Two boxes', flag: 5.5, boxes: [[2.3, 0.1], [4, 0.15]] },
  ];
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* not remembered */ } return null; };
  const stage = new D.Stage($('g-stage'));
  let open = false, step = 'guess', training = null, crew = null, trials = [], lead = null, game = null, visit = 0, owed = 0, before = 0, guess = 25;

  /* ---------- Talking: speech bubbles always, voices if this computer has them ---------- */
  let marking = false;
  LEVELS.forEach((v, i) => { const b = document.createElement('button'); b.textContent = i + 1; b.setAttribute('aria-label', `Level ${i + 1}, ${v.name}`); b.onclick = () => { if (i !== game.level) goTo(i); }; $('g-levels').append(b); });
  $('g-up').onclick = () => goTo(game.level + 1);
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
    training = new CM.Training(Math.floor(Math.random() * 1e9), challenge); game = { level: 0, round: 1, stars: LEVELS.map(() => 0), guesses: 0, good: 0, last: null };
    if (saved) { training.restore(saved.brain); Object.assign(game, saved.game); }
    build();
  }
  function build() { // lay out this level's track
    const v = LEVELS[game.level]; training.items = []; for (const [x, size] of v.boxes) training.addItem('box', x, size, size); training.setFinish(v.flag);
  }
  const isOpen = i => i === 0 || game.stars[i - 1] >= ENOUGH || game.stars[i] > 0;
  function goTo(i) { visit++; game.level = i; game.last = null; game.asked = null; build(); training.stirNext = 0.05; $('g-bar').style.width = 0; $('g-done').textContent = ''; save(); asking(L.level[i]); }
  function save() { if (training.best) store(SLOT, JSON.stringify({ game, brain: CM.Memory.pack(training) })); }
  function load() {
    try {
      const d = JSON.parse(store(SLOT) || 'null'), brain = d && CM.Memory.unpack(d.brain), g = d && d.game, n = v => Number.isInteger(v) && v >= 0;
      return brain && g && [g.round, g.guesses, g.good].every(n) ? { brain, game: { level: n(g.level) && g.level < LEVELS.length ? g.level : 0, round: g.round, stars: LEVELS.map((_, i) => { const s = Array.isArray(g.stars) ? g.stars[i] : i ? 0 : g.stars; return n(s) ? Math.min(3, s) : 0; }), guesses: g.guesses, good: g.good, last: n(g.last) ? g.last : null } } : null;
    } catch (e) { return null; }
  }
  function lineUp() { trials = training.jobs().map(j => new CM.Trial(j.genes, j.seed, challenge, j.help, false, j.coach, j.world, j.lesson, j.keep)); lead = trials[0]; }
  function show(next) { step = next; for (const s of ['guess', 'watch', 'result', 'practise']) $('g-' + s).hidden = s !== next; board(); }
  function board() {
    $('g-round').textContent = `Round ${game.round}`; $('g-gen').textContent = `Generation ${training.generation}`;
    $('g-cable').textContent = training.help > 0 ? `Harness ${Math.max(1, Math.round(training.help * 100))}%` : 'No harness';
    const got = game.stars[game.level]; $('g-name').textContent = `Level ${game.level + 1}: ${LEVELS[game.level].name}`;
    $('g-stars').textContent = '★'.repeat(got) + '☆'.repeat(3 - got); $('g-stars').setAttribute('aria-label', `${got} of 3 stars`);
    [...$('g-levels').children].forEach((b, i) => { b.disabled = !isOpen(i) || step === 'watch' || step === 'practise' || marking; b.setAttribute('aria-pressed', String(i === game.level)); b.title = isOpen(i) ? LEVELS[i].name : `Get ${ENOUGH} stars on level ${i} first`; });
    const next = game.level + 1; $('g-up').hidden = !(next < LEVELS.length && isOpen(next)); $('g-up').disabled = marking; $('g-up').textContent = `Go to level ${next + 1}`;
    $('g-score').textContent = game.guesses ? `Good guesses: ${game.good} of ${game.guesses}` : 'Good guesses: none yet';
    $('g-count').textContent = guess; $('g-hint').textContent = game.last === null ? 'Nobody has tried yet, so this is a wild guess.' : `Last round, ${game.last} made it.`;
  }
  function asking(lines) { lineUp(); show('guess'); talk(lines); }

  $('g-slide').oninput = () => { guess = +$('g-slide').value; board(); };
  $('g-go').onclick = () => { show('watch'); owed = 0; talk(pick(L.go, 'go')); };
  const across = () => trials.filter(t => t.scorer.crossed).length;
  /* How much the ten best of the fifty on screen did what a coaching button asks for, out of 100. */
  const habits = k => Math.round(trials.map(t => t.scorer.result()).sort((a, b) => b.score - a.score).slice(0, 10).reduce((s, q) => s + q.habits[k], 0) * 10);
  const NAMES = { speed: 'Speed', knees: 'Knee lift', upright: 'Standing tall' };
  async function finished() {
    const mine = visit, made = across(), off = Math.abs(made - guess), helped = trials[0].body.help > 0, results = trials.map(t => t.scorer.result());
    const stars = Math.min(helped ? 2 : 3, STARS.filter(s => made >= s).length), won = stars > game.stars[game.level], next = game.level + 1, opens = won && next < LEVELS.length && stars >= ENOUGH && !isOpen(next);
    const past = game.last, a = game.asked, now = a && habits(a.advice);
    $('g-effect').textContent = a ? `${NAMES[a.advice]} went from ${a.was}% to ${now}%.` + (past === null ? '' : ` Reaching the flag went from ${past} to ${made}.`) : past === null ? '' : `Last time, ${past} made it.`;
    game.guesses++; if (off <= 5) game.good++; game.last = made; if (won) game.stars[game.level] = stars; marking = true;
    $('g-made').textContent = `${made} of 50 reached the flag`; $('g-off').textContent = off ? `You guessed ${guess}, so you were ${off} out.` : `You guessed ${guess}. Exactly right.`;
    const ends = {}; for (const t of trials) if (!t.scorer.crossed) ends[t.scorer.ending] = (ends[t.scorer.ending] || 0) + 1;
    const [why, most] = Object.entries(ends).sort((a, b) => b[1] - a[1])[0] || [];
    show('result'); for (const b of document.querySelectorAll('#g-advice button')) b.disabled = true; $('g-pick').textContent = 'Marking their work...';
    const mood = made === 0 ? 'none' : made < 25 ? 'few' : 'many', verdict = !off ? 'exact' : off <= 5 ? 'close' : guess > made ? 'high' : 'low';
    talk([...pick(L[mood], mood), ...pick(L[verdict], verdict), ...(a ? pick(L.effect[now > a.was + 2 ? (made > past ? 'both' : 'habit') : 'no'], 'effect' + (now > a.was + 2) + (made > past)) : []), ...(most > (50 - made) / 2 && L.why[why] ? pick(L.why[why], why) : []),
      ...(won ? pick(L.star[stars], 'star' + stars) : made >= STARS[2] && helped ? pick(L.harness, 'harness') : []), ...(opens ? pick(L.opens, 'opens') : won && stars === 3 && next === LEVELS.length ? pick(L.end, 'end') : pick(L.coach, 'coach'))]);
    // The round you just watched is itself a generation of learning.
    const t = training, runs = await work(t.checks(results)); marking = false; if (t !== training) return;
    t.absorb(results, runs); save(); if (mine !== visit) return board();
    for (const b of document.querySelectorAll('#g-advice button')) b.disabled = false; $('g-pick').textContent = isOpen(game.level + 1) && game.level + 1 < LEVELS.length ? `Level ${game.level + 2} is open. Or pick his advice and try this one again:` : `Pick his advice to start round ${game.round + 1}:`; board();
  }

  /* Some browsers start the helpers but never let them answer. If nothing at all comes back for 4 seconds, stop waiting for them. */
  function answered(helpers, work) {
    return new Promise((ok, no) => {
      let seen = helpers.done || 0, quiet = 0;
      const watch = setInterval(() => { const n = helpers.done || 0; quiet = n === seen ? quiet + 1 : 0; seen = n; if (quiet >= 8) { clearInterval(watch); no(new Error('no answer')); } }, 500);
      work.then(v => { clearInterval(watch); ok(v); }, e => { clearInterval(watch); no(e); });
    });
  }
  /* Attempts run on the spare processor cores, or here if the browser will not allow that. */
  async function work(jobs) {
    if (!jobs.length) return [];
    if (!crew && crew !== false) try { crew = new CM.Crew(); } catch (e) { crew = false; }
    if (crew) try { return await answered(crew, crew.run(jobs, 'walk')); } catch (e) { crew = false; }
    const out = []; for (const j of jobs) { out.push(CM.runJob(j, challenge)); if (out.length % 2 === 0) await new Promise(ok => setTimeout(ok)); } return out;
  }
  async function practise(advice) {
    const mine = visit, t = training; game.asked = advice === 'none' ? null : { advice, was: habits(advice) }; if (advice !== 'none') t.setCoach({ [advice]: Math.min(0.8, t.coach[advice] + 0.15) });
    show('practise'); talk([...pick(L.chosen[advice], advice), ...pick(L.learn, 'learn')]);
    const began = performance.now(), from = t.generation; let gone = 0;
    while (gone < PRACTICE) {
      const first = await work(t.jobs()), results = t.together(first, await work(t.more())), runs = await work(t.checks(results)); if (t !== training) return;
      t.absorb(results, runs); if (mine !== visit) return save();
      gone = t.generation - from; $('g-bar').style.width = gone / PRACTICE * 100 + '%'; $('g-done').textContent = `Practice group ${gone} of ${PRACTICE}. That is ${gone * 50} more attempts.`; board();
      const wait = gone * PACE * 1000 - (performance.now() - began); if (wait > 0) await new Promise(ok => setTimeout(ok, wait)); if (mine !== visit || t !== training) return save();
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
    const flag = LEVELS[game.level].flag, track = [-0.9, flag + 1.1], v = stage.view; // the whole track fits, so the picture never slides
    stage.draw({ trials, star: lead, ghosts: true, dt, level: challenge.level, floorPx: 46, line: { x: flag }, track, zoom: v ? Math.min(1, v.w / (track[1] - track[0]) / v.base) : 1 });
    requestAnimationFrame(frame);
  }

  /* ---------- The front door ---------- */
  function enter() {
    marking = false;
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
