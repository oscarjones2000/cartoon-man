/* TRAINING — runs one generation after another. The game and the graphics-free proof both use this exact file. */
(function (CM) {
  'use strict';
  const RECHECKS = 5; // fresh runs a would-be champion is judged on, so one lucky run cannot make him "the best"

  class Training {
    constructor(seed, challenge = CM.CHALLENGES.walk, settings) {
      this.challenge = challenge;
      this.evo = new CM.Evolution(CM.BrainSpec.GENES, seed, settings);
      this.seeds = CM.randomiser(seed ^ 0x5bd1e995);
      this.history = []; this.best = null; this.record = 0;
      this.story = []; // the best walker so far, remembered at each milestone generation
      this.begin();
    }
    get generation() { return this.evo.generation; }
    newSeed() { return Math.floor(this.seeds() * 1e9); }
    begin() { // everyone in a generation gets the same starting wobble, so it is a fair race
      const seed = this.newSeed();
      this.trials = this.evo.population.map(genes => new CM.Trial(genes, seed, this.challenge));
    }
    recheck(genes) { return Array.from({ length: RECHECKS }, () => new CM.Trial(genes, this.newSeed(), this.challenge).run()); }
    finish() { // everyone has had a turn: record it, pick the champion, breed the next lot
      const results = this.trials.map(t => t.scorer.result()), n = this.generation;
      let top = 0; results.forEach((r, i) => { if (r.score > results[top].score) top = i; });
      const far = Math.max(...results.map(r => r.distance));
      this.history.push({ generation: n, best: far, average: results.reduce((a, r) => a + r.distance, 0) / results.length, score: results[top].score });
      this.record = Math.max(this.record, far);
      if (!this.best || results[top].score > this.best.score) {
        const genes = this.evo.population[top], runs = this.recheck(genes);
        const mean = k => runs.reduce((a, r) => a + r[k], 0) / runs.length;
        if (!this.best || mean('score') > this.best.score) this.best = { genes, score: mean('score'), distance: mean('distance'), generation: n, ability: CM.Story.abilityFrom(runs) };
      }
      if (CM.Story.isMilestone(n)) this.story.push({ generation: n, from: this.best.generation, genes: this.best.genes, ability: this.best.ability });
      this.evo.next(results.map(r => r.score));
      this.begin();
    }
    runGeneration() { for (const t of this.trials) while (!t.done) t.step(); this.finish(); }

    save() {
      const b = this.best;
      return { generation: b.generation, score: b.score, distance: b.distance, reached: this.generation, record: this.record, history: this.history, genes: Array.from(b.genes),
        ability: b.ability, family: this.evo.save(), story: this.story.map(c => Object.assign({}, c, { genes: Array.from(c.genes) })) };
    }
    restore(d) {
      if (d.family) this.evo.resume(d.family, d.reached); else this.evo.startFrom(d.genes, d.reached);
      this.best = { genes: Float64Array.from(d.genes), score: d.score, distance: d.distance, generation: d.generation, ability: d.ability || CM.Story.abilityFrom(this.recheck(d.genes)) };
      this.story = d.story || [];
      this.history = d.history; this.record = d.record;
      this.begin();
    }
  }
  CM.Training = Training;
})(globalThis.CM);
