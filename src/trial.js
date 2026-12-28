/* TRIAL — one turn for one man: joins a body, a brain and a scorer. Used by both the game and the graphics-free test. */
(function (CM) {
  'use strict';
  const THINK_EVERY = 4; // physics runs 120 times a second, the brain 30

  /* CHALLENGES — a place to stand plus a way of keeping score. Add "stairs" or "kick the ball" here. */
  const endless = Object.assign({}, CM.Scoring.RULES, { maxSeconds: 250 });
  const CHALLENGES = {
    stroll: { level: CM.Physics.LEVELS.flat, scorer: (help, coach) => new CM.Scoring.WalkScorer(endless, help, coach) }, // for watching: no 12-second bell
    walk: { level: CM.Physics.LEVELS.flat, scorer: (help, coach) => new CM.Scoring.WalkScorer(undefined, help, coach) },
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
    constructor(genes, seed, challenge = CHALLENGES.walk, help = 0, unseen = false, coach, world, lesson = null, keep = {}) {
      this.body = new CM.Physics.Ragdoll({ level: challenge.level, push: challenge.push, help, unseen, world, rand: randomiser(seed) });
      if (lesson) this.lesson = new CM.Lesson(this.body, lesson, seed);

      this.scorer = challenge.scorer(help, coach); this.scorer.keep = keep; // habits he has learned and should not lose
      this.scorer.hurdles = this.props.filter(p => p.fixed).map(p => { const half = p.kind === 'ramp' ? p.length / 2 : p.kind === 'ball' ? p.r : p.wide / 2; return { from: p.x - half, to: p.x + half, high: p.kind === 'ramp' ? p.height : p.kind === 'ball' ? 2 * half : p.size, step: p.kind === 'box' && p.wide >= 0.4, lift: 0, foot: 0, up: 0, past: 0 }; });
      this.scorer.finish = lesson && lesson.finish;
      this.brain = new CM.Brain(genes);
      this.sense = this.body.sense();
      this.tick = 0;
    }
    get props() { return this.body.props; }
    get done() { return this.scorer.finished; }
    step() {
      const thinking = this.tick++ % THINK_EVERY === 0;
      if (thinking) this.sense = this.body.sense();
      if (this.done && this.scorer.crossed && thinking) this.body.command(this.brain.think(this.sense)); // walk on past the line
      if (!this.done) {
        if (thinking) {
          const out = this.brain.think(this.sense);
          this.body.command(out);
          this.scorer.update(this.sense, out, THINK_EVERY * CM.Physics.STEP);
        }
        if (this.done && this.scorer.fell) this.body.goLimp();
      }
      if (this.lesson) this.lesson.step();
      this.body.step();
    }
    run() { while (!this.done) this.step(); return this.scorer.result(); }
  }

  CM.Trial = Trial;
  CM.CHALLENGES = CHALLENGES;
  CM.randomiser = randomiser;
})(globalThis.CM);
