/* TRAINING — runs one generation after another. The lab and the graphics-free proof both use this exact file.
   A "job" is one attempt: { genes, seed, help, coach, world, lesson }. Whoever runs the jobs (this page or its background helpers),
   the results are the same. */
(function (CM) {
  'use strict';
  const RECHECKS = 5; // fresh, unaided runs a would-be champion is judged on, so one lucky run cannot make him "the best"
  const PATIENCE = 100; // a family still taking no more than a step or two on the full harness after this many generations gives way to a new one
  const run = (job, challenge) => new CM.Trial(job.genes, job.seed, challenge, job.help, !job.lesson || job.lesson.kind === 'shove', job.coach, job.world, job.lesson, job.keep).run();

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
      this.alsoDid = []; this.peak = {}; this.keep = {}; this.habits = {}; this.was = {}; // how much he does each thing on the sliders
      this.lessons = []; // what he is learning to handle: shoves, ramps, boxes, balls
      this.familyBegan = 1;
      this.seed = this.newSeed();
    }
    get generation() { return this.evo.generation; }
    newSeed() { return Math.floor(this.seeds() * 1e9); }

    /* Everyone in a generation gets the same starting wobble, so it is a fair race. */
    jobs() { const lesson = this.lesson = this.lessonFor(this.generation); return this.evo.population.map(genes => ({ genes, seed: this.seed, help: this.help, coach: this.coach, keep: this.keep, world: this.world, lesson })); }

    /* The generation's top man has to repeat it, always WITHOUT the harness, before he can be called the best. */
    checks(results) {
      let top = 0; results.forEach((r, i) => { if (r.score > results[top].score) top = i; });
      this.top = top;
      this.judging = this.rejudge && !!this.best; this.rejudge = false; // new rewards: mark the old champion again, by the new rules
      const old = this.judging ? this.recheck(this.best.genes) : [];
      if (this.best && !this.help && !this.judging && results[top].score <= this.best.score) return [];
      return [...this.recheck(this.evo.population[top]), ...old];
    }
    /* Remembering, part 1: with several lessons on the go, every brain also has a turn at each of the others, and is
       judged on the average. A brain that forgets an old lesson loses points straight away. */
    others() {
      const n = this.lessons.length, out = []; if (this.help || n < 2) return out;
      for (let i = 1; i < n; i++) { const lesson = this.lessonFor(this.generation + i); for (const genes of this.evo.population) out.push({ genes, seed: this.seed, help: 0, coach: this.coach, keep: this.keep, world: this.world, lesson }); }
      return out;
    }
    combine(results, jobs, extra) {
      const size = results.length, sets = extra.length / size; this.alsoDid = [];
      for (let i = 0; i < sets; i++) this.alsoDid.push({ lesson: jobs[i * size].lesson, results: extra.slice(i * size, (i + 1) * size) });
      return sets ? results.map((r, k) => Object.assign({}, r, { score: (r.score + this.alsoDid.reduce((a, s) => a + s.results[k].score, 0)) / (sets + 1) })) : results;
    }
    /* Remembering, part 2: for every slider turned up past its start setting, his best so far is kept as a mark to hold. */
    remember() {
      this.keep = {};
      for (const k in this.coach) {
        if (this.coach[k] > CM.Scoring.COACH[k] && this.habits[k] !== undefined) this.peak[k] = Math.max(this.peak[k] || 0, this.habits[k]); else delete this.peak[k];
        if (this.peak[k]) this.keep[k] = this.peak[k];
      }
    }
    recheck(genes) { return Array.from({ length: RECHECKS }, (_, i) => ({ genes, seed: this.newSeed(), help: 0, coach: this.coach, keep: this.keep, world: this.world, lesson: this.lessonFor(i) })); }

    /* Change what gets rewarded. The family is kept, but shaken up a little so that it can move. */
    setCoach(coach) {
      this.coach = Object.assign({}, this.coach, coach); this.rejudge = true; this.stirNext = 0.08;
      for (const k in coach) { this.was[k] = this.habits[k]; delete this.peak[k]; } // for the meters: where he was when you moved it
    }

    setWorld(world) { this.world = Object.assign({}, this.world, world); this.rejudge = true; this.stirNext = 0.05; }

    /* Something new was done to him, so everybody practises it. Beginners first learn to walk without the harness.
       With several lessons on the go, the generations take turns, so that learning one does not wipe out another. */
    teach(kind, more = {}) {
      let l = this.lessons.find(q => q.kind === kind);
      if (!l) this.lessons.push(l = Object.assign({ kind, level: 0.1 }, kind === 'shove' ? { left: 0, right: 0 } : {}));
      const size = q => (q.left || 0) + (q.right || 0), was = size(l);
      for (const k in more) l[k] = Math.max(l[k], more[k]);
      if (size(l) > was * 1.05 + 1) { if (was) l.level = Math.max(0.2, l.level * was / size(l)); l.mastered = false; this.rejudge = true; }
      if (!was) this.rejudge = true;
    }
    drop(kind) { this.lessons = this.lessons.filter(l => l.kind !== kind); this.rejudge = true; }
    lessonFor(turn) { const n = this.lessons.length; return n && !this.help ? Object.assign({}, this.lessons[turn % n]) : null; }
    /* The meters: what the ten best of this generation typically did, smoothed so that the needle does not twitch. */
    measure(results) {
      const top = results.slice().sort((a, b) => b.score - a.score).slice(0, 10);
      for (const k in CM.Scoring.COACH) { const v = top.reduce((a, r) => a + r.habits[k], 0) / top.length; this.habits[k] = this.habits[k] === undefined ? v : this.habits[k] * 0.7 + v * 0.3; }
    }
    mark(lesson, results) {
      const l = lesson && this.lessons.find(q => q.kind === lesson.kind); if (!l) return;
      l.coped = results.filter(r => r.ending === 'finished').length;
      if (l.coped >= results.length * 0.2 && l.level < 1) { l.held = l.level; l.level = Math.min(1, l.level + 0.1); l.hopeless = 0; this.rejudge = true; }
      else if (l.coped === 0 && (l.hopeless = (l.hopeless || 0) + 1) >= 12 && l.level > Math.max(0.1, l.held || 0) + 0.01) { l.level = Math.max(0.1, l.held || 0, l.level - 0.1); // ease off, but never below what he has already managed
        l.hopeless = 0; this.rejudge = true; }
      else if (l.coped) l.hopeless = 0;
      if (l.level === 1 && !l.mastered && l.coped >= results.length * 0.5) { l.mastered = true; this.finds.push({ generation: this.generation, text: CM.Story.LESSONS[l.kind].done }); }
    }

    /* Everyone has had a turn: write it down, pick the champion, breed the next lot. */
    absorb(results, runs) {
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
      this.mark(this.lesson, results); for (const s of this.alsoDid) this.mark(s.lesson, s.results); this.alsoDid = [];
      // Doing well on the harness? Loosen it a little.
      const good = results.filter(r => r.ending === 'finished' && r.steps >= 8).length;
      if (this.help > 0 && good >= results.length * 0.15) this.help = this.help < 0.04 ? 0 : this.help * 0.93;
      if (helped !== this.help) this.finds.push(...CM.Story.loosened(this.seenFinds, n, this.help));
      if (this.help === this.evo.cfg.help && this.help > 0 && n - this.familyBegan >= PATIENCE && this.history.slice(-10).every(p => p.best < 2.5)) { this.familyBegan = n + 1; this.evo.startOver(); this.finds.push({ generation: n, text: 'Got nowhere, so 50 new random brains take over' }); }
      else this.evo.next(results.map(r => r.score));
      if (this.stirNext) { this.evo.stir(this.stirNext); this.stirNext = 0; }
      this.seed = this.newSeed();
    }
    runGeneration() {
      const first = this.jobs().map(j => run(j, this.challenge)), more = this.others(), results = this.combine(first, more, more.map(j => run(j, this.challenge)));
      this.absorb(results, this.checks(results).map(j => run(j, this.challenge)));
    }

    save() {
      const b = this.best;
      return {
        generation: b.generation, score: b.score, distance: b.distance, reached: this.generation, record: this.record, help: this.help, familyBegan: this.familyBegan, history: this.history, coach: this.coach, world: this.world, lessons: this.lessons, finds: this.finds, genes: Array.from(b.genes),
        ability: b.ability, family: this.evo.save(), story: this.story.map(c => Object.assign({}, c, { genes: Array.from(c.genes) })),
      };
    }
    restore(d) {
      this.lessons = (d.lessons || []).map(l => Object.assign({}, l));
      if (d.world) this.world = Object.assign({}, d.world);
      if (d.family) this.evo.resume(d.family, d.reached); else this.evo.startFrom(d.genes, d.reached);
      this.best = { genes: Float64Array.from(d.genes), score: d.score, distance: d.distance, generation: d.generation, ability: d.ability || CM.Story.abilityFrom(this.recheck(d.genes).map(j => run(j, this.challenge))) };
      this.story = d.story || []; this.finds = d.finds || []; for (const f of this.finds) if (f.key) this.seenFinds[f.key] = true;
      if (d.coach) this.coach = Object.assign({}, d.coach); else this.rejudge = true;
      this.help = d.help || 0; this.familyBegan = d.familyBegan || d.reached; this.history = d.history; this.record = d.record;
      this.seed = this.newSeed();
    }
  }
  CM.runJob = run;
  CM.Training = Training;
})(globalThis.CM);
