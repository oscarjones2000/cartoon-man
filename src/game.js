/* LAB — runs the show: training, buttons, saving, and asking the drawing module for pictures. */
(function (CM) {
  'use strict';
  const $ = id => document.getElementById(id), D = CM.Drawing, STEP = CM.Physics.STEP;
  const challenge = CM.CHALLENGES.walk, newSeed = () => Math.floor(Math.random() * 1e9);
  const stage = new D.Stage($('stage'));
  const builtIn = $('trained-data') ? CM.Memory.unpack($('trained-data').textContent) : null; // the dummy trained in advance

  const PACES = [0, 5, 10, 20, 50, 100, 200, Infinity], PACE_SLOT = 'crash-test-dummy/pace'; let paceStep = PACES.length - 1;
  try { const p = localStorage.getItem(PACE_SLOT); if (p !== null && PACES[+p] !== undefined) paceStep = +p; } catch (e) { /* start at no limit */ }
  const pace = () => PACES[paceStep] || Infinity; // 0 lets the current generation finish, then stops
  let training, crowd, lead; // crowd = the attempts on screen
  let view = 'crowd';        // 'crowd', 'best' (your best so far), 'trained' (built in) or 'story'
  let solo = null, tool = 'grab', hand = null, tempo = 1, // the dummy you can poke, the chosen tool, your hand, the speed of time
     race = null, raceRest = 0;
  let paused = false, fast = paceStep > 0, shownFinds = -1, crew = null, busy = false, saveFailed = false, savedAt = 0;
  let asleep = true; // while the front door or the game is showing, the sandbox stops completely
  let owed = 0, hoverX = null, resetArmed = 0, noteUntil = 0;

  function begin(saved) {
    const old = training, coach = old && old.coach, world = old && old.world; training = new CM.Training(newSeed(), challenge);
    if (saved) training.restore(saved); else if (coach) { training.coach = Object.assign({}, coach); training.world = Object.assign({}, world); training.fixed = old.fixed; training.items = old.items; training.finish = old.finish; } // the lab stays as you set it up
    race = null; watched = null; groups = []; habit = {}; habitWas = {}; setView('crowd'); gather(); if (saved && training.finish && stage.view) { zooms[0] = Math.max(LEAST, Math.min(zooms[0], fitZoom())); showZoom(); } showCoach(); showLab(); shownFinds = -1;
    if (fast && !paused) practise();
  }
  function gather() { // put the current generation on screen
    const jobs = training.jobs(busy);
    crowd = { generation: training.generation, training, course: jobs[0].lesson, shoves: [], trials: jobs.map(j => new CM.Trial(j.genes, j.seed, challenge, j.help, false, j.coach, j.world, j.lesson, j.keep)) };
    lead = crowd.trials[0];
    crowd.skipped = watched ? Math.max(0, crowd.generation - watched.generation - 1) : 0;
  }
  /* The panel on the left describes the fifty ON SCREEN and nothing else, however far ahead the background practice is. */
  let watched = null, groups = []; // how the previous fifty on screen got on, and the few groups before them
  function tally() {
    const s = crowd.trials.map(t => t.scorer), n = f => s.filter(f).length, line = !!(crowd.course && crowd.course.finish), far = Math.max(...s.map(q => q.distance)), across = s.filter(q => q.crossed);
    return { generation: crowd.generation, line, going: n(q => !q.finished), made: n(q => (line ? q.crossed : q.ending === 'finished')), out: n(q => q.finished && !(line ? q.crossed : q.ending === 'finished')),
      far, who: s.findIndex(q => q.distance === far) + 1, fastest: across.length ? Math.min(...across.map(q => q.time)) : 0,
      past: s[0].hurdles && s[0].hurdles.length ? n(q => q.hurdles.every(h => h.past)) : null };
  }
  /* The blue Coach meters: the ten best of the fifty just watched. They move once, when a group finishes, then hold still. */
  let habit = {}, habitWas = {};
  function readHabits() {
    const top = crowd.trials.map(t => t.scorer.result()).sort((a, b) => b.score - a.score).slice(0, 10);
    for (const k of SLIDERS) habit[k] = top.reduce((a, q) => a + q.habits[k], 0) / top.length;
  }
  function progressed() { if (performance.now() - savedAt > 2000) autosave(); }

  function crowdTick() {
    let running = 0;
    for (const s of crowd.shoves) { s.body.applyForce({ x: s.fx, y: s.fy }, s.body.getWorldPoint(s.at), true); s.left--; } crowd.shoves = crowd.shoves.filter(s => s.left > 0);
    for (const t of crowd.trials) {
      if (!t.done) { running++; t.step(); }
      else if ((t.flop = (t.flop || 0) + 1) < 150) t.step(); // let him finish collapsing
    }
    if (running) return;
    // Everyone is done. Leave the result up for a few seconds before the next fifty line up.
    if (crowd.rest) { if ((crowd.rest += 1 / tempo) > (fast ? 480 : 180)) gather(); return; }
    crowd.rest = 1; watched = tally(); groups.push(watched); if (groups.length > 6) groups.shift(); readHabits();
    // What you just watched IS the training, unless the background helpers have already moved on.
    if (!busy && crowd.training === training && crowd.generation === training.generation) {
      const results = crowd.trials.map(t => t.scorer.result());
      training.absorb(results, training.checks(results).map(j => CM.runJob(j, challenge))); progressed();
    }
  }
  function chooseLead() {
    let far = null; for (const t of crowd.trials) if (!t.done && (!far || t.scorer.distance > far.scorer.distance)) far = t;
    if (far && (lead.done ? lead.flop > 90 : far.scorer.distance > lead.scorer.distance + 0.6)) lead = far;
  }

  /* Learn faster: whole generations run on the spare processor cores while the screen carries on at normal speed. */
  async function practise() {
    if (busy || asleep) return; busy = true;
    try {
      if (!crew) { crew = new CM.Crew(); crew.setRate(pace()); }
      while (fast && !paused && !asleep) {
        const t = training, first = await crew.run(t.jobs(), 'walk');
        if (t !== training) continue;
        const results = t.together(first, await crew.run(t.more(), 'walk'));
        if (t !== training) continue;
        const runs = await crew.run(t.checks(results), 'walk');
        if (t !== training) continue;
        t.absorb(results, runs); progressed();
      }
    } catch (e) { fast = false; crew = null; paceStep = 0; showLab(); say('This browser will not allow background practice, so he will learn at normal speed.', true); }
    busy = false;
    if (fast && !paused && !asleep) practise();
  }

  function startSolo() { const from = view === 'trained' ? builtIn : training.best; solo = new CM.Sandbox(from.genes, newSeed(), training.world, training.items.map(i => CM.Props.build(i, 1))); solo.of = from; if (hand) dropHand(); }
  const MOST_LANES = 10;
  function startRace() {
    const all = training.story, seed = newSeed(), shown = all.length > MOST_LANES ? [all[0], ...all.slice(1 - MOST_LANES)] : all;
    race = shown.map((c, i) => ({ title: `Gen ${c.generation}` + (i && shown[i - 1].from === c.from ? ' (same brain)' : ''), trial: new CM.Trial(c.genes, seed, challenge, 0, false, undefined, training.world) })); raceRest = 0;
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
    if (!ok && !saveFailed) say('This browser will not let me autosave. Use "Save to file" in Data before you close the page.', true);
    saveFailed = !ok;
  }

  let before = performance.now();
  function frame(now) {
    if (asleep) return;
    const dt = Math.min(0.05, (now - before) / 1000); before = now;
    if (!paused) {
      const until = performance.now() + 14, slow = tempo < 1;
      for (owed += dt * tempo; owed >= STEP; owed -= STEP) {
        const star = view === 'crowd' ? lead : solo;
        if (view !== 'story' && star) { star.before = slow ? star.body.pose() : null; if (star.props) for (const p of star.props) p.before = slow ? D.placeOf(p.body) : null; }
        if (view === 'story') raceTick();
        else if (view !== 'crowd') { moveHand(); solo.step(); if (solo.rest > 2.5 || solo.sense.hipX > (training.finish && !hand ? training.finish + 1.2 : 385) || solo.sense.hipX < -55) startSolo(); }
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
    if (view !== 'crowd' && view !== 'story' && solo.fallen) return solo.held ? 'He has gone limp. Let go and a fresh start follows.' : 'Down he goes. He can\'t get up by himself yet, so a fresh start follows in a moment.';
    if (view === 'trained') return 'The dummy I trained in advance. Your own learner is not affected.';
    if (view === 'best') return `Your best walker so far, from generation ${solo.of.generation}, with no harness.`;
    if (view === 'story') return '';
    const h = lead.body.help;
    return `Following No. ${crowd.trials.indexOf(lead) + 1}. ` + (h > 0 ? `The orange cable is the harness, holding him ${percent(h)}.` : 'No harness, all his own work.') + (training.before ? ' He is having a shake-up, so expect more falls for a while.' : '') + (crowd.skipped ? ` Since the 50 before, he has practised ${crowd.skipped} more generation${crowd.skipped > 1 ? 's' : ''} in the background.` : '');
  }
  function draw(dt) {
    const star = view === 'crowd' ? lead : view === 'story' ? race[race.length - 1].trial : solo;
    if (view === 'story') stage.drawLanes({ runners: race.map(r => ({ trial: r.trial, title: r.title, note: laneNote(r.trial) })), dt, level: challenge.level });
    else stage.draw({ trials: crowd.trials, star, ghosts: view === 'crowd', dt, level: challenge.level, floorPx: 70, blend: paused ? 1 : Math.min(1, owed / STEP), arrow: hand && hand.arrow, hold: !!hand || (paused && looking), plans: [...(view === 'crowd' ? plans() : []), ...ghost()], line: lineNow(), zoom: zooms[setup ? 1 : 0], track: track() });
    $('scroller').hidden = !paused || view === 'story'; if (document.activeElement !== $('l-along') || hand) $('l-along').value = stage.camX;
    $('clear').disabled = !training.items.length && !training.finish; press('fixed', training.fixed);
    if (performance.now() > noteUntil) $('message').hidden = true;
    const { best, story, history, generation } = training;
    $('crowd').disabled = !best && view === 'crowd'; $('save').disabled = !best; $('life').disabled = !story.length;
    if (resetArmed && performance.now() > resetArmed) { resetArmed = 0; $('reset').textContent = 'Reset'; }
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
  let shownGroups = null;
  function news() {
    const finds = training.finds.filter(f => view !== 'crowd' || f.generation <= crowd.generation), all = view === 'crowd', t = tally(), help = all ? lead.body.help : 0;
    put('p-progress', all ? `Progress: gen ${crowd.generation}` : 'Progress'); meters();
    if ($('progress').hidden) return;
    const did = q => `${q.made} ${q.line ? 'crossed the line' : 'lasted the whole turn'}`;
    put('gen', all ? `Generation ${crowd.generation}: ${crowd.rest ? 'final result' : 'on screen now'}` : view === 'trained' ? 'The trained dummy' : 'Your best walker'); put('caption', caption());
    put('latest', all ? `${did(t)}, ${t.out} fell or got stuck${t.going ? `, ${t.going} still going` : ''}. Furthest: No. ${t.who}, ${t.far.toFixed(1)} m.` : solo ? `This walk: ${Math.max(0, solo.sense.hipX - solo.startX).toFixed(1)} m so far.` : '');
    const old = all ? groups.filter(q => !crowd.rest || q !== watched).slice(-5).reverse() : [], text = old.map(q => `Gen ${q.generation}|${q.made} ${q.line ? 'crossed' : 'lasted'}|${q.far.toFixed(1)} m`).join('\n');
    if (text !== shownGroups) { // the last few groups, newest first
      shownGroups = text; $('before').hidden = !text;
      $('groups').replaceChildren(...text.split('\n').map(l => { const tr = document.createElement('tr'); for (const c of l.split('|')) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } return tr; }));
    }
    $('gauge').style.width = help * 100 + '%'; put('held', help > 0 ? `Harness ${percent(help)}` : 'No harness');
    lessons(all && t);
    const key = finds.length + ' ' + all; if (shownFinds === key) return; shownFinds = key;
    $('finds').replaceChildren(...finds.slice(-6).reverse().map(f => { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = `Gen ${f.generation} `; li.append(b, f.text); return li; }));
  }

  /* What he is learning to handle, because of what you did to him. */
  const rows = {};
  function lessons(t) { // t: the tally of the fifty on screen, or false when only one is being watched
    const w = training.world, now = {};
    if (w.gravity !== 1) now.gravity = { name: w.gravity < 1 ? 'Weaker gravity' : 'Stronger gravity', level: 1, note: LAB.gravity.text(Math.round(w.gravity * 100)) };
    if (w.grip !== 1) now.grip = { name: w.grip < 1 ? 'A slippery floor' : 'A grippy floor', level: 1, note: LAB.grip.text(Math.round(w.grip * 100)) };
    const { items, shove } = training, help = lead.body.help, count = k => { const n = items.filter(i => i.kind === k).length, w = k === 'box' && n > 1 ? 'boxes' : k + (n > 1 ? 's' : ''); return n ? [`${n} ${w}`] : []; };
    const alone = 'Press "Watch all 50" to see how many manage it.', up = t && !t.line ? t.made : 0;
    if (items.length) { const n = t && (t.past === null ? t.made : t.past); now.items = { name: [...count('box'), ...count('ball'), ...count('ramp')].join(', '), level: (n || 0) / 50, note: t ? `${n} of 50 got past ${items.length > 1 ? 'them all' : 'it'}.` : alone }; }
    if (training.finish) now.finish = { name: `Finish line at ${training.finish.toFixed(1)} m`, level: t ? t.made / 50 : 0, note: t ? `${t.made} of 50 crossed it.` + (t.fastest ? ` Fastest: ${t.fastest.toFixed(1)} seconds.` : '') : alone };
    if (shove) now.shove = { name: 'Your shoves', level: help ? 0 : shove.level, stop: true, note: help ? 'Joins in once he can walk without the harness.' : `${Math.round(shove.level * 100)}% as hard as you.` };
    $('lessons').hidden = !Object.keys(now).length;
    for (const k in rows) if (!now[k]) { rows[k].row.remove(); delete rows[k]; }
    for (const k in now) {
      let r = rows[k];
      if (!r) {
        const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; }; r = rows[k] = { row: el('div', 'lesson'), name: el('b'), note: el('span'), bar: el('div') };
        const track = el('div', 'track'); track.append(r.bar); r.row.append(r.name, r.note, track);
        if (now[k].stop) { const b = el('button'); b.textContent = 'Stop'; b.setAttribute('aria-label', 'Stop practising: ' + now[k].name); b.onclick = () => { training.stopShoves(); if (view === 'crowd') gather(); }; r.row.prepend(b); }
        $('lessons').append(r.row);
      }
      if (r.name.textContent !== now[k].name) r.name.textContent = now[k].name; if (r.note.textContent !== now[k].note) r.note.textContent = now[k].note; r.bar.style.width = now[k].level * 100 + '%';
    }
  }

  /* ---------- Coaching ---------- */
  const SLIDERS = Object.keys(CM.Scoring.COACH);
  function showCoach() { for (const k of SLIDERS) $('c-' + k).value = Math.round(training.coach[k] * 100); }
  for (const k of SLIDERS) $('c-' + k).onchange = () => {
    habitWas[k] = habit[k];
    training.setCoach({ [k]: $('c-' + k).value / 100 });
    training.finds.push({ generation: training.generation, text: `You set "${$('c-' + k).labels[0].textContent.toLowerCase()}" to ${$('c-' + k).value}%` });
  };
  const shareOf = v => Math.round(v * 100);
  function meters() {
    if ($('sliders').hidden) return;
    for (const k of SLIDERS) {
      const now = habit[k], was = habitWas[k]; if (now === undefined) { $('m-' + k).style.width = 0; put('n-' + k, 'Shows when these 50 finish'); $('w-' + k).hidden = true; continue; }
      $('m-' + k).style.width = shareOf(now) + '%'; $('w-' + k).hidden = was === undefined; if (was !== undefined) $('w-' + k).style.left = shareOf(was) + '%';
      put('n-' + k, `Last 50: ${shareOf(now)}%` + (was === undefined ? '' : `, was ${shareOf(was)}%`));
    }
  }

  /* ---------- Panels: all closed to begin with. Progress sits on the left, one other at a time on the right ---------- */
  const PANELS = ['progress', 'sliders', 'world', 'data'];
  function openPanel(name, open) {
    const alone = matchMedia('(max-width: 760px)').matches;
    for (const p of PANELS) { if (p === name) $(p).hidden = !open; else if (open && (alone || (p !== 'progress' && name !== 'progress'))) $(p).hidden = true; $('p-' + p).setAttribute('aria-expanded', String(!$(p).hidden)); }
  }
  for (const p of PANELS) $('p-' + p).onclick = () => openPanel(p, $(p).hidden);

  /* ---------- Your hands: grab, push, add and remove ---------- */
  /* There is one lab and one set of objects. In the crowd, the tools act on all fifty. Only Grab needs a single dummy. */
  const plans = () => training.items.filter(i => hand && hand.item === i.id).map(i => CM.Props.build(Object.assign({}, i, { x: hand.x }), 1)); // where the one you are moving will land
  function pickItem(x, y, slack) { let best = null, near = slack; for (const i of training.items) { const p = CM.Props.build(i, 1), d = CM.Props.distanceTo(p, x - p.x, y - p.y); if (d < near) { near = d; best = i; } } return best; }
  function pickRunner(x, y, slack) { for (const t of [lead, ...crowd.trials]) if (!t.done) { const hit = CM.Props.pickPart(t.body, x, y, slack); if (hit) return hit; } return null; }
  function shoveAll(part, ix, iy) { // the same shove, on the same part, for everyone still on his feet
    for (const t of crowd.trials) if (!t.done) { const body = t.body.parts[part], k = Math.min(1, 200 * Math.min(1, body.getMass() / 3) / (Math.hypot(ix, iy) || 1)); crowd.shoves.push({ body, at: body.getLocalCenter(), fx: ix * k * 10, fy: iy * k * 10, left: 12 }); }
    training.shoved(ix);
  }
  /* Everyone back to the start line, so all meet the change together. While paused the picture stays frozen: the change
     shows at once, and they line up again when you press Play. */
  function restart() {
    watched = null; groups = []; crowd.shoves = []; if (!paused) return gather();
    crowd.stale = true; const b = lead.body;
    for (const p of [...b.props]) b.world.destroyBody(p.body);
    b.props.length = 0; if (b.ramps) b.ramps.length = 0;
    for (const i of training.items) CM.Props.put(b, CM.Props.build(i, 1));
  }
  const canvas = $('stage');
  function where(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  /* Zoom: one setting for watching, one for setting up. 1 = close up. */
  const zooms = [1, 0.6], LEAST = 0.12;
  /* From just behind the start to just past the finish. With no line, a good walker covers about 16 metres in his turn. */
  const track = () => (training.finish ? [-1, training.finish + 1.5] : view === 'crowd' ? [-1, 17] : null);
  const fitZoom = () => { const t = track() || [-1, 17]; return stage.view ? stage.view.w / (t[1] - t[0]) / stage.view.base : 1; };
  function zoomTo(z) { zooms[setup ? 1 : 0] = Math.max(LEAST, Math.min(1, z)); showZoom(); }
  const zoomNow = () => zooms[setup ? 1 : 0], showZoom = () => { put('v-zoom', Math.round(zoomNow() * 100) + '%'); $('z-out').disabled = zoomNow() <= LEAST; $('z-in').disabled = zoomNow() >= 1; };
  let setup = false; // setting up a challenge: stopped, zoomed out, everyone waiting at the start line
  function setUp(on) {
    if (on) { if (view !== 'crowd') setView('crowd'); if (!paused) pause(true); gather(); setup = true; look(2.5); say('Set up your challenge. Scroll or drag to look along the floor, choose a thing below and tap to place it, drag things to move them. Then press Go.'); }
    else { setup = false; pause(false); choose('grab'); noteUntil = 0; }
    $('setup').textContent = setup ? 'Go' : 'Set up'; press('setup', setup); showZoom(); $('pause').hidden = setup;
  }
  let looking = false; // paused, and you have slid the view along to look at another part of the floor
  const look = x => { looking = true; stage.camX = Math.max(-1, Math.min(15, x)); };
  function moveHand() { // the lab scrolls under your finger, so work out afresh where it is pointing
    if (!hand) return; if (hand.kind === 'look') return look(hand.cam - (hand.at[0] - hand.from) / stage.view.scale);
    const [x, y] = stage.toLab(...hand.at);
    if (hand.kind === 'move') { hand.x = Math.max(1.2, Math.min(15, x + hand.offset)); if (hand.prop) hand.prop.body.setPosition({ x: hand.x, y: hand.home.y }); }
    else if (hand.kind === 'grab') solo.drag(x, y);
    else { const b = hand.hit.body.getWorldPoint(hand.spot); hand.arrow = [b.x, b.y, b.x + x - hand.from[0], b.y + y - hand.from[1]]; }
  }
  function dropHand() { if (hand && hand.kind === 'grab' && solo) { const p = solo.held && solo.held.prop; if (p && p.kind) training.moveItem(p.id, p.body.getPosition().x); solo.release(); } hand = null; canvas.classList.remove('holding'); }
  canvas.onpointerdown = e => {
    if (hand || view === 'story' || e.button > 0) return;
    const at = where(e), [x, y] = stage.toLab(...at), slack = e.pointerType === 'touch' ? 0.12 : 0.05;
    const thing = paused && view === 'crowd' && KINDS.includes(tool) && pickItem(x, y, slack);
    if (thing) hand = { kind: 'move', at, id: e.pointerId, item: thing.id, x: thing.x, offset: thing.x - x };
    else if (KINDS.includes(tool)) { if (!paused) return place(tool, x); hand = { kind: 'look', at, id: e.pointerId, from: at[0], cam: stage.camX, place: tool }; }
    if (hand) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ } canvas.classList.add('holding'); return; }
    if (training.finish && (tool === 'grab' || tool === 'remove') && Math.abs(x - training.finish) < slack + 0.06 + (y > 1.7 ? 0.35 : 0) && y < 2.05 && !(view === 'crowd' ? pickItem(x, y, slack) : solo.pick(x, y, slack))) {
      if (tool === 'remove') { training.setFinish(null); if (view === 'crowd') restart(); return; }
      hand = { kind: 'move', at, id: e.pointerId, item: 'finish', x: training.finish, offset: training.finish - x };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
      canvas.classList.add('holding'); return;
    }
    if (paused && tool === 'grab' && !(view === 'crowd' ? pickItem(x, y, slack) : solo.pick(x, y, slack, true))) { // nothing there: slide the view along the floor
      looking = true; hand = { kind: 'look', at, id: e.pointerId, from: at[0], cam: stage.camX };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
      canvas.classList.add('holding'); return;
    }
    if (paused && tool === 'push') return say('Press Play first: nobody can be pushed while the lab is paused.');
    if (paused && tool === 'grab' && view !== 'crowd') { // slide an object along while everything else stands still
      const hit = solo.pick(x, y, slack, true);
      const p = hit.prop, from = p.body.getPosition(); hand = { kind: 'move', at, id: e.pointerId, item: p.id, prop: p, home: { x: from.x, y: from.y }, x: from.x, offset: from.x - x };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
      canvas.classList.add('holding'); return;
    }
    if (view === 'crowd') {
      const item = pickItem(x, y, slack);
      if (tool === 'remove') { if (item) { training.removeItem(item.id); restart(); } else say('Tap a box, ball or ramp to remove it.'); return; }
      const hit = tool === 'push' ? pickRunner(x, y, 0.15) : null;
      if (tool === 'push') { if (!hit) return say('Press on one of them, then drag to aim. All fifty get the same push.'); hand = { kind: 'push', at, id: e.pointerId, hit, from: [x, y], spot: hit.body.getLocalPoint({ x, y }) }; }
      else if (item) hand = { kind: 'move', at, id: e.pointerId, item: item.id, x: item.x, offset: item.x - x };
      else return say(pickRunner(x, y, slack) ? 'To pick him up, press "Watch the best one" first. Here you can move objects, and push all fifty.' : 'Press on an object to move it.');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
      canvas.classList.add('holding'); return;
    }
    if (tool === 'remove') { const hit = solo.pick(x, y, slack, true); if (hit) { training.removeItem(hit.prop.id); solo.remove(hit.prop); } else say('Tap a box, ball or ramp to remove it.'); return; }
    if (tool === 'grab') { const hit = solo.grab(x, y) || (slack > 0.05 && solo.pick(x, y, slack) && solo.grab(...nearest(x, y))); if (!hit) return; hand = { kind: 'grab', at, id: e.pointerId }; }
    else { const hit = solo.pick(x, y, 0.15); if (!hit) return say('Press on him, or on an object, then drag to aim the push.'); hand = { kind: 'push', at, id: e.pointerId, hit, from: [x, y], spot: hit.body.getLocalPoint({ x, y }) }; }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the pointer has already gone */ }
    canvas.classList.add('holding');
  };
  const nearest = (x, y) => { let best = [x, y]; for (let r = 0.02; r <= 0.14; r += 0.02) for (let a = 0; a < 12; a++) { const q = [x + r * Math.cos(a * 0.5236), y + r * Math.sin(a * 0.5236)]; if (solo.pick(...q, 0.01)) return q; } return best; };
  canvas.onpointermove = e => { hover = where(e); if (hand && e.pointerId === hand.id) { hand.at = where(e); if (hand.kind === 'move' || hand.kind === 'look') moveHand(); } };
  canvas.onpointerup = e => {
    if (!hand || e.pointerId !== hand.id) return;
    if (hand.kind === 'look' && hand.place && Math.abs(where(e)[0] - hand.from) < 6) { const kind = hand.place; look(hand.cam); const [x] = stage.toLab(...hand.at); dropHand(); return place(kind, x); } // a tap, not a drag
    if (hand.kind === 'move') { hand.at = where(e); moveHand(); const { item, x, prop, home } = hand; dropHand(); if (training.moveItem(item, x)) { if (item === 'finish') { zooms[0] = Math.max(LEAST, Math.min(zooms[0], fitZoom())); showZoom(); } } else { say('There is no room there. Leave a gap, and keep clear of the start line.'); if (prop) prop.body.setPosition(home); } if (view === 'crowd') restart(); return; }
    if (hand.kind === 'push') {
      hand.at = where(e); moveHand(); const [x1, y1, x2, y2] = hand.arrow; let ix = (x2 - x1) * 200, iy = (y2 - y1) * 200;
      if (Math.hypot(ix, iy) < 12) { ix = x1 < hand.hit.body.getWorldCenter().x ? 60 : -60; iy = 0; } // a quick tap: a nudge away from the side you tapped
      if (view === 'crowd') shoveAll(hand.hit.part, ix, iy); else { solo.push(hand.hit, x1, y1, ix, iy); if (hand.hit.part) training.shoved(ix); }
    }
    dropHand();
  };
  canvas.onpointercancel = dropHand;
  canvas.onkeydown = e => { const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!way || view === 'story') return; e.preventDefault(); if (paused) return look(stage.camX + way * 0.5); if (view === 'crowd') return shoveAll('torso', way * 60, 0); const b = solo.body.parts.torso, c = b.getWorldCenter(); solo.push({ body: b }, c.x, c.y, way * 60, 0); training.shoved(way * 60); };

  const lineNow = () => {
    if (tool === 'finish' && view !== 'story') return { x: hover ? stage.toLab(...hover)[0] : stage.camX + 0.6, faint: true };
    return hand && hand.item === 'finish' ? { x: hand.x, faint: true } : training.finish ? { x: training.finish } : null;
  };
  const KINDS = ['box', 'ball', 'ramp', 'finish'], TOOLS = ['grab', 'push', 'remove', ...KINDS];
  let boxSize = 0.2, boxWide = 0.2, hover = null;
  const showSize = () => { put('v-size', `${Math.round(boxSize * 100)} cm`); put('v-wide', `${Math.round(boxWide * 100)} cm`); };
  $('l-size').oninput = () => { boxSize = +$('l-size').value / 100; hover = null; showSize(); }; $('l-wide').oninput = () => { boxWide = +$('l-wide').value / 100; hover = null; showSize(); }; showSize();
  /* While you choose, a dashed box shows how big it will be and where it will go. */
  const ghost = () => (tool === 'box' && view !== 'story' && !training.full ? [CM.Props.build({ id: 0, kind: 'box', v: 0, x: hover ? stage.toLab(...hover)[0] : stage.camX + 0.6, size: boxSize, wide: boxWide }, 1)] : []);
  function choose(next) { tool = next; hover = null; $('sizer').hidden = tool !== 'box'; for (const t of TOOLS) press('t-' + t, t === tool); }
  for (const t of TOOLS) $('t-' + t).onclick = () => {
    if (view === 'story') return; dropHand(); choose(t);
    if (KINDS.includes(t)) say(t === 'finish' ? 'Now tap the floor where you want the finish line. Just past a box works well.' : training.full ? 'Six objects is the most the lab can hold. Remove something first.' : `Now tap the floor where you want the ${t}.`);
  };
  function place(kind, x) {
    if (kind === 'finish') {
      if (!training.setFinish(x)) return say('The finish line has to be between 1.5 and 15 metres from the start.');
      zooms[0] = Math.max(LEAST, Math.min(zooms[0], fitZoom())); showZoom(); // the whole track in view, so the camera can stand still
      if (!setup) choose('grab'); if (view === 'crowd') restart(); return say(`Finish line at ${training.finish.toFixed(1)} metres. Crossing it on his feet is now worth more than anything else.`);
    }
    if (training.full) return say('Six objects is the most the lab can hold. Remove something first.');
    if (!training.room(kind, x, 0, boxWide)) return say('There is no room there. Leave a gap, and keep clear of the start line.');
    const item = training.addItem(kind, x, boxSize, boxWide), how = training.fixed ? ', fixed to the floor' : ''; if (!setup) choose('grab');
    if (view === 'crowd') { restart(); say(`Placed${how}. All fifty now face it.`); }
    else { solo.add(item); say(`Placed${how}. The whole crowd will practise with it too.`); }
  }
  $('clear').onclick = () => { if (training.finish) training.setFinish(null); for (const i of [...training.items]) training.removeItem(i.id); if (solo) for (const p of [...solo.props]) solo.remove(p); if (view === 'crowd') restart(); };

  /* ---------- The lab itself: gravity, grip and slow motion ---------- */
  const LAB = {
    gravity: { read: () => training.world.gravity * 100, text: v => (v === 100 ? 'Earth' : `${(v / 100).toFixed(2).replace(/0$/, '')} × Earth`), set: v => changeLab({ gravity: v / 100 }) },
    grip: { read: () => training.world.grip * 100, text: v => (v === 100 ? 'normal' : v < 30 ? `${v}%, like ice` : `${v}%`), set: v => changeLab({ grip: v / 100 }) },
    pace: { read: () => paceStep, text: v => (v === 0 ? 'only what you see' : PACES[v] === Infinity ? 'no limit' : `up to ${PACES[v]} tries a second`), set: v => setPace(v) },
    slow: { read: () => 100 - tempo * 100, text: v => (v === 0 ? 'off' : `${100 - v}% speed`), set: v => { tempo = (100 - v) / 100; } },
  };
  /* How many tries a second the background helpers may make. Fifty tries make one generation. */
  function setPace(v) {
    paceStep = v; try { localStorage.setItem(PACE_SLOT, v); } catch (e) { /* not remembered next time */ }
    const was = fast; fast = v > 0; if (crew) crew.setRate(pace()); if (fast && !was && !paused) practise();
  }
  let counted = { at: performance.now(), done: 0 };
  setInterval(() => { // what it is really managing
    const now = performance.now(), done = (crew && crew.done) || 0, rate = (done - counted.done) * 1000 / (now - counted.at); counted = { at: now, done };
    put('real', !fast ? 'He learns only from the fifty on screen.' : paused ? 'Paused.' : `Really doing about ${Math.round(rate)} tries a second. ${rate < 50 ? `A new generation about every ${rate > 0 ? Math.max(1, Math.round(50 / rate)) : '?'} seconds.` : `About ${(rate / 50).toFixed(1)} generations a second.`}`);
  }, 2000);
  function changeLab(world) { training.setWorld(world); for (const t of [...crowd.trials.map(c => c.body), ...(solo ? [solo] : [])]) t.setWorld(training.world); }
  function showLab() { for (const k in LAB) { const v = Math.round(LAB[k].read()); $('l-' + k).value = v; put('v-' + k, LAB[k].text(v)); } }
  for (const k in LAB) $('l-' + k).oninput = () => { const v = +$('l-' + k).value; LAB[k].set(v); put('v-' + k, LAB[k].text(v)); };
  $('normal').onclick = () => { tempo = 1; changeLab(CM.Physics.WORLD); showLab(); };

  /* ---------- Buttons ---------- */
  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));
  function say(text, bad) { $('message').hidden = false; $('message').textContent = text; $('message').className = bad ? 'bad' : ''; noteUntil = performance.now() + (bad ? 12000 : 6000); }
  function setView(next) {
    dropHand(); solo = null; looking = false;
    if (setup && next !== 'crowd') { setup = false; $('setup').textContent = 'Set up'; press('setup', false); $('pause').hidden = false; showZoom(); }
    view = next; owed = 0; noteUntil = 0;
    $('crowd').textContent = view === 'crowd' ? 'Watch the best one' : 'Watch all 50'; press('trained', view === 'trained'); press('life', view === 'story');
    $('lab').classList.toggle('story', view === 'story'); $('unlife').hidden = view !== 'story'; $('sizer').hidden = view === 'story' || tool !== 'box'; $('zoom').hidden = view === 'story';
    if (view === 'best' || view === 'trained') startSolo();
    if (view === 'story') startRace();
  }
  const toggle = name => () => setView(view === name ? 'crowd' : name);
  $('crowd').onclick = () => setView(view === 'crowd' ? 'best' : 'crowd'); $('trained').onclick = toggle('trained'); $('life').onclick = () => { setView('story'); }; $('unlife').onclick = () => setView('crowd');
  $('trained').hidden = !builtIn;
  $('setup').onclick = () => setUp(!setup);
  $('l-along').oninput = () => look(+$('l-along').value);
  $('z-fit').onclick = () => { looking = false; zoomTo(fitZoom()); if (setup) { const t = track(); look((t[0] + t[1]) / 2); } };
  $('z-out').onclick = () => zoomTo(zoomNow() / 1.25); $('z-in').onclick = () => zoomTo(zoomNow() * 1.25); showZoom();
  let pinch = 1; // Safari reports a trackpad pinch in its own way
  canvas.addEventListener('gesturestart', e => { e.preventDefault(); pinch = zoomNow(); }); canvas.addEventListener('gesturechange', e => { e.preventDefault(); if (view !== 'story') zoomTo(pinch * e.scale); });
  canvas.addEventListener('wheel', e => { if (view === 'story' || !stage.view) return; e.preventDefault(); const lines = e.deltaMode ? 20 : 1; if (e.ctrlKey || !paused) return zoomTo(zoomNow() * Math.exp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0015))); look(stage.camX + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * lines / stage.view.scale); }, { passive: false });
  $('pause').onclick = () => (setup ? setUp(false) : pause(!paused));
  function pause(on) { paused = on; looking = false; if (paused) say('Paused. You can still add, move and remove things. Scroll or drag the background to look further along.'); if (!paused) { dropHand(); if (crowd.stale) gather(); } $('pause').textContent = paused ? 'Play' : 'Pause'; press('pause', paused); if (fast && !paused) practise(); };
  $('fixed').onclick = () => { training.setFixed(!training.fixed); if (view === 'crowd') restart(); else startSolo(); };
  $('reset').onclick = () => {
    if (!resetArmed) { resetArmed = performance.now() + 4000; $('reset').textContent = 'Sure?'; return say('Press again and he forgets everything he has learned. Your objects and sliders stay. To keep him, save him first: press "Graph & save".'); }
    resetArmed = 0; $('reset').textContent = 'Reset'; CM.Memory.forget(); $('carry').hidden = true; begin(); say('Reset. He is a complete beginner again.');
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
  begin();
  if (earlier) {
    $('carry').hidden = false; $('carry').textContent = `Carry on from generation ${earlier.reached}`;
    $('carry').onclick = () => { $('carry').hidden = true; begin(earlier); autosave(); say(`Welcome back. He remembers everything up to generation ${earlier.reached - 1}.`); };
  }
  for (const [target, event] of [[window, 'pagehide'], [document, 'visibilitychange']]) target.addEventListener(event, () => { if (event === 'pagehide' || document.hidden) autosave(); });
  CM.Lab = { sleep(on) { if (on === asleep) return; asleep = on; if (on) return autosave(); before = performance.now(); owed = 0; requestAnimationFrame(frame); if (fast && !paused) practise(); } };
  CM.debug = { stage, state: () => ({ training, crowd, solo, race, view, paused, fast, busy, crew }) };
})(globalThis.CM);
