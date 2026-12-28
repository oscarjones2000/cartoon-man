/* EVOLUTION — survival of the least wobbly. Works on lists of numbers; knows nothing about walking.
   Method: a compact form of CMA-ES, a standard evolution strategy. Each generation is born around one "family
   recipe" of genes. The best half then pull the recipe towards themselves, the winner pulling hardest. The size of
   the random tweaks also evolves: bigger while progress is steady in one direction, smaller for fine-tuning. */
(function (CM) {
  'use strict';
  const SETTINGS = { population: 50, startNoise: 0.2, help: 1, afterLoadNoise: 0.05, speedUp: 14 };

  class Evolution {
    constructor(size, seed, settings = {}) {
      const c = this.cfg = Object.assign({}, SETTINGS, settings), n = this.size = size;
      this.rand = CM.randomiser(seed); this.generation = 1;
      // How much each of the best half counts, winner first.
      const half = Math.floor(c.population / 2);
      this.pull = Array.from({ length: half }, (_, i) => Math.log(half + 0.5) - Math.log(i + 1));
      const total = this.pull.reduce((a, b) => a + b); this.pull = this.pull.map(p => p / total);
      const mu = this.mu = 1 / this.pull.reduce((a, b) => a + b * b, 0);
      // Standard CMA-ES learning rates (diagonal version).
      this.cs = (mu + 2) / (n + mu + 5); this.damp = 1 + this.cs + 2 * Math.max(0, Math.sqrt((mu - 1) / (n + 1)) - 1);
      this.cc = (4 + mu / n) / (n + 4 + 2 * mu / n);
      const boost = c.speedUp * (n + 2) / 3;
      this.c1 = Math.min(0.3, boost * 2 / ((n + 1.3) ** 2 + mu));
      this.cm = Math.min(0.6, boost * 2 * (mu - 2 + 1 / mu) / ((n + 2) ** 2 + mu));
      this.usual = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
      this._around(new Float64Array(n), c.startNoise);
      this.population = Array.from({ length: c.population }, () => this._child());
    }
    _around(recipe, noise) {
      this.recipe = Float64Array.from(recipe); this.tweak = noise;
      this.spread = new Float64Array(this.size).fill(1); // some genes get bigger tweaks than others
      this.pathS = new Float64Array(this.size); this.pathC = new Float64Array(this.size);
    }
    gauss() { return Math.sqrt(-2 * Math.log(1 - this.rand())) * Math.cos(2 * Math.PI * this.rand()); }
    noise(s) { return Float64Array.from({ length: this.size }, () => this.gauss() * s); }
    _child() { return this.recipe.map((r, i) => r + this.tweak * Math.sqrt(this.spread[i]) * this.gauss()); }

    /* The goal has changed: widen the search a little and forget which way was "forwards". */
    stir(least = 0.05) {
      this.tweak = Math.max(this.tweak, least); for (let i = 0; i < this.size; i++) { this.pathS[i] = this.pathC[i] = 0; this.spread[i] = Math.max(this.spread[i], 0.2); }
      this.population = this.population.map((_, i) => (i ? this._child() : Float64Array.from(this.recipe)));
    }

    /* Give up on this family and begin again with random brains. */
    startOver() {
      this._around(new Float64Array(this.size), this.cfg.startNoise);
      this.population = this.population.map(() => this._child()); this.generation++;
    }

    /* Restart the family from one saved brain: itself plus slightly tweaked copies. */
    startFrom(genes, generation) {
      this._around(genes, this.cfg.afterLoadNoise); this.generation = generation;
      this.population = this.population.map((_, i) => (i ? this._child() : Float64Array.from(genes)));
    }

    /* The whole family's state, so that learning can carry on later exactly where it left off. */
    save() {
      const list = a => Array.from(a);
      return { recipe: list(this.recipe), tweak: this.tweak, spread: list(this.spread), pathS: list(this.pathS), pathC: list(this.pathC) };
    }
    resume(family, generation) {
      this._around(family.recipe, family.tweak); this.generation = generation;
      for (const k of ['spread', 'pathS', 'pathC']) this[k] = Float64Array.from(family[k]);
      this.population = this.population.map((_, i) => (i ? this._child() : Float64Array.from(this.recipe)));
    }

    /* Breed the next generation from everyone's scores. */
    next(scores, settle = false) {
      const { size: n, cs, cc, c1, cm, mu, spread } = this;
      const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
      const best = this.pull.map((_, k) => this.population[order[k]]);
      const old = this.recipe, recipe = new Float64Array(n);
      best.forEach((g, k) => { for (let i = 0; i < n; i++) recipe[i] += this.pull[k] * g[i]; });
      let len = 0;
      for (let i = 0; i < n; i++) {
        const move = (recipe[i] - old[i]) / this.tweak;
        this.pathS[i] = (1 - cs) * this.pathS[i] + Math.sqrt(cs * (2 - cs) * mu) * move / Math.sqrt(spread[i]);
        this.pathC[i] = (1 - cc) * this.pathC[i] + Math.sqrt(cc * (2 - cc) * mu) * move;
        len += this.pathS[i] ** 2;
        let v = 0; best.forEach((g, k) => { v += this.pull[k] * ((g[i] - old[i]) / this.tweak) ** 2; });
        spread[i] = Math.max(1e-4, (1 - c1 - cm) * spread[i] + c1 * this.pathC[i] ** 2 + cm * v);
      }
      this.tweak *= Math.exp(Math.min(0.5, cs / this.damp * (Math.sqrt(len) / this.usual - 1)));
      /* settle: once he can walk unaided. The first of the fifty is always the family recipe itself. If it beats most of
         its tweaked copies, the tweaks are doing more harm than good, so make them smaller. If copies beat it, be bolder. */
      if (settle) {
        const beaten = scores.filter(s => s < scores[0]).length / (scores.length - 1);
        this.tweak = beaten > 0.7 ? Math.max(Math.min(this.tweak, 0.025), this.tweak * 0.88) : beaten < 0.4 ? Math.min(Math.max(this.tweak, 0.12), this.tweak * 1.06) : this.tweak;
      }
      this.recipe = recipe;
      // The recipe itself runs too (first in the queue); everyone else is a tweaked child of it.
      this.population = this.population.map((_, i) => (i ? this._child() : Float64Array.from(recipe)));
      this.generation++;
    }
  }
  CM.Evolution = Evolution;
})(globalThis.CM);
