/* TRIAL — one turn for one man: joins a body, a brain and a scorer. Used by both the game and the graphics-free test. */
(function (CM) {
  'use strict';
  const THINK_EVERY = 2; // physics runs 60 times a second, the brain 30

  /* CHALLENGES — a place to stand plus a way of keeping score. Add "stairs" or "kick the ball" here. */
  const CHALLENGES = {
    walk: { level: CM.Physics.LEVELS.flat, scorer: () => new CM.Scoring.WalkScorer() },
  };

  function randomiser(seed) { // repeatable random numbers
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class Trial {
    constructor(genes, seed, challenge = CHALLENGES.walk) {
      this.body = new CM.Physics.Ragdoll({ level: challenge.level, rand: randomiser(seed) });
      this.brain = new CM.Brain(genes);
      this.scorer = challenge.scorer();
      this.sense = this.body.sense();
      this.tick = 0;
    }
    get done() { return this.scorer.finished; }
    step() {
      if (!this.done) {
        if (this.tick++ % THINK_EVERY === 0) {
          const out = this.brain.think(this.sense);
          this.body.command(out);
          this.scorer.update(this.sense, out, THINK_EVERY * CM.Physics.STEP);
        }
        if (this.done && this.scorer.fell) this.body.goLimp();
      }
      this.body.step();
      this.sense = this.body.sense();
    }
    run() { while (!this.done) this.step(); return this.scorer.result(); }
  }

  CM.Trial = Trial;
  CM.CHALLENGES = CHALLENGES;
  CM.randomiser = randomiser;
})(globalThis.CM);
