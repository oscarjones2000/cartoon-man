/* PLAY — the game beside the sandbox. It has its own dummy, its own save and its own screen, and uses the same body, brain and learning.
   Level 1: you pick the parents. The other levels are experiments: choose an idea, two teams that begin identical practise with and without it,
   you bet, they race on the same starts, and you choose which team to keep. Nothing is acted out: every number is what really happened. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP, L = CM.Lines, challenge = CM.CHALLENGES.walk;
  const SLOT = 'crash-test-dummy/play', MUTE = 'crash-test-dummy/mute', TEAM = 25, CLEAR = 6, STARS = [5, 13, 20], ENOUGH = 2, // stars that open the next level
     PRACTICE = 6, PACE = 0.9; // CLEAR: a lead smaller than this could easily be luck. PRACTICE: generations of practice each team gets, the same on every computer, and the least seconds each one is shown for
  /* THE LEVELS. boxes: [metres from the start, height and length in metres]. The same dummy goes through them all and keeps what he has learned.
     Try a new one out before adding it: he could not learn the ramp at all. */
  const LEVELS = [
    { name: 'Pick the winners', pick: true },
    { name: 'The flag', flag: 4, boxes: [] },
    { name: 'The box', flag: 4.5, boxes: [[2.5, 0.2]] },
    { name: 'Two boxes', flag: 6, boxes: [[2.3, 0.2], [4.2, 0.25]] },
  ];
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* not remembered */ } return null; };
  const stage = new D.Stage($('g-stage'));
  let open = false, step = 'idea', training = null, crew = null, trials = [], lead = null, game = null, visit = 0, owed = 0, before = 0;

  /* ---------- Talking: speech bubbles always, voices if this computer has them ---------- */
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
    if (saved) { if (saved.brain) training.restore(saved.brain); Object.assign(game, saved.game); }
    build();
  }
  function build() { // lay out this level's track
    const v = LEVELS[game.level]; if (v.pick) return; training.items = []; for (const [x, size] of v.boxes) training.addItem('box', x, size, size); training.setFinish(v.flag);
  }
  const isOpen = i => i === 0 || game.stars[i - 1] >= (LEVELS[i - 1].pick ? 1 : ENOUGH) || game.stars[i] > 0;
  function goTo(i) { visit++; game.level = i; game.last = null; game.asked = null; build(); if (LEVELS[i].pick) { save(); return penReady(L.level[i]); } training.stirNext = 0.05; $('g-bar').style.width = 0; $('g-done').textContent = ''; save(); asking(L.level[i]); }
  function save() { store(SLOT, JSON.stringify({ v: 2, game, brain: training.best ? CM.Memory.pack(training) : null, pen: pen && { round: pen.round, best: pen.best, lanes: pen.lanes.map(q => ({ from: q.from, genes: Array.from(q.genes, g => +g.toFixed(4)) })) } })); }
  function load() {
    try {
      const d = JSON.parse(store(SLOT) || 'null'), brain = d && d.brain ? CM.Memory.unpack(d.brain) : null, g = d && d.game, old = d && !(d.v >= 2), n = v => Number.isInteger(v) && v >= 0;
      if (old && g) { g.stars = Array.isArray(g.stars) ? [0, ...g.stars] : [0, g.stars]; g.level = (g.level || 0) + 1; } // saved before "Pick the winners" became level 1
      const q = d && d.pen, fine = q && n(q.round) && Number.isFinite(q.best) && Array.isArray(q.lanes) && q.lanes.length === CM.Pick.LANES && q.lanes.every(l => l && typeof l.from === 'string' && Array.isArray(l.genes) && l.genes.length === CM.BrainSpec.GENES && l.genes.every(Number.isFinite));
      pen = fine ? { round: q.round, best: q.best, lanes: q.lanes.map(l => ({ from: l.from, genes: Float64Array.from(l.genes) })) } : null;
      return (brain || pen) && g && [g.round, g.guesses, g.good].every(n) ? { brain, game: { level: n(g.level) && g.level < LEVELS.length ? g.level : 0, round: g.round, stars: LEVELS.map((_, i) => { const s = Array.isArray(g.stars) ? g.stars[i] : i ? 0 : g.stars; return n(s) ? Math.min(3, s) : 0; }), guesses: g.guesses, good: g.good, last: null, tested: typeof g.tested === 'string' ? g.tested : null } } : null;
    } catch (e) { return null; }
  }
  function lineUp() { trials = training.jobs(true).map(j => new CM.Trial(j.genes, j.seed, challenge, j.help, false, j.coach, j.world, j.lesson, j.keep)); lead = trials[0]; }
  function show(next) { step = next; replay = null; $('g-solo').hidden = true; const p = next.startsWith('pen'); $('g-pen').hidden = !p; $('g-lanes').hidden = !p; $('g-teams').hidden = next !== 'race' && next !== 'verdict'; for (const s of ['idea', 'practise', 'bet', 'race', 'verdict']) $('g-' + s).hidden = s !== next; board(); }
  function board() {
    $('g-round').textContent = `Round ${game.round}`; $('g-gen').textContent = `Generation ${training.generation}`;
    $('g-cable').textContent = training.help > 0 ? `Harness ${Math.max(1, Math.round(training.help * 100))}%` : 'No harness';
    const got = game.stars[game.level]; $('g-name').textContent = `Level ${game.level + 1}: ${LEVELS[game.level].name}`;
    $('g-stars').textContent = '★'.repeat(got) + '☆'.repeat(3 - got); $('g-stars').setAttribute('aria-label', `${got} of 3 stars`);
    [...$('g-levels').children].forEach((b, i) => { b.disabled = !isOpen(i) || ['practise', 'bet', 'race', 'verdict', 'pen-run', 'pen-auto'].includes(step); b.setAttribute('aria-pressed', String(i === game.level)); b.title = isOpen(i) ? LEVELS[i].name : `Get ${ENOUGH} stars on level ${i} first`; });
    const next = game.level + 1; $('g-up').hidden = !(next < LEVELS.length && isOpen(next)); $('g-up').textContent = `Go to level ${next + 1}`;
    $('g-score').textContent = game.guesses ? `Bets won: ${game.good} of ${game.guesses}` : '';
    if (LEVELS[game.level].pick) { $('g-round').textContent = `Round ${pen ? pen.round : 1}`; $('g-gen').textContent = pen && pen.best ? `Best so far ${pen.best.toFixed(1)} m` : ''; $('g-cable').textContent = $('g-score').textContent = ''; }
    for (const b of $('g-ideas').children) { const id = b.dataset.idea; b.textContent = label(IDEAS[id]); b.disabled = id === game.tested; b.title = b.disabled ? 'We have just tested that. Try something else first.' : ''; }
  }
  function asking(lines) { lineUp(); exp = null; show('idea'); if (lines) talk(lines); }

  /* ---------- Experiments ---------- */
  /* Each was tried out first. Speed and arm swing are left out: in this little practice he takes no notice of them. */
  const IDEAS = {
    practice: { label: 'Twice the practice', times: 2 }, wild: { label: 'Wilder mistakes', wild: 0.2 },
    knees: { k: 'knees', label: 'Lift your knees', off: 'Forget the knees', does: 'Knee lift' }, upright: { k: 'upright', label: 'Stand up tall', off: 'Never mind standing tall', does: 'Standing tall' },
  };
  const FULL = 0.9, LOW = 0.1, asked = q => q.k && training.coach[q.k] >= FULL, label = q => (asked(q) ? q.off : q.label); // once he has kept a habit, the test is whether to drop it
  for (const id in IDEAS) { const b = document.createElement('button'); b.dataset.idea = id; b.onclick = () => experiment(id); $('g-ideas').append(b); }
  let exp = null; // { idea, teams: [with the idea, without], seeds, bet, made }
  /* An exact copy of him, memory and all. Both teams get the same luck to begin with, so the idea is the only difference between them. */
  function twin(seed) {
    const t = new CM.Training(seed, challenge); if (training.best) t.restore(CM.Memory.unpack(CM.Memory.pack(training))); t.items = training.items.map(q => Object.assign({}, q)); t.finish = training.finish; return t;
  }
  async function experiment(id) {
    const mine = visit, q = IDEAS[id], drop = asked(q), idea = Object.assign({}, q, { label: label(q), by: drop ? -1 : 1 }), seed = Math.floor(Math.random() * 1e9), teams = [twin(seed), twin(seed)];
    if (idea.k) teams[0].setCoach({ [idea.k]: drop ? LOW : FULL }); for (const t of teams) t.stirNext = 0.08; // new advice comes with bolder changes, so both teams get those
    const e = exp = { idea, id, teams, seeds: Array.from({ length: TEAM }, () => Math.floor(Math.random() * 1e9)), bet: null, made: null };
    show('practise'); game.tested = id; talk([...pick(L.chosen[drop ? 'drop' : id], drop ? 'drop' : id), ...(training.generation === 1 || game.round < 2 ? L.teams : pick(L.learn, 'learn'))]);
    const began = performance.now(), rounds = training.generation === 1 ? PRACTICE * 2 : PRACTICE; // complete beginners need a longer first go
    for (let k = 1; k <= rounds; k++) {
      for (const [i, t] of teams.entries()) for (let go = 0; go < (i ? 1 : idea.times || 1); go++) { if (!i && idea.wild) t.stirNext = idea.wild; const first = await work(t.jobs()), results = t.together(first, await work(t.more())), runs = await work(t.checks(results)); if (mine !== visit || exp !== e) return; t.absorb(results, runs); }
      $('g-bar').style.width = k / rounds * 100 + '%'; $('g-done').textContent = `Practice ${k} of ${rounds}. ` + (idea.times ? `Your team has had ${k * 100} attempts, the other ${k * 50}.` : `Each team has had ${k * 50} attempts.`);
      const wait = k * PACE * 1000 - (performance.now() - began); if (wait > 0) await new Promise(ok => setTimeout(ok, wait)); if (mine !== visit || exp !== e) return;
    }
    $('g-bar').style.width = 0; $('g-done').textContent = ''; $('b-idea').textContent = `The "${idea.label}" team`; show('bet'); talk(pick(L.bet, 'bet'));
  }
  /* The race: 25 from each team. Number 1 in one team begins from the same stance as number 1 in the other, and so on. */
  function startRace() {
    exp.packs = exp.teams.map(t => { const all = t.jobs(true).slice(0, TEAM).map((j, i) => new CM.Trial(j.genes, exp.seeds[i], challenge, j.help, false, j.coach, j.world, j.lesson, j.keep)); return { all, star: all[0] }; });
    trials = exp.packs.flatMap(p => p.all); owed = 0; show('race'); teamText();
  }
  for (const b of document.querySelectorAll('#g-bets button')) b.onclick = () => { exp.bet = b.dataset.bet; startRace(); talk(pick(L.go, 'go')); };
  const there = p => p.all.filter(t => t.scorer.crossed).length;
  function teamText() {
    const names = [`"${exp.idea.label}"`, 'Left alone'];
    [...$('g-teams').children].forEach((row, i) => { const p = exp.packs[i], down = p.all.filter(t => t.done && !t.scorer.crossed).length; row.children[0].textContent = names[i]; row.children[1].textContent = `${there(p)} of ${TEAM} at the flag` + (down ? `, ${down} down` : ''); });
  }
  /* How much the ten best of a team did a thing, out of 100. */
  const habit = (p, k) => Math.round(p.all.map(t => t.scorer.result()).sort((a, b) => b.score - a.score).slice(0, 10).reduce((sum, q) => sum + q.habits[k], 0) * 10);
  function finished() {
    teamText(); if (exp.made) return show('verdict'); // watching it again
    const [a, b] = exp.made = exp.packs.map(there), lead = a - b, won = Math.abs(lead) < CLEAR ? 'same' : lead > 0 ? 'idea' : 'none', right = won === exp.bet, { idea } = exp;
    const did = idea.k ? [habit(exp.packs[0], idea.k), habit(exp.packs[1], idea.k)] : [0, 0], took = !idea.k || (did[0] - did[1]) * Math.sign(idea.by) > 3;
    game.guesses++; if (right) game.good++;
    $('v-head').textContent = { same: `${a} against ${b}. Too close to call.`, idea: `${a} against ${b}. Your idea did better.`, none: `${a} against ${b}. Better without your idea.` }[won];
    $('v-bet').textContent = right ? 'Your bet was right.' : 'Your bet was wrong.'; $('v-did').textContent = idea.times ? 'Your team had twice as many attempts.' : idea.wild ? 'Your team had much bigger random changes made to their brains.' : `${idea.does}: ${did[0]}% in your team, ${did[1]}% in the other. ` + (took ? 'So they did listen.' : 'So your idea has not really sunk in yet.');
    $('k-idea').textContent = `Keep "${idea.label}"`; show('verdict');
    const mood = a + b === 0 ? 'none' : a + b < TEAM ? 'few' : 'many', ends = {}, missed = trials.filter(t => !t.scorer.crossed); for (const t of missed) ends[t.scorer.ending] = (ends[t.scorer.ending] || 0) + 1;
    const [why, most] = Object.entries(ends).sort((x, y) => y[1] - x[1])[0] || [];
    talk([...pick(L[mood], mood), ...pick(L.verdict[won], 'v' + won), ...(right ? pick(L.right, 'right') : pick(L.wrong, 'wrong')), ...(took ? [] : pick(L.deaf, 'deaf')), ...(most > missed.length / 2 && L.why[why] ? pick(L.why[why], why) : []), ...pick(L.keep, 'keep')]);
  }
  function keep(i) {
    const t = exp.teams[i], made = exp.made[i], helped = t.help > 0, stars = Math.min(helped ? 2 : 3, STARS.filter(n => made >= n).length), won = stars > game.stars[game.level], next = game.level + 1, opens = won && next < LEVELS.length && stars >= ENOUGH && !isOpen(next);
    training = t; if (won) game.stars[game.level] = stars; game.round++; save();
    asking([...pick(i ? L.kept.none : L.kept.idea, 'kept' + i), ...(won ? pick(L.star[stars], 'star' + stars) : made >= STARS[2] && helped ? pick(L.harness, 'harness') : []), ...(opens ? pick(L.opens, 'opens') : won && stars === 3 && next === LEVELS.length ? pick(L.end, 'end') : [])]);
  }
  $('k-idea').onclick = () => keep(0); $('k-none').onclick = () => keep(1); $('v-again').onclick = () => { hush(); startRace(); };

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
  /* ---------- Level 1: you are the one who picks ---------- */
  let pen = null; const picks = new Set(), before8 = JSON.parse($('knock-data').textContent), PEN_STARS = [1, 3, 5], AUTO = 25;
  const ENDS = { backwards: 'fell backwards', forwards: 'fell forwards', buckled: 'knees gave way', stuck: 'got stuck', finished: 'ran out of time' };
  function penReady(lines) {
    if (!pen) pen = { round: 1, best: 0, lanes: CM.Pick.opening(before8) };
    picks.clear(); trials = pen.lanes.map(q => CM.Pick.trial(q.genes)); lead = trials[0]; show('pen-ready'); penText(); if (lines) talk(lines); save();
  }
  function penText() {
    const n = picks.size, pick = step === 'pen-pick', names = [...picks].sort((a, b) => a - b).map(i => i + 1);
    [...$('g-lanes').children].forEach((lane, i) => {
      const b = lane.children[0], t = trials[i], s = t.scorer; lane.children[1].hidden = !pick; b.disabled = !pick; b.setAttribute('aria-pressed', String(picks.has(i)));
      b.children[0].textContent = i + 1; b.children[1].textContent = pen.lanes[i].from;
      b.children[2].textContent = s.crossed ? 'Reached the flag' : t.done ? `${s.distance.toFixed(1)} m, ${ENDS[s.ending]}` : '';
    });
    $('p-head').textContent = { 'pen-ready': pen.round === 1 ? 'Eight dummies. You decide who carries on.' : 'The new eight are ready.', 'pen-run': 'Watch closely. You are the judge.', 'pen-pick': n ? `Keeping ${names.join(' and ').replace(' and ', names.length > 2 ? ', ' : ' and ')}` : 'Tap the ones worth keeping', 'pen-auto': 'The Professor is picking' }[step];
    if (step !== 'pen-auto') $('p-text').textContent = { 'pen-ready': 'The label shows who each one was made from.', 'pen-run': 'Who gets furthest? Who looks steadiest?', 'pen-pick': 'Choose 1, 2 or 3. The next eight are copies of them, with small mistakes added at random.' }[step];
    $('p-go').hidden = step === 'pen-run' || step === 'pen-auto'; $('p-go').disabled = pick && !n; $('p-go').textContent = pick ? 'Make the next eight' : 'Send them off';
    $('p-replay').hidden = !pick;
    $('p-new').hidden = !(pick && pen.round >= 10 && pen.best < CM.Pick.FLAG - 0.05);
    $('p-auto').hidden = !(pick && pen.round >= 3); $('p-up').hidden = !(pick && isOpen(1)); $('p-up').textContent = `Go to level 2`;
  }
  for (let i = 0; i < CM.Pick.LANES; i++) {
    const lane = document.createElement('div'), b = document.createElement('button'), again = document.createElement('button'); b.className = 'keep'; again.className = 'again'; again.textContent = '▶ Replay'; again.setAttribute('aria-label', `Replay number ${i + 1}`);
    b.append(document.createElement('b'), document.createElement('span'), document.createElement('i')); lane.append(b, again); $('g-lanes').append(lane); again.onclick = () => watch(i, false);
    b.onclick = () => { if (picks.has(i)) picks.delete(i); else if (picks.size < 3) picks.add(i); penText(); };
  }
  /* Replays. Everyone starts from the same stance, so running a brain again shows exactly the run you saw. only: one dummy, full size. */
  let replay = null;
  function watch(only, slow) {
    hush(); owed = 0; replay = { only, slow, trials: (only === null ? pen.lanes : [pen.lanes[only]]).map(q => CM.Pick.trial(q.genes)) }; soloText();
  }
  function closeReplay() { replay = null; soloText(); }
  function soloText() {
    const one = !!replay && replay.only !== null; $('g-lanes').hidden = one || !step.startsWith('pen'); $('g-solo').hidden = !one; $('g-pen').hidden = one || !step.startsWith('pen'); if (!one) return;
    const i = replay.only, s = trials[i].scorer; $('s-head').textContent = `Number ${i + 1}: ${s.crossed ? 'reached the flag' : `${s.distance.toFixed(1)} m, ${ENDS[s.ending]}`}`; $('s-text').textContent = `${pen.lanes[i].from}. This is exactly what he did.`;
    $('s-keep').textContent = picks.has(i) ? 'Keeping him' : 'Keep him'; $('s-keep').setAttribute('aria-pressed', String(picks.has(i))); $('s-keep').disabled = !picks.has(i) && picks.size >= 3;
  }
  $('s-again').onclick = () => watch(replay.only, false); $('s-slow').onclick = () => watch(replay.only, true); $('s-back').onclick = () => closeReplay();
  $('s-next').onclick = () => watch((replay.only + 1) % CM.Pick.LANES, replay.slow);
  $('s-keep').onclick = () => { const i = replay.only; if (picks.has(i)) picks.delete(i); else if (picks.size < 3) picks.add(i); penText(); soloText(); };
  $('p-replay').onclick = () => watch(null, false);
  function penDone() {
    const far = trials.map(t => t.scorer.distance), top = Math.max(...far), there = trials.filter(t => t.scorer.crossed).length, was = pen.best;
    const stars = PEN_STARS.filter(s => there >= s).length, won = stars > game.stars[0]; if (won) game.stars[0] = stars;
    pen.best = Math.max(pen.best, top); show('pen-pick'); penText();
    talk([...(there ? pick(L.pen.flag, 'pflag') : pen.round === 1 ? pick(L.pen.first, 'pfirst') : top > was + 0.15 ? pick(L.pen.better, 'pbetter') : top < was - 0.15 ? pick(L.pen.worse, 'pworse') : pick(L.pen.same, 'psame')), ...(won ? L.pen.star[stars] : [])]); save();
  }
  $('p-go').onclick = () => {
    if (step === 'pen-ready') { show('pen-run'); penText(); owed = 0; return talk(pick(L.go, 'go')); }
    const kept = [...picks], order = trials.map((_, i) => i).sort((a, b) => trials[b].scorer.distance - trials[a].scorer.distance), good = kept.some(i => order.indexOf(i) < 2), bad = kept.every(i => order.indexOf(i) >= 5);
    pen.lanes = CM.Pick.breed(kept.map(i => ({ genes: pen.lanes[i].genes, no: i + 1 }))); pen.round++;
    penReady([...(pen.round === 2 ? L.pen.how : pick(L.pen[good ? 'good' : bad ? 'bad' : 'odd'], 'k' + good + bad))]);
  };
  $('p-up').onclick = () => goTo(1);
  $('p-new').onclick = () => { pen = null; penReady(L.pen.fresh); };
  /* The same job, done by the computer: it always keeps the two who went furthest. */
  $('p-auto').onclick = async () => {
    const mine = visit, from = pen; show('pen-auto'); penText(); talk(pick(L.pen.auto, 'pauto')); let score = trials.map(t => t.scorer.distance);
    for (let k = 1; k <= AUTO; k++) {
      const best = score.map((d, i) => [d, i]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(q => q[1]), lanes = CM.Pick.breed(best.map(i => ({ genes: pen.lanes[i].genes, no: i + 1 })));
      const res = k < AUTO ? await work(lanes.map(l => CM.Pick.job(l.genes))) : null; if (mine !== visit || pen !== from) return;
      pen.lanes = lanes; pen.round++; if (res) { score = res.map(q => q.distance); pen.best = Math.max(pen.best, ...score); $('p-text').textContent = `Round ${k} of ${AUTO}. Best this time: ${Math.max(...score).toFixed(1)} m.`; board(); await new Promise(ok => setTimeout(ok, 120)); if (mine !== visit || pen !== from) return; }
    }
    penReady(pick(L.pen.autoDone, 'pautod'));
  };
  const penCols = () => ($('play').clientWidth < 760 ? 2 : 4);

  function tick() {
    let running = 0;
    for (const t of trials) if (!t.done) { running++; t.step(); } else if ((t.flop = (t.flop || 0) + 1) < (t.scorer.crossed ? 30 : 150)) t.step(); // in the lanes, winners stop by the flag so you can see them
    if (!running && (trials.rest = (trials.rest || 0) + 1) > 60) { if (step === 'pen-run') penDone(); else finished(); }
  }
  function frame(now) {
    if (!open) return;
    const dt = Math.min(0.05, (now - before) / 1000 || 0); before = now;
    const penned = step.startsWith('pen'), racing = step === 'race';
    if (racing || step === 'pen-run') {
      const until = performance.now() + 14;
      for (owed += dt; owed >= STEP && (step === 'race' || step === 'pen-run'); owed -= STEP) { tick(); if (performance.now() > until) { owed = 0; break; } }
      if (step === 'pen-run') penText();
      if (step === 'race') { teamText(); for (const p of exp.packs) { let far = null; for (const t of p.all) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t; if (far && (p.star.done ? p.star.flop > 60 : far.scorer.distance > p.star.scorer.distance + 0.6)) p.star = far; } }
    }
    if (replay) for (owed += dt * (replay.slow ? 0.3 : 1); owed >= STEP; owed -= STEP) for (const t of replay.trials) if (!t.done || (t.flop = (t.flop || 0) + 1) < (t.scorer.crossed ? 30 : 150)) t.step();
    if (penned) { const seen = replay ? replay.trials : trials; stage.drawPens({ trials: seen, cols: seen.length === 1 ? 1 : penCols(), dt, level: challenge.level, track: [-0.7, CM.Pick.FLAG + 0.7], finish: CM.Pick.FLAG }); return requestAnimationFrame(frame); }
    const flag = LEVELS[game.level].flag, track = [-0.9, flag + 1.1];
    if (racing || step === 'verdict') { stage.drawPens({ trials: exp.packs.map(p => p.star), packs: exp.packs.map(p => p.all), cols: 1, dt, level: challenge.level, track, finish: flag }); return requestAnimationFrame(frame); }
    const v = stage.view; // the whole track fits, so the picture never slides
    stage.draw({ trials, star: lead, ghosts: true, dt, level: challenge.level, floorPx: 46, line: { x: flag }, track, zoom: v ? Math.min(1, v.w / (track[1] - track[0]) / v.base) : 1 });
    requestAnimationFrame(frame);
  }

  /* ---------- The front door ---------- */
  function enter() {
    $('door').hidden = true; $('play').hidden = false; open = true; visit++; CM.Lab.sleep(true); before = performance.now();
    const saved = training ? null : load(), again = !!(training || saved); if (!training) start(saved);
    if (LEVELS[game.level].pick) penReady(again ? L.pen.back : L.welcome[0]); else asking(pick(L.back, 'back')); requestAnimationFrame(frame);
  }
  function door() { if (open) visit++; exp = null; if (!step.startsWith('pen')) step = 'idea'; open = false; hush(); if (training) save(); if (step === 'pen-auto') step = 'pen-ready'; CM.Lab.sleep(true); $('play').hidden = true; $('door').hidden = false; }
  function sandbox() { $('door').hidden = true; CM.Lab.sleep(false); }
  $('d-play').onclick = enter; $('d-lab').onclick = sandbox; $('g-exit').onclick = door; $('home').onclick = door;
  $('g-next').onclick = () => talk.next && talk.next();
  const showMute = () => { $('g-mute').textContent = mute ? 'Voices off' : 'Voices on'; $('g-mute').setAttribute('aria-pressed', String(!mute)); };
  $('g-mute').onclick = () => { mute = !mute; store(MUTE, mute ? '1' : '0'); if (mute && synth) synth.cancel(); showMute(); }; showMute();
  let sure = 0;
  $('g-again').onclick = () => {
    if (performance.now() > sure) { sure = performance.now() + 4000; $('g-again').textContent = 'Sure? He forgets it all'; setTimeout(() => { $('g-again').textContent = 'Start again'; }, 4000); return; }
    sure = 0; $('g-again').textContent = 'Start again'; visit++; try { localStorage.removeItem(SLOT); } catch (e) { /* nothing saved */ } start(null); pen = null; $('g-bar').style.width = 0; penReady(L.welcome[0]);
  };
  window.addEventListener('pagehide', () => { if (synth) synth.cancel(); });
  if (synth) synth.getVoices(); // some browsers only fetch the list once asked
  if (location.hash === '#sandbox') sandbox(); else door();
  CM.playDebug = () => ({ step, training, trials, game, exp, pen, replay, picks: [...picks], crew, open, voices: voices() });
})(globalThis.CM);
