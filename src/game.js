/* GAME — the referee: runs the generations, listens to the buttons and asks the drawing module for pictures. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP;
  const FILE_KIND = 'cartoon-man-brain', FILE_VERSION = 1;
  const challenge = CM.CHALLENGES.walk;
  const newSeed = () => Math.floor(Math.random() * 1e9);
  const stage = new D.Stage($('stage'));

  let training, lead, demo = null, demoRest = 0;
  let speed = 1, paused = false, watching = false, owed = 0, demoOwed = 0, hoverX = null, clock = 0, resetArmed = 0;

  function begin(saved) {
    training = new CM.Training(newSeed(), challenge);
    if (saved) training.restore(saved);
    lead = training.trials[0]; demo = null; setWatching(false);
  }

  function trainingTick() {
    let running = 0;
    for (const t of training.trials) {
      if (!t.done) { running++; t.step(); }
      else if ((t.flop = (t.flop || 0) + 1) < 70) t.step(); // let him finish collapsing
    }
    if (!running) { training.finish(); lead = training.trials[0]; if (training.generation === 3) say(''); }
  }
  function chooseLead() {
    let far = null; for (const t of training.trials) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t;
    if (far && (lead.done ? lead.flop > 45 : far.scorer.distance > lead.scorer.distance + 0.6)) lead = far;
  }
  function startDemo() { demo = new CM.Trial(training.best.genes, newSeed(), challenge); demo.of = training.best; demoRest = 0; }

  let before = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - before) / 1000); before = now;
    if (!paused) {
      clock += dt;
      if (watching) { // the demo always plays at normal speed while training carries on behind it
        for (demoOwed += dt; demoOwed >= STEP; demoOwed -= STEP) { demo.step(); if (demo.done && (demoRest += STEP) > 1.8) startDemo(); }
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
    const star = watching ? demo : lead;
    stage.draw({ trials, star, record, ghosts: !watching, dt, time: clock, level: challenge.level });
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
    set('caption', paused ? 'Paused' : watching ? `Best brain so far, from generation ${demo.of.generation}. Training carries on behind the scenes.`
      : 'In colour: the current leader. In grey: the rest of his generation.');
    $('watch').disabled = !best; $('save').disabled = !best;
    if (resetArmed && performance.now() > resetArmed) { resetArmed = 0; $('reset').textContent = 'Reset'; }
  }

  /* ---------- Buttons ---------- */
  function say(text, bad) { $('message').textContent = text; $('message').className = bad ? 'bad' : ''; }
  function setWatching(on) { watching = on; $('watch').setAttribute('aria-pressed', String(on)); if (on) startDemo(); }
  $('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Play' : 'Pause'; $('pause').setAttribute('aria-pressed', String(paused)); };
  for (const b of document.querySelectorAll('[data-speed]')) b.onclick = () => {
    speed = b.dataset.speed === 'max' ? 'max' : Number(b.dataset.speed); owed = 0;
    for (const o of document.querySelectorAll('[data-speed]')) o.setAttribute('aria-pressed', String(o === b));
  };
  $('watch').onclick = () => { if (training.best) setWatching(!watching); say(''); };
  $('reset').onclick = () => {
    if (!resetArmed) { resetArmed = performance.now() + 4000; $('reset').textContent = 'Forget it all?'; return say('Press again to wipe his memory. Save his brain first if you want to keep it.'); }
    resetArmed = 0; $('reset').textContent = 'Reset'; begin(); say('Memory wiped. He is a complete beginner again.');
  };
  $('save').onclick = () => {
    const best = training.best, data = Object.assign({ kind: FILE_KIND, version: FILE_VERSION }, training.save());
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = `cartoon-man-brain-generation-${best.generation}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say(`Saved the best brain (generation ${best.generation}) to your downloads folder.`);
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    try { load(JSON.parse(await file.text())); }
    catch (err) { say('That file is not one of his brains, so nothing was changed. Pick a file made with the Save button.', true); }
  };
  function load(d) {
    const num = v => typeof v === 'number' && isFinite(v);
    const ok = d && d.kind === FILE_KIND && d.version === FILE_VERSION && Array.isArray(d.genes) && d.genes.length === CM.BrainSpec.GENES && d.genes.every(num)
      && [d.generation, d.score, d.distance, d.reached, d.record].every(num) && Array.isArray(d.history) && d.history.every(p => p && [p.generation, p.best, p.average, p.score].every(num));
    if (!ok) throw new Error('not a brain');
    begin(d); setWatching(true);
    say(`Loaded a brain from generation ${d.generation}. Press "Watch best only" again to see the whole crowd.`);
  }
  $('graph').onpointermove = e => { hoverX = e.offsetX; };
  $('graph').onpointerleave = () => { hoverX = null; };

  begin();
  requestAnimationFrame(frame);
  CM.debug = { state: () => ({ training, demo, watching, paused, speed }) };
})(globalThis.CM);
