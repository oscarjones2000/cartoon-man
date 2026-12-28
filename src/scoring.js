/* SCORING — decides what counts as good. Reads body readings only; never touches the body or the brain.
   ALL THE REWARDS LIVE IN "RULES" BELOW, so they can be changed later without touching anything else.
   To teach a new skill, write another scorer with the same parts: update(), finished and result(). */
(function (CM) {
  'use strict';
  const M = {}; CM.Physics.MOTORS.forEach((m, i) => { M[m.name] = i; });
  const RULES = {
    maxSeconds: 12,
    stallSeconds: 2.0,        // turn ends if he goes this long without a real step forward
    startSeconds: 4.0,        // but he gets this long to take his first one
    slideAllowance: 0.4,      // metres he may travel past his last real step before ground stops counting
    fallLean: 1.0, minHipHeight: 0.55, // leaning or sinking further than this is a fall
    minAirTime: 0.1, minLift: 0.015, minStride: 0.15, maxStride: 1.4, // what counts as a real step
    points: { stepMetre: 10, metre: 6, uprightSecond: 0.3, nextStep: 4 }, // nextStep: part credit for a step he has started but not finished
    over: { lift: 10, foot: 10, up: 25, past: 30 }, // getting over something: foot up to its height, a foot on or beyond it, his weight up on top (if it is long enough to stand on), his whole body past it
    fall: 0.6,                // falling over, or standing still, keeps this much of the score
    skid: 1,                  // mild, fixed marks off for skating on his feet. Running, with both feet off the floor, is fine
    beginnersLetOff: 0.8,     // on the full harness he is let off most of the marks off; standards rise as it loosens
  };
  /* COACH — the sliders on the page, each 0 (don't care) to 1 (care a lot). The basic goal, "move forward, don't fall",
     always counts. These only shade it. Up to the middle of the knees and arms sliders he is
     paid for bending and swinging like a person walking; past the middle, for more and more of it. */
  const COACH = { speed: 0.5, upright: 0.3, knees: 0.4, arms: 0.4, heels: 0, energy: 0.1 };
  const FEATURES = { bendsKnee: 'knees', armsOpposite: 'arms', heelFirst: 'heels' }; // which slider rewards which habit
  const EXTRA = 5; // a slider at full makes a step done that way worth up to this much more
  // Metres a second that still earn points: a stroll at 0, a brisk walk at the start setting, a flat-out run at full.
  const topSpeed = c => (c.speed <= 0.5 ? 0.6 + 1.4 * c.speed : 1.3 + 3.8 * (c.speed - 0.5));
  const strict = c => 1 + 4 * Math.max(0, c - 0.3); // how harshly stooping is marked; 1 at the start setting
  const share = (v, none, full) => Math.max(0, Math.min(1, (v - none) / (full - none)));

  class WalkScorer {
    constructor(rules = RULES, help = 0, coach = COACH) {
      this.coach = coach; this.topSpeed = topSpeed(coach); this.paid = 0;
      this.r = rules; this.strict = 1 - rules.beginnersLetOff * help;
      this.finished = false; this.fell = false; this.reason = ''; this.ending = '';
      this.startX = null; this.time = 0; this.distance = 0; this.stepped = 0; this.steps = 0; this.earned = 0;
      this.upright = 0; this.tall = 0; this.jerk = 0; this.effort = 0; this.flight = 0; this.slid = 0; this.ticks = 0;
      this.lastFoot = -1; this.trying = 0; this.progressAt = 0; this.prev = null;
      this.style = { bendsKnee: 0, heelFirst: 0, toePush: 0, armsOpposite: 0 };
      this.bySide = { bendsKnee: [0, 0], heelFirst: [0, 0], toePush: [0, 0], armsOpposite: [0, 0] }; this.sideSteps = [0, 0]; this.last = [{}, {}]; this.arms = null;
      this.leg = [0, 1].map(() => ({ air: 0, lift: 0, bend: 0, push: 0, wasDown: true, toesOnly: false }));
    }

    update(s, commands, dt) {
      if (this.finished) return;
      const r = this.r;
      if (this.startX === null) this.startX = s.hipX;
      this.time = s.time;

      if (s.crashed || Math.abs(s.lean) > r.fallLean || s.hipAbove < r.minHipHeight) {
        this.finished = this.fell = true; this.reason = 'fell over';
        this.ending = Math.abs(s.lean) < 0.35 ? 'buckled' : s.lean > 0 ? 'backwards' : 'forwards';
        return;
      }

      // Ground only counts up to his front foot (no diving), up to walking speed, and only near his last real step (no shuffling).
      const front = Math.max(s.feet[0].x, s.feet[1].x);
      const reach = Math.min(s.hipX, front) - this.startX, pay = this.topSpeed * s.time;
      this.distance = Math.max(this.distance, Math.min(reach, this.stepped + r.slideAllowance));

      for (let i = 0; i < 2; i++) {
        const f = s.feet[i], g = this.leg[i], side = 'LR'[i];
        if (!f.down) {
          if (g.wasDown) { // just left the floor: did he roll off his toes?
            g.push = g.toesOnly ? share(-f.pitch, 0.1, 0.5) * (0.5 + 0.5 * share(s.angles[M['toe' + side]], 0.05, 0.35)) : 0;
            g.air = g.lift = g.bend = 0; g.from = f.x;
          }
          g.air += dt; g.lift = Math.max(g.lift, f.height); g.bend = Math.max(g.bend, -s.angles[M['knee' + side]]);
          if (i !== this.lastFoot) this.trying = Math.max(this.trying, share(g.lift, 0, 0.03) * (0.2 + 0.8 * share(f.x - g.from, 0, 0.7)));
        } else {
          if (!g.wasDown) {
            const ahead = f.x - s.feet[1 - i].x;
            if (g.air >= r.minAirTime && g.lift >= r.minLift && ahead >= r.minStride && i !== this.lastFoot) {
              // Arms: since the last step, one must have swung forward and the other back, around the middle, not held up or trailing behind.
              const sh = [s.angles[M.shoulderL], s.angles[M.shoulderR]], was = this.arms || sh;
              const swing = Math.min(sh[1 - i] - was[1 - i], was[i] - sh[i]), middle = Math.abs(sh[0] + sh[1]) / 2;
              this.arms = sh;
              const now = {
                bendsKnee: share(g.bend, 0.35, 2.0), // "full" is exaggerated on purpose: knees right up,
                heelFirst: f.heel && !f.toes ? share(f.pitch, 0, 0.5) : 0, // toes pointing at the ceiling,
                toePush: g.push,
                armsOpposite: share(swing, 0.03, 1.5) * (1 - share(middle, 0.2, 1.0)), // and arms swinging like a soldier's
              };
              // While training, "nearly heel first" earns part marks, so there is a slope to climb. The reported figure stays strict.
              const marks = Object.assign({}, now, { heelFirst: Math.max(now.heelFirst, 0.5 * share(f.pitch, -0.25, 0.4)),
                bendsKnee: share(g.bend, 0.2, 1.1 + 1.8 * Math.max(0, this.coach.knees - 0.5)),
                armsOpposite: share(swing, 0.03, 0.7 + 1.6 * Math.max(0, this.coach.arms - 0.5)) * (1 - share(middle, 0.2, 1.0)) });
              let worth = 1;
              for (const k in now) { // no limping: most of the credit goes to what BOTH legs do
                this.style[k] += now[k]; this.bySide[k][i] += now[k];
                if (FEATURES[k]) worth += EXTRA * this.coach[FEATURES[k]] * (0.3 * marks[k] + 0.7 * Math.min(marks[k], this.last[1 - i][k] || 0));
              }
              this.last[i] = marks; this.sideSteps[i]++;
              const gain = Math.max(0, Math.min(reach - this.stepped, r.maxStride)), paid = Math.max(0, Math.min(gain, pay - this.paid));
              if (gain > 0.05) this.progressAt = s.time;
              this.lastFoot = i; this.trying = 0; this.steps++; this.stepped += gain; this.paid += paid; this.earned += paid * worth;
            }
          }
          g.toesOnly = f.toes && !f.heel;
          this.slid += Math.min(f.slide, 5) * dt;
        }
        g.wasDown = f.down;
      }

      this._hurdles(s);
      // Across the line: hips past it, a foot down past it, and still upright. A dive does not count.
      if (this.finish && s.hipX >= this.finish && Math.abs(s.lean) < 0.6 && s.feet.some(f => f.down && f.x > this.finish)) {
        this.crossed = this.finished = true; this.reason = 'crossed the line'; this.ending = 'finished'; this.distance = Math.max(this.distance, this.finish - this.startX);
      }
      this.upright += dt * Math.max(0, 1 - Math.abs(s.lean) / 0.5);
      this.tall += dt * share(s.hipHeight, 0.6, 0.84);
      if (!s.feet[0].down && !s.feet[1].down) this.flight += dt;
      const n = s.speeds.length;
      if (this.prev) for (let i = 0; i < n; i++) { const d = commands[i] - this.prev[i]; this.jerk += d * d / n; }
      this.prev = Array.from(commands).slice(0, n);
      for (let i = 0; i < n; i++) this.effort += s.speeds[i] * s.speeds[i] * dt / 2;
      this.ticks++;

      if (!this.finished && s.time - this.progressAt > (this.steps ? r.stallSeconds : r.startSeconds)) { this.finished = true; this.reason = 'got stuck'; this.ending = 'stuck'; }
      if (!this.finished && s.time >= Math.max(r.maxSeconds, (this.finish || 0) + 4)) { this.finished = true; this.reason = 'finished his turn'; this.ending = 'finished'; }
    }

    /* Without this, a box is a wall: everyone who reaches it scores the same, so nobody learns what helps.
       hurdles: [{ from, to, high }], where each fixed object starts and ends, and how high it is. */
    _hurdles(s) {
      for (const h of this.hurdles || []) {
        if (h.past || s.hipX < h.from - 0.8) continue;
        const was = h.lift + h.foot + h.up;
        for (const f of s.feet) {
          if (f.x > h.from - 0.4 && f.x < h.to) h.lift = Math.max(h.lift, share(f.height, 0.02, h.high + 0.03));
          if (f.down && f.x > h.from) h.foot = 1;
        }
        // A step long enough to stand on: points for getting his weight up onto it, more the further his hips rise.
        if (h.step && s.footing > h.high - 0.04 && s.hipX > h.from - 0.2) h.up = Math.max(h.up, 0.4 + 0.6 * share(s.hipAbove, 0.75, 0.82 + h.high));
        if (Math.min(s.hipX, s.feet[0].x, s.feet[1].x) > h.to) { h.past = h.lift = h.foot = 1; if (h.step) h.up = 1; this.stepped = Math.max(this.stepped, h.to - this.startX); } // ground past it counts, however he got over
        if (h.lift + h.foot + h.up > was + 0.05 || h.past) this.progressAt = s.time; // still getting somewhere
      }
    }

    result() {
      const o = this.r.over, over = (this.hurdles || []).reduce((a, h) => a + o.lift * h.lift + o.foot * h.foot + o.up * h.up + o.past * h.past, 0);
      const p = this.r.points, k = this.r, c = this.coach, secs = Math.max(0.1, this.time);
      const earned = { steps: p.stepMetre * this.earned, distance: p.metre * Math.min(this.distance, this.topSpeed * this.time), upright: p.uprightSecond * this.upright, nextStep: p.nextStep * this.trying, over };
      const kept = {
        smooth: 1 / (1 + 1.2 * c.energy * this.jerk / Math.max(1, this.ticks) * 10), // jerky commands
        calm: 1 / (1 + (0.02 + 0.1 * c.energy) * c.energy * this.effort / secs),                 // thrashing about
        gripped: 1 / (1 + k.skid * this.slid / secs),                 // feet skating on the floor
        posture: 1 - c.upright * (1 - Math.max(0.1, Math.min(1, this.upright / secs)) ** strict(c.upright)),      // stooping
        tall: 1 - c.upright * (1 - Math.max(0.2, Math.min(1, this.tall / secs))),            // creeping along in a crouch
        standing: this.ending === 'finished' ? 1 : k.fall,              // falling over, or giving up and standing still
      };
      let score = 0; for (const n in earned) score += earned[n];
      for (const n in kept) score *= n === 'standing' ? kept[n] : 1 - (1 - kept[n]) * this.strict;
      const style = {}; for (const n in this.style) style[n] = this.steps ? this.style[n] / this.steps : 0;
      const bySide = {}; for (const n in this.bySide) bySide[n] = this.bySide[n].map((v, i) => (this.sideSteps[i] ? v / this.sideSteps[i] : 0));
      // What the meters on the page show, each 0 to 1.
      const habits = { speed: Math.min(1, this.distance / secs / 3), upright: Math.min(1, this.upright / secs), knees: style.bendsKnee, arms: style.armsOpposite, heels: style.heelFirst, energy: 1 / (1 + this.effort / secs / 30) };
      // Letting go of a habit he had already learned costs up to half his score.
      for (const k in this.keep) score *= 1 - 0.5 * Math.min(1, Math.max(0, 0.95 * this.keep[k] - habits[k]) / (0.4 * this.keep[k]));
      // The finish line. The bonus is more than anyone could earn on the way there, whatever the sliders say, so crossing
      // always beats not crossing. Quicker is worth a little more.
      if (this.crossed) score += (this.finish + 1) * (p.stepMetre * (1 + EXTRA * (c.knees + c.arms + c.heels)) + p.metre) + 75 * (this.hurdles || []).length + 20 + 3 * Math.max(0, 20 - this.time);
      return { crossed: !!this.crossed, habits, score, bySide, parts: Object.assign({}, earned, kept), style, distance: this.distance, walked: this.stepped, steps: this.steps, time: this.time, fell: this.fell, slid: this.slid, flight: this.flight, posture: this.upright / secs, effort: this.effort / secs, reason: this.reason, ending: this.ending };
    }
  }

  CM.Scoring = { RULES, COACH, WalkScorer };
})(globalThis.CM);
