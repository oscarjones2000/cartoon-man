/* GAME — the referee: runs the generations, listens to the buttons and asks the drawing module for pictures. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP;
  const challenge = CM.CHALLENGES.walk;
  const newSeed = () => Math.floor(Math.random() * 1e9);
  const stage = new D.Stage($('stage'));

  let training, lead, demo = null, demoRest = 0, race = null, raceRest = 0;
  let view = 'crowd'; // 'crowd', 'best' (watch best only) or 'story' (life story)
  let saveFailed = false, savedAt = 0;
  let speed = 1, paused = false, owed = 0, demoOwed = 0, hoverX = null, clock = 0, resetArmed = 0;

  function begin(saved) {
    training = new CM.Training(newSeed(), challenge);
    if (saved) training.restore(saved);
    lead = training.trials[0]; demo = race = null; setView('crowd');
  }

  function trainingTick() {
    let running = 0;
    for (const t of training.trials) {
      if (!t.done) { running++; t.step(); }
      else if ((t.flop = (t.flop || 0) + 1) < 70) t.step(); // let him finish collapsing
    }
    if (!running) { training.finish(); lead = training.trials[0]; if (performance.now() - savedAt > 2000) autosave(); }
  }
  function chooseLead() {
    let far = null; for (const t of training.trials) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t;
    if (far && (lead.done ? lead.flop > 45 : far.scorer.distance > lead.scorer.distance + 0.6)) lead = far;
  }
  function startDemo() { demo = new CM.Trial(training.best.genes, newSeed(), challenge); demo.of = training.best; demoRest = 0; }

  /* Life story: the best walker from each milestone, all given the same starting wobble. */
  const MOST_LANES = 10;
  function startRace() {
    const all = training.story, seed = newSeed();
    const shown = all.length > MOST_LANES ? [all[0], ...all.slice(1 - MOST_LANES)] : all;
    race = shown.map((c, i) => ({ chapter: c, title: `Gen ${c.generation}` + (i && shown[i - 1].from === c.from ? ' (same brain)' : ''), trial: new CM.Trial(c.genes, seed, challenge) })); raceRest = 0;
    $('stage').parentElement.style.minHeight = CM.Drawing.Stage.grid(race.length, $('stage').clientWidth).rows * 210 + 'px';
  }
  function raceTick() {
    for (const r of race) if (!r.trial.done || (r.flop = (r.flop || 0) + 1) < 70) r.trial.step();
    if (race.every(r => r.trial.done) && (raceRest += STEP) > 3.5) startRace();
  }
  const laneNote = t => { const s = t.scorer; return s.distance.toFixed(1) + ' m, ' + (t.done ? CM.Story.ENDINGS[s.ending][1] : s.steps + (s.steps === 1 ? ' step' : ' steps')); };

  function autosave() {
    if (!training.best) return;
    savedAt = performance.now();
    const ok = CM.Memory.store(training);
    if (!ok && !saveFailed) say('This browser will not let me autosave. Use Save brain before you close the page.', true);
    saveFailed = !ok;
  }

  let before = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - before) / 1000); before = now;
    if (!paused) {
      clock += dt;
      if (view !== 'crowd') { // replays always play at normal speed while training carries on behind it
        for (demoOwed += dt; demoOwed >= STEP; demoOwed -= STEP) {
          if (view === 'story') raceTick();
          else { demo.step(); if (demo.done && (demoRest += STEP) > 1.8) startDemo(); }
        }
      }
      const max = speed === 'max', until = performance.now() + (max ? 24 : 13);
      owed = max ? Infinity : owed + dt * speed;
      while (owed >= STEP) { trainingTick(); owed -= STEP; if (performance.now() > until) { owed = 0; break; } }
      if (!isFinite(owed)) owed = 0;
      chooseLead();
    }
    draw(dt);
    requestAnimationFrame(frame);
  }

  function draw(dt) {
    const { trials, history, record, best, generation } = training;
    // In the life story, the numbers and the live brain follow the most experienced man.
    const star = view === 'best' ? demo : view === 'story' ? race[race.length - 1].trial : lead;
    if (view === 'story') stage.drawLanes({ runners: race.map(r => ({ trial: r.trial, title: r.title, note: laneNote(r.trial) })), dt, time: clock, level: challenge.level });
    else stage.draw({ trials, star, record, ghosts: view === 'crowd', dt, time: clock, level: challenge.level });
    D.drawBrain($('brain'), star && star.brain);
    const hit = D.drawGraph($('graph'), history, hoverX), tip = $('tip');
    tip.hidden = !hit;
    if (hit) { tip.textContent = `Generation ${hit.point.generation}: best ${hit.point.best.toFixed(1)} m, average ${hit.point.average.toFixed(1)} m`; tip.style.left = Math.min(Math.max(hit.x, 95), $('graph').clientWidth - 95) + 'px'; }
    const set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
    set('generation', String(generation));
    set('record', record.toFixed(1) + ' m');
    set('now', star.scorer.distance.toFixed(1) + ' m');
    set('steps', String(star.scorer.steps));
    set('alive', trials.filter(t => !t.done).length + ' of ' + trials.length);
    set('caption', paused ? 'Paused' : view === 'best' ? `Best brain so far, from generation ${demo.of.generation}. Training carries on behind the scenes.`
      : 'In colour: the current leader. In grey: the rest of his generation.');
    set('status', CM.Story.describe(generation, best && best.ability));
    $('life').disabled = !training.story.length; $('watch').disabled = !best; $('save').disabled = !best;
    if (resetArmed && performance.now() > resetArmed) { resetArmed = 0; $('reset').textContent = 'Reset'; }
  }

  /* ---------- Buttons ---------- */
  function say(text, bad) { $('message').textContent = text; $('message').className = bad ? 'bad' : ''; }
  function setView(next) {
    view = next; demoOwed = 0;
    $('watch').setAttribute('aria-pressed', String(view === 'best')); $('life').setAttribute('aria-pressed', String(view === 'story'));
    $('stage').parentElement.classList.toggle('lanes', view === 'story'); $('stage').parentElement.style.minHeight = '';
    if (view === 'best') startDemo();
    if (view === 'story') startRace();
  }
  $('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Play' : 'Pause'; $('pause').setAttribute('aria-pressed', String(paused)); };
  for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => {
    speed = b.dataset.speed === 'max' ? 'max' : Number(b.dataset.speed); owed = 0;
    for (const o of document.querySelectorAll('[data-speed]')) o.setAttribute('aria-pressed', String(o === b));
  };
  $('watch').onclick = () => { setView(view === 'best' ? 'crowd' : 'best'); say(''); };
  $('life').onclick = () => {
    setView(view === 'story' ? 'crowd' : 'story');
    say(view === 'story' ? 'The best walker he had at each milestone, all from the same start. Training carries on behind.' : '');
  };
  $('reset').onclick = () => {
    if (!resetArmed) { resetArmed = performance.now() + 4000; $('reset').textContent = 'Forget it all?'; return say('Press again to wipe his memory. Save his brain first if you want to keep it.'); }
    resetArmed = 0; $('reset').textContent = 'Reset'; CM.Memory.forget(); begin(); say('Memory wiped. He is a complete beginner again.');
  };
  $('save').onclick = () => {
    const best = training.best;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CM.Memory.pack(training)], { type: 'application/json' }));
    a.download = `cartoon-man-brain-generation-${best.generation}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say(`Saved his best brain and life story to your downloads folder.`);
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const saved = CM.Memory.unpack(await file.text());
    if (!saved) return say('That file is not one of his brains, so nothing was changed. Pick a file made with the Save button.', true);
    begin(saved); setView('best'); autosave();
    say(`Loaded his brain from generation ${saved.generation}. Press "Watch best only" again to see the whole crowd.`);
  };
  $('graph').onpointermove = e => { hoverX = e.offsetX; };
  $('graph').onpointerleave = () => { hoverX = null; };

  // Pick up where he left off last time, if there was a last time.
  const last = CM.Memory.recall();
  begin(last);
  if (last) say(`Welcome back. He remembers everything up to generation ${last.reached - 1}.`);
  for (const [target, event] of [[window, 'pagehide'], [document, 'visibilitychange']]) target.addEventListener(event, () => { if (event === 'pagehide' || document.hidden) autosave(); });
  requestAnimationFrame(frame);
  CM.debug = { state: () => ({ training, demo, race, view, paused, speed }) };
})(globalThis.CM);
