/* SCORING — decides what counts as good. Reads body readings only; never touches the body or the brain.
   To teach a new skill (jumping, stairs, kicking a ball), write another scorer with the same three parts:
   update(sense, commands), finished and result(). */
(function (CM) {
  'use strict';
  const RULES = {
    maxSeconds: 15,
    stallSeconds: 2.5,        // turn ends if he goes this long without a real step forward
    slideAllowance: 0.5,      // metres he may travel past his last real step before ground stops counting
    fallLean: 1.0,            // leaning further than this (about 57 degrees) is a fall
    minHipHeight: 0.5,        // hips lower than this is a fall
    minAirTime: 0.1, minLift: 0.025, minStride: 0.1, // what counts as a real step
    maxStride: 0.8,           // most ground a single step can be credited with (no giant leaps)
    points: { stepMetre: 10, metre: 2, uprightSecond: 0.3 },
    // Bad habits shrink the points already earned. They never go below zero, so giving up early never pays.
    keep: { jerk: 0.6, effort: 0.012, flight: 1, fall: 0.6 },
  };

  class WalkScorer {
    constructor(rules = RULES) {
      this.r = rules;
      this.finished = false; this.fell = false; this.reason = ''; this.ending = '';
      this.startX = null; this.distance = 0; this.stepped = 0; this.steps = 0;
      this.upright = 0; this.jerk = 0; this.effort = 0; this.flight = 0; this.ticks = 0;
      this.lastFoot = -1; this.progressAt = 0; this.prev = null;
      this.air = [{ t: 0, lift: 0 }, { t: 0, lift: 0 }];
    }

    update(s, commands, dt) {
      if (this.finished) return;
      const r = this.r;
      if (this.startX === null) this.startX = s.hipX;
      this.time = s.time;

      if (s.crashed || Math.abs(s.lean) > r.fallLean || s.hipHeight < r.minHipHeight) {
        this.finished = this.fell = true; this.reason = 'fell over';
        this.ending = Math.abs(s.lean) < 0.35 ? 'buckled' : s.lean > 0 ? 'backwards' : 'forwards';
        return;
      }

      // Distance only counts up to his front foot, so throwing himself forward gains nothing.
      const front = Math.max(s.feet[0].x, s.feet[1].x);
      const reach = Math.min(s.hipX, front) - this.startX;
      // It also stops counting shortly after his last real step, so shuffling and sliding gain nothing.
      this.distance = Math.max(this.distance, Math.min(reach, this.stepped + r.slideAllowance));

      // Real steps: foot properly lifted, lands ahead of the other one, and feet take turns.
      for (let i = 0; i < 2; i++) {
        const f = s.feet[i], a = this.air[i];
        if (!f.down) { a.t += dt; a.lift = Math.max(a.lift, f.height); continue; }
        if (a.t > 0) {
          const ahead = f.x - s.feet[1 - i].x;
          if (a.t >= r.minAirTime && a.lift >= r.minLift && ahead >= r.minStride && i !== this.lastFoot) {
            this.lastFoot = i; this.steps++;
            if (reach > this.stepped + 0.05) this.progressAt = s.time;
            this.stepped += Math.max(0, Math.min(reach - this.stepped, r.maxStride));
          }
          a.t = 0; a.lift = 0;
        }
      }

      this.upright += dt * Math.max(0, 1 - Math.abs(s.lean) / 0.5);
      if (!s.feet[0].down && !s.feet[1].down) this.flight += dt;
      if (this.prev) for (let i = 0; i < 6; i++) { const d = commands[i] - this.prev[i]; this.jerk += d * d; }
      this.prev = Array.from(commands).slice(0, 6);
      for (let i = 0; i < 6; i++) this.effort += s.speeds[i] * s.speeds[i] * dt;
      this.ticks++;

      if (s.time - this.progressAt > r.stallSeconds) { this.finished = true; this.reason = 'got stuck'; this.ending = 'stuck'; }
      if (s.time >= r.maxSeconds) { this.finished = true; this.reason = 'finished his turn'; this.ending = 'finished'; }
    }

    result() {
      const p = this.r.points, k = this.r.keep, secs = Math.max(0.1, this.time || 0);
      const earned = { steps: p.stepMetre * this.stepped, distance: p.metre * this.distance, upright: p.uprightSecond * this.upright };
      const kept = {
        smooth: 1 / (1 + k.jerk * this.jerk / Math.max(1, this.ticks)),   // jerky commands
        calm: 1 / (1 + k.effort * this.effort / secs),                    // thrashing about
        grounded: 1 / (1 + k.flight * this.flight / secs),                // hopping or leaping
        posture: Math.max(0.1, Math.min(1, this.upright / secs)),            // stooping
        standing: this.fell ? k.fall : 1,                                 // falling over
      };
      let score = 0; for (const n in earned) score += earned[n];
      for (const n in kept) score *= kept[n];
      const parts = Object.assign({}, earned, kept);
      return { score, parts, distance: this.distance, walked: this.stepped, steps: this.steps, time: this.time || 0, fell: this.fell, reason: this.reason, ending: this.ending };
    }
  }

  CM.Scoring = { RULES, WalkScorer };
})(globalThis.CM);
