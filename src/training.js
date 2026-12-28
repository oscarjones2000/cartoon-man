/* TRAINING — runs one generation after another. The lab and the graphics-free proof both use this exact file.
   A "job" is one attempt: { genes, seed, help, coach, world, lesson }. Whoever runs the jobs (this page or its background helpers),
   the results are the same. */
(function (CM) {
  'use strict';
  const RECHECKS = 5; // fresh, unaided runs a would-be champion is judged on, so one lucky run cannot make him "the best"
  const MOST_ITEMS = 6, GOES = 4;
  const RUT = 120, SHAKEN = 100, DUEL = 40; // generations without improving before a shake-up, how long he then gets, and test runs each for his old and new self
  const PATIENCE = 100; // a family still taking no more than a step or two on the full harness after this many generations gives way to a new one
  const run = (job, challenge) => new CM.Trial(job.genes, job.seed, challenge, job.help, !job.lesson || !job.lesson.items.length, job.coach, job.world, job.lesson, job.keep).run();

  class Training {
    constructor(seed, challenge = CM.CHALLENGES.walk, settings) {
      this.challenge = challenge;
      this.evo = new CM.Evolution(CM.BrainSpec.GENES, seed, settings);
      this.seeds = CM.randomiser(seed ^ 0x5bd1e995);
      this.help = this.evo.cfg.help; // how much the training harness steadies him: 1 = fully, 0 = not at all
      this.history = []; this.best = null; this.record = 0;
      this.story = []; // the best walker so far, remembered at each milestone generation
      this.finds = []; this.seenFinds = {}; // discoveries, in the order he made them
      this.coach = Object.assign({}, CM.Scoring.COACH); this.rejudge = false;
      this.world = Object.assign({}, CM.Physics.WORLD); // the lab's gravity and grip: everyone practises in the same lab
      this.peak = {}; this.keep = {}; this.habits = {}; this.was = {}; // how much he does each thing on the sliders
      // THE COURSE: everything you have put in the lab, plus your shoves. All fifty face all of it, together, every time.
      this.items = []; this.finish = null; this.shove = null; this.fixed = true; this.coped = undefined; this.hopeless = 0; this.rev = 0; // rev counts changes to the course
      this.familyBegan = 1; this.calm();
      this.seed = this.newSeed();
    }
    get generation() { return this.evo.generation; }
    newSeed() { return Math.floor(this.seeds() * 1e9); }

    /* Everyone in a generation gets the same starting wobble, so it is a fair race. */
    jobs(peek) { // peek: only for showing on screen, not for learning from
      const lesson = this.course(); if (!peek) { this.lesson = lesson; this.jobRev = this.rev; }
      return this.evo.population.map(genes => ({ genes, seed: this.seed, help: this.help, coach: this.coach, keep: this.keep, world: this.world, lesson }));
    }

    /* Once a good few of them manage it, one go each is mostly luck: a wobbly brain that got away with it looks as good as
       a steady one. So each brain gets more goes, from different starts, and is judged on all of them together. */
    more() {
      if (this.help > 0 || !(this.coped >= 10)) return [];
      return Array.from({ length: GOES - 1 }, () => this.newSeed()).flatMap(seed => this.jobs(true).map(j => Object.assign(j, { seed })));
    }
    /* first: everyone's first go, which is what the counts and the graph show. extra: the results of more(). */
    together(first, extra) {
      const n = first.length, goes = 1 + extra.length / n;
      return goes === 1 ? first : first.map((r, i) => { let sum = r.score; for (let k = i; k < extra.length; k += n) sum += extra[k].score; return Object.assign({}, r, { score: sum / goes }); });
    }

    /* SHAKE-UPS. A family that has stopped improving only tries tiny variations of the same walk. So keep a copy of it, make the
       changes big again for a while, then test old and new on the same starts and carry on with the better one. */
    calm() { this.form = []; this.before = null; this.rut = RUT; this.dueling = 0; } // you changed something, so begin watching afresh
    duel() {
      this.dueling = 0; if (!this.before || this.generation - this.before.since < SHAKEN) return [];
      const base = this.jobs(true)[0], seeds = Array.from({ length: DUEL }, () => this.newSeed()); this.dueling = 2 * DUEL;
      return [this.before.family.recipe, this.evo.recipe].flatMap(g => seeds.map(seed => Object.assign({}, base, { genes: Float64Array.from(g), seed })));
    }
    /* Called once the next lot has been bred. tests: the results of duel(), his old self first. */
    shakeUp(results, tests) {
      const n = this.generation, tell = text => this.finds.push({ generation: n, text });
      if (this.help > 0) return this.calm();
      const made = rs => rs.filter(r => (this.finish ? r.crossed : r.ending === 'finished')).length, mean = (a, k) => a.reduce((s, q) => s + q[k], 0) / a.length;
      if (this.before) {
        if (!tests.length) return;
        const was = tests.slice(0, DUEL), is = tests.slice(DUEL), a = made(was), b = made(is), better = b > a || (b === a && mean(is, 'score') > mean(was, 'score'));
        if (!better) this.evo.resume(this.before.family, n);
        tell(better ? `The shake-up helped: ${b} of ${DUEL} test runs, was ${a}. Keeping it` : `The shake-up did not help: ${b} of ${DUEL} test runs, was ${a}. Back to his old self`);
        this.before = null; this.form = []; this.rut = better ? RUT : Math.min(this.rut * 2, RUT * 8); // no luck? wait longer before the next one
        return;
      }
      this.form.push({ made: made(results), score: mean(results, 'score') }); if (this.form.length < this.rut) return;
      const half = this.rut / 2, a = this.form.slice(0, half), b = this.form.slice(half);
      if (mean(b, 'made') >= results.length * 0.92 || mean(b, 'made') > mean(a, 'made') + 1 || mean(b, 'score') > mean(a, 'score') * 1.03) { this.form = b; return; }
      this.before = { family: this.evo.save(), since: n }; this.form = []; this.evo.stir(0.08);
      tell('He had stopped improving, so he is being shaken up');
    }

    /* The generation's top man has to repeat it, always WITHOUT the harness, before he can be called the best. */
    checks(results) {
      let top = 0; results.forEach((r, i) => { if (r.score > results[top].score) top = i; });
      this.top = top;
      this.judging = this.rejudge && !!this.best; this.rejudge = false; // new rewards: mark the old champion again, by the new rules
      const old = this.judging ? this.recheck(this.best.genes) : [], duel = this.duel();
      if (this.best && !this.help && !this.judging && results[top].score <= this.best.score) return duel;
      return [...this.recheck(this.evo.population[top]), ...old, ...duel];
    }
    /* Remembering: for every slider turned up past its start setting, his best so far is kept as a mark to hold. */
    remember() {
      this.keep = {};
      for (const k in this.coach) {
        if (this.coach[k] > CM.Scoring.COACH[k] && this.habits[k] !== undefined) this.peak[k] = Math.max(this.peak[k] || 0, this.habits[k]); else delete this.peak[k];
        if (this.peak[k]) this.keep[k] = this.peak[k];
      }
    }
    recheck(genes) { return Array.from({ length: RECHECKS }, () => ({ genes, seed: this.newSeed(), help: 0, coach: this.coach, keep: this.keep, world: this.world, lesson: this.course() })); }

    /* Change what gets rewarded. The family is kept, but shaken up a little so that it can move. */
    setCoach(coach) {
      this.coach = Object.assign({}, this.coach, coach); this.rejudge = true; this.stirNext = 0.08; this.calm();
      for (const k in coach) { this.was[k] = this.habits[k]; delete this.peak[k]; } // for the meters: where he was when you moved it
    }

    setWorld(world) { this.world = Object.assign({}, this.world, world); this.rejudge = true; this.stirNext = 0.05; this.calm(); }

    /* Objects are solid and full size from the moment they are placed. Your shoves wait until he can walk without the harness, then build up. */
    course() { const shove = this.help > 0 ? null : this.shove; return !this.items.length && !shove && !this.finish ? null : { finish: this.finish, items: this.items.map(i => Object.assign({}, i)), shove: shove && Object.assign({}, shove) }; }
    _changed() { this.calm(); this.rev++; this.rejudge = true; this.hopeless = 0; this.coped = undefined; }
    room(kind, x, but, size) { // is there space for this kind of object here?
      const half = (k, s) => (k === 'ramp' ? 0.75 : k === 'box' ? (s || 0.33) / 2 : 0.11), mine = half(kind, size);
      return x - mine > 0.7 && x < 15 && !this.items.some(i => i.id !== but && Math.abs(i.x - x) < half(i.kind, i.wide || i.size) + mine);
    }
    addItem(kind, x, size, wide) {
      const item = { id: this.items.reduce((a, i) => Math.max(a, i.id), 0) + 1, kind, v: this.items.filter(i => i.kind === kind).length % 2, x: Math.round(x * 100) / 100, level: 1, fixed: this.fixed };
      if (kind === 'box' && size) { item.size = size; item.wide = wide || size; }
      this.items.push(item); this._changed(); return item;
    }
    setFixed(on) { this.fixed = on; for (const i of this.items) i.fixed = on; this._changed(); }
    get full() { return this.items.length >= MOST_ITEMS; }
    setFinish(x) { // the finish line: metres from the start, or null for none
      if (x !== null && (x < 1.5 || x > 15)) return false;
      this.finish = x === null ? null : Math.round(x * 100) / 100; this.fastest = undefined; this.lineCrossed = false; this._changed(); return true;
    }
    moveItem(id, x) { if (id === 'finish') return this.setFinish(x); const i = this.items.find(q => q.id === id); if (i && Math.abs(i.x - x) > 0.02 && this.room(i.kind, x, id, i.wide || i.size)) { i.x = x; this._changed(); return true; } return false; }
    removeItem(id) { const n = this.items.length; this.items = this.items.filter(i => i.id !== id); if (this.items.length !== n) this._changed(); }
    shoved(size) { // size in newton-seconds, plus or minus for right or left
      const s = this.shove || { left: 0, right: 0, level: 0.1 }, side = size > 0 ? 'right' : 'left', was = s.left + s.right, n = Math.min(200, Math.abs(size));
      if (n < 10 || n <= s[side]) return;
      s[side] = n; if (was) s.level = Math.max(0.1, s.level * was / (s.left + s.right)); s.held = 0; this.shove = s; this._changed();
    }
    stopShoves() { if (this.shove) { this.shove = null; this._changed(); } }
    mark(results) {
      if (!this.lesson || this.jobRev !== this.rev) return; // the course changed while they were out on it
      const s = this.lesson.shove && this.shove;
      const across = results.filter(r => r.crossed);
      this.coped = this.lesson.finish ? across.length : results.filter(r => r.ending === 'finished').length; this.fastest = across.length ? Math.min(...across.map(r => r.time)) : undefined;
      if (across.length && !this.lineCrossed) { this.lineCrossed = true; this.finds.push({ generation: this.generation, text: `First across the line at ${this.finish.toFixed(1)} metres` + (this.help > 0 ? ', on the harness' : '') }); }
      if (!s) return;
      if (this.coped >= results.length * 0.2) {
        this.hopeless = 0;
        if (s.level < 1) { s.held = s.level; s.level = Math.min(1, s.level + 0.1); this.rejudge = true; this.calm(); if (s.level === 1) this.finds.push({ generation: this.generation, text: 'Your shoves are now full strength' }); }
      } else if (this.coped) this.hopeless = 0;
      else if (++this.hopeless >= 12) { this.hopeless = 0; s.level = Math.max(0.1, s.held || 0, s.level - 0.1); this.rejudge = true; this.calm(); } // ease off, but never below what he has managed
    }

    /* The meters: what the ten best of this generation typically did, smoothed so that the needle does not twitch. */
    measure(results) {
      const top = results.slice().sort((a, b) => b.score - a.score).slice(0, 10);
      for (const k in CM.Scoring.COACH) { const v = top.reduce((a, r) => a + r.habits[k], 0) / top.length; this.habits[k] = this.habits[k] === undefined ? v : this.habits[k] * 0.7 + v * 0.3; }
    }
    /* Everyone has had a turn: write it down, pick the champion, breed the next lot. */
    absorb(results, runs) {
      const tests = this.dueling ? runs.slice(-this.dueling) : []; if (tests.length) runs = runs.slice(0, -tests.length);
      const n = this.generation, far = Math.max(...results.map(r => r.distance));
      const who = results.findIndex(r => r.distance === far), helped = this.help;
      this.history.push({ generation: n, who: who + 1, stayed: results.filter(r => r.ending === 'finished').length, steps: results[who].steps, ending: results[who].ending, best: far, average: results.reduce((a, r) => a + r.distance, 0) / results.length, score: results[this.top].score, help: this.help });
      this.record = Math.max(this.record, far);
      if (this.judging) { const old = runs.slice(RECHECKS); runs = runs.slice(0, RECHECKS); this.best.score = old.reduce((a, r) => a + r.score, 0) / old.length; this.judging = false; }
      this.finds.push(...CM.Story.discoveries(this.seenFinds, n, results, helped)); if (helped && runs.length) this.finds.push(...CM.Story.discoveries(this.seenFinds, n, runs.slice(0, RECHECKS), 0, true));
      if (runs.length) {
        const mean = k => runs.reduce((a, r) => a + r[k], 0) / runs.length;
        if (!this.best || mean('score') > this.best.score) this.best = { genes: this.evo.population[this.top], score: mean('score'), distance: mean('distance'), generation: n, ability: CM.Story.abilityFrom(runs) };
      }
      if (CM.Story.isMilestone(n)) this.story.push({ generation: n, from: this.best.generation, genes: this.best.genes, ability: this.best.ability });
      this.measure(results);
      this.remember();
      this.mark(results);
      // Doing well on the harness? Loosen it a little.
      const good = results.filter(r => r.ending === 'finished' && (r.crossed || r.steps >= 8)).length;
      if (this.help > 0 && good >= results.length * 0.15) this.help = this.help < 0.04 ? 0 : this.help * 0.93;
      if (helped !== this.help) this.finds.push(...CM.Story.loosened(this.seenFinds, n, this.help));
      if (this.help === this.evo.cfg.help && this.help > 0 && n - this.familyBegan >= PATIENCE && !this.coped && this.history.slice(-10).every(p => p.best < 2.5)) { this.familyBegan = n + 1; this.evo.startOver(); this.finds.push({ generation: n, text: 'Got nowhere, so 50 new random brains take over' }); }
      else this.evo.next(results.map(r => r.score), !this.help);
      if (this.stirNext) { this.evo.stir(this.stirNext); this.stirNext = 0; } else if (!this.lesson || this.jobRev === this.rev) this.shakeUp(results, tests);
      this.seed = this.newSeed();
    }
    runGeneration() {
      const first = this.jobs().map(j => run(j, this.challenge)), results = this.together(first, this.more().map(j => run(j, this.challenge)));
      this.absorb(results, this.checks(results).map(j => run(j, this.challenge)));
    }

    save() {
      const b = this.best;
      return {
        generation: b.generation, score: b.score, distance: b.distance, reached: this.generation, record: this.record, help: this.help, familyBegan: this.familyBegan, history: this.history, coach: this.coach, world: this.world, items: this.items, finish: this.finish, shove: this.shove, fixed: this.fixed, finds: this.finds, genes: Array.from(b.genes),
        ability: b.ability, family: this.evo.save(), before: this.before, story: this.story.map(c => Object.assign({}, c, { genes: Array.from(c.genes) })),
      };
    }
    restore(d) {
      this.finish = d.finish || null; this.fixed = d.fixed !== false; this.items = (d.items || []).map(i => Object.assign({}, i, { level: 1 })); this.shove = d.shove ? Object.assign({}, d.shove) : null;
      if (d.world) this.world = Object.assign({}, d.world);
      if (d.genes.length !== this.evo.size) this.evo = new CM.Evolution(d.genes.length, this.newSeed(), this.evo.cfg); // an older brain, wired one side at a time
      if (d.family) this.evo.resume(d.family, d.reached); else this.evo.startFrom(d.genes, d.reached);
      this.best = { genes: Float64Array.from(d.genes), score: d.score, distance: d.distance, generation: d.generation, ability: d.ability || CM.Story.abilityFrom(this.recheck(d.genes).map(j => run(j, this.challenge))) };
      this.story = d.story || []; this.finds = d.finds || []; for (const f of this.finds) if (f.key) this.seenFinds[f.key] = true;
      if (d.coach) this.coach = Object.assign({}, d.coach); else this.rejudge = true;
      this.help = d.help || 0; this.familyBegan = d.familyBegan || d.reached; this.history = d.history; this.record = d.record;
      this.calm(); if (d.before && d.family) this.before = d.before;
      this.seed = this.newSeed();
    }
  }
  CM.runJob = run;
  CM.Training = Training;
})(globalThis.CM);
