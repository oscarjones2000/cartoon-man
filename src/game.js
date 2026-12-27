/* LAB — runs the show: training, buttons, saving, and asking the drawing module for pictures. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP;
  const challenge = CM.CHALLENGES.walk, newSeed = () => Math.floor(Math.random() * 1e9);
  const stage = new D.Stage($('stage'));
  const builtIn = $('trained-data') ? CM.Memory.unpack($('trained-data').textContent) : null; // the dummy trained in advance

  let training, crowd, lead; // crowd = the attempts on screen
  let view = 'crowd';        // 'crowd', 'best' (your best so far), 'trained' (built in) or 'story'
  let solo = null, soloRest = 0, race = null, raceRest = 0;
  let paused = false, fast = true, shownFinds = -1, crew = null, busy = false, saveFailed = false, savedAt = 0;
  let owed = 0, hoverX = null, resetArmed = 0, noteUntil = 0;

  function begin(saved) {
    const coach = training && training.coach; training = new CM.Training(newSeed(), challenge);
    if (saved) training.restore(saved); else if (coach) training.coach = Object.assign({}, coach);
    solo = race = null; setView('crowd'); gather(); showCoach(); shownFinds = -1;
    if (fast && !paused) practise();
  }
  function gather() { // put the current generation on screen
    const jobs = training.jobs();
    crowd = { generation: training.generation, training, trials: jobs.map(j => new CM.Trial(j.genes, j.seed, challenge, j.help, false, j.coach)) };
    lead = crowd.trials[0];
  }
  function progressed() { if (performance.now() - savedAt > 2000) autosave(); }

  function crowdTick() {
    let running = 0;
    for (const t of crowd.trials) {
      if (!t.done) { running++; t.step(); }
      else if ((t.flop = (t.flop || 0) + 1) < 150) t.step(); // let him finish collapsing
    }
    if (running) return;
    // What you just watched IS the training, unless the background helpers have already moved on.
    if (!busy && crowd.training === training && crowd.generation === training.generation) {
      const results = crowd.trials.map(t => t.scorer.result());
      training.absorb(results, training.checks(results).map(j => CM.runJob(j, challenge))); progressed();
    }
    gather();
  }
  function chooseLead() {
    let far = null; for (const t of crowd.trials) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t;
    if (far && (lead.done ? lead.flop > 90 : far.scorer.distance > lead.scorer.distance + 0.6)) lead = far;
  }

  /* Learn faster: whole generations run on the spare processor cores while the screen carries on at normal speed. */
  async function practise() {
    if (busy) return; busy = true;
    try {
      crew = crew || new CM.Crew();
      while (fast && !paused) {
        const t = training, results = await crew.run(t.jobs(), 'walk');
        if (t !== training) continue;
        const runs = await crew.run(t.checks(results), 'walk');
        if (t !== training) continue;
        t.absorb(results, runs); progressed();
      }
    } catch (e) { fast = false; crew = null; press('fast', false); say('This browser will not allow background practice, so he will learn at normal speed.', true); }
    busy = false;
    if (fast && !paused) practise();
  }

  function startSolo() { const from = view === 'trained' ? builtIn : training.best; solo = new CM.Trial(from.genes, newSeed(), CM.CHALLENGES.stroll); solo.of = from; soloRest = 0; }
  const MOST_LANES = 10;
  function startRace() {
    const all = training.story, seed = newSeed(), shown = all.length > MOST_LANES ? [all[0], ...all.slice(1 - MOST_LANES)] : all;
    race = shown.map((c, i) => ({ title: `Gen ${c.generation}` + (i && shown[i - 1].from === c.from ? ' (same brain)' : ''), trial: new CM.Trial(c.genes, seed, challenge) })); raceRest = 0;
  }
  function raceTick() {
    for (const r of race) if (!r.trial.done || (r.flop = (r.flop || 0) + 1) < 150) r.trial.step();
    if (race.every(r => r.trial.done) && (raceRest += STEP) > 3.5) startRace();
  }
  const laneNote = t => { const s = t.scorer; return s.distance.toFixed(1) + ' m, ' + (t.done ? CM.Story.ENDINGS[s.ending][1] : s.steps + (s.steps === 1 ? ' step' : ' steps')); };

  function autosave() {
    if (!training.best) return;
    savedAt = performance.now();
    const ok = CM.Memory.store(training);
    if (!ok && !saveFailed) say('This browser will not let me autosave. Use "Save to file" in Lab data before you close the page.', true);
    saveFailed = !ok;
  }

  let before = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - before) / 1000); before = now;
    if (!paused) {
      const until = performance.now() + 14;
      for (owed += dt; owed >= STEP; owed -= STEP) {
        if (view === 'story') raceTick();
        else if (view !== 'crowd') { solo.step(); if (solo.done && (soloRest += STEP) > 1.8) startSolo(); }
        if (view === 'crowd' || !fast) crowdTick(); // unseen attempts need not be drawn or repeated while the helpers work
        if (performance.now() > until) { owed = 0; break; }
      }
      chooseLead();
    }
    draw(dt);
    requestAnimationFrame(frame);
  }

  const percent = h => Math.max(1, Math.round(h * 100)) + '%';
  function caption() {
    if (paused) return 'Paused.';
    if (view === 'trained') return 'The dummy I trained in advance. Your own learner is not affected.';
    if (view === 'best') return `Your best walker so far, from generation ${solo.of.generation}, without the harness.`;
    if (view === 'story') return '';
    const h = lead.body.help;
    return `On screen: generation ${crowd.generation}, following No. ${crowd.trials.indexOf(lead) + 1} of 50. ` + (h > 0 ? `The orange cable is the harness, holding him ${percent(h)}.` : 'No harness, all his own work.');
  }
  function draw(dt) {
    const star = view === 'crowd' ? lead : view === 'story' ? race[race.length - 1].trial : solo;
    if (view === 'story') stage.drawLanes({ runners: race.map(r => ({ trial: r.trial, title: r.title, note: laneNote(r.trial) })), dt, level: challenge.level });
    else stage.draw({ trials: crowd.trials, star, ghosts: view === 'crowd', dt, level: challenge.level });
    if (performance.now() > noteUntil) { const c = caption(); if ($('message').textContent !== c) $('message').textContent = c; $('message').className = ''; }
    const { best, story, history, generation } = training;
    $('watch').disabled = $('save').disabled = !best; $('life').disabled = !story.length;
    if (resetArmed && performance.now() > resetArmed) { resetArmed = 0; $('reset').textContent = 'Start from 0'; }
    news();
    if ($('data').hidden) return;
    const text = CM.Story.describe(generation, best && best.ability, training.help); if ($('status').textContent !== text) $('status').textContent = text;
    D.drawBrain($('brain'), star.brain);
    const hit = D.drawGraph($('graph'), history, hoverX), tip = $('tip');
    tip.hidden = !hit;
    if (hit) { const p = hit.point; tip.textContent = `Generation ${p.generation}: best ${p.best.toFixed(1)} m, average ${p.average.toFixed(1)} m` + (p.help > 0 ? `, harness ${percent(p.help)}` : ''); tip.style.left = Math.min(Math.max(hit.x, 88), $('graph').clientWidth - 88) + 'px'; }
  }

  /* ---------- What is happening ---------- */
  const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  function news() {
    const { history, generation, help, finds } = training, last = history[history.length - 1];
    put('gen', `Generation ${generation}`);
    put('latest', last ? `Best of the last 50: No. ${last.who || '?'} went ${last.best.toFixed(1)} m` + (last.ending ? `, then ${CM.Story.ENDINGS[last.ending][1]}` : '') + `. Furthest ever: ${training.record.toFixed(1)} m.` : 'Fifty random brains are having their first go.');
    $('gauge').style.width = help * 100 + '%'; put('held', help > 0 ? `Harness ${percent(help)}` : 'Harness gone. All his own work');
    if (shownFinds === finds.length) return; shownFinds = finds.length;
    $('finds').replaceChildren(...finds.slice(-6).reverse().map(f => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = `Gen ${f.generation} `; li.append(b, f.text); return li; }));
  }

  /* ---------- Coaching ---------- */
  const SLIDERS = Object.keys(CM.Scoring.COACH);
  function showCoach() { for (const k of SLIDERS) $('c-' + k).value = Math.round(training.coach[k] * 100); }
  for (const k of SLIDERS) $('c-' + k).onchange = () => {
    training.setCoach({ [k]: $('c-' + k).value / 100 });
    training.finds.push({ generation: training.generation, text: `You set "${$('c-' + k).labels[0].textContent.toLowerCase()}" to ${$('c-' + k).value}%` });
  };
  $('coach').onclick = () => { const open = $('sliders').hidden; $('sliders').hidden = !open; press('coach', open); if (open) showData(false); };

  /* ---------- Buttons ---------- */
  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  function say(text, bad) { $('message').textContent = text; $('message').className = bad ? 'bad' : ''; noteUntil = performance.now() + (bad ? 12000 : 6000); }
  function setView(next) {
    view = next; owed = 0; noteUntil = 0;
    press('watch', view === 'best'); press('trained', view === 'trained'); press('life', view === 'story');
    $('lab').classList.toggle('story', view === 'story'); $('unlife').hidden = view !== 'story';
    if (view === 'best' || view === 'trained') startSolo();
    if (view === 'story') startRace();
  }
  const toggle = name => () => setView(view === name ? 'crowd' : name);
  $('watch').onclick = toggle('best'); $('trained').onclick = toggle('trained'); $('life').onclick = () => { showData(false); setView('story'); }; $('unlife').onclick = () => setView('crowd');
  $('trained').hidden = !builtIn;
  $('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Play' : 'Pause'; press('pause', paused); if (fast && !paused) practise(); };
  $('fast').onclick = () => { fast = !fast; press('fast', fast); if (fast) { say('Practising out of sight as fast as your computer can. The screen shows one generation in every few.'); if (!paused) practise(); } };
  function showData(open) { $('data').hidden = !open; if (open) { $('sliders').hidden = true; press('coach', false); } $('toggle').setAttribute('aria-expanded', String(open)); }
  $('toggle').onclick = () => showData($('data').hidden);
  $('reset').onclick = () => {
    if (!resetArmed) { resetArmed = performance.now() + 4000; $('reset').textContent = 'Forget it all?'; return say('Press again to wipe everything he has learned. Save to a file first if you want to keep it.'); }
    resetArmed = 0; $('reset').textContent = 'Start from 0'; CM.Memory.forget(); $('carry').hidden = true; begin(); say('Wiped. He is a complete beginner again.');
  };
  $('save').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CM.Memory.pack(training)], { type: 'application/json' }));
    a.download = `crash-dummy-generation-${training.generation - 1}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say('Saved everything he has learned to your downloads folder.');
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const saved = CM.Memory.unpack(await file.text());
    if (!saved) return say('That file is not one of this dummy\'s brains, so nothing was changed. (The old cartoon man\'s brains do not fit this body.)', true);
    begin(saved); autosave(); say(`Loaded. He carries on from generation ${saved.reached}.`);
  };
  $('graph').onpointermove = e => { hoverX = e.offsetX; };
  $('graph').onpointerleave = () => { hoverX = null; };

  const earlier = CM.Memory.setAside(); // every visit starts from zero; last time's learner is one click away
  if (matchMedia('(max-width: 900px)').matches) { $('sliders').hidden = true; press('coach', false); }
  begin();
  if (earlier) {
    $('carry').hidden = false; $('carry').textContent = `Carry on from generation ${earlier.reached}`;
    $('carry').onclick = () => { $('carry').hidden = true; begin(earlier); autosave(); say(`Welcome back. He remembers everything up to generation ${earlier.reached - 1}.`); };
  }
  for (const [target, event] of [[window, 'pagehide'], [document, 'visibilitychange']]) target.addEventListener(event, () => { if (event === 'pagehide' || document.hidden) autosave(); });
  requestAnimationFrame(frame);
  CM.debug = { state: () => ({ training, crowd, solo, race, view, paused, fast, busy, crew }) };
})(globalThis.CM);
