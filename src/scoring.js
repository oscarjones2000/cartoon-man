/* SCORING — decides what counts as good. Reads body readings only; never touches the body or the brain.
   ALL THE REWARDS LIVE IN "RULES" BELOW, so they can be changed later without touching anything else.
   To teach a new skill, write another scorer with the same parts: update(), finished and result(). */
(function (CM) {
  'use strict';
  const M = {}; CM.Physics.MOTORS.forEach((m, i) => { M[m.name] = i; });
  const RULES = {
    maxSeconds: 12,
    stallSeconds: 2.0,        // turn ends if he goes this long without a real step forward
    slideAllowance: 0.4,      // metres he may travel past his last real step before ground stops counting
    topSpeed: 1.4,            // metres a second: a brisk walk. Going faster earns nothing extra
    fallLean: 1.0, minHipHeight: 0.55, // leaning or sinking further than this is a fall
    minAirTime: 0.1, minLift: 0.015, minStride: 0.15, maxStride: 0.8, // what counts as a real step
    points: { stepMetre: 10, metre: 2, uprightSecond: 0.3, nextStep: 4 }, // nextStep: part credit for a step he has started but not finished
    // How a step's points are made up. A plain step earns the first part; walking like a person earns the rest.
    step: { plain: 0.4, bendsKnee: 0.15, heelFirst: 0.2, toePush: 0.12, armsOpposite: 0.13 },
    // Bad habits shrink the points already earned. Giving up early never pays.
    // Beginners on the full harness are let off most of this; standards rise as the harness loosens.
    beginnersLetOff: 0.8,
    keep: { jerk: 0.6, effort: 0.006, flight: 4, slide: 3, fall: 0.6 },
  };
  const share = (v, none, full) => Math.max(0, Math.min(1, (v - none) / (full - none)));

  class WalkScorer {
    constructor(rules = RULES, help = 0) {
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

      if (s.crashed || Math.abs(s.lean) > r.fallLean || s.hipHeight < r.minHipHeight) {
        this.finished = this.fell = true; this.reason = 'fell over';
        this.ending = Math.abs(s.lean) < 0.35 ? 'buckled' : s.lean > 0 ? 'backwards' : 'forwards';
        return;
      }

      // Ground only counts up to his front foot (no diving), up to walking speed, and only near his last real step (no shuffling).
      const front = Math.max(s.feet[0].x, s.feet[1].x);
      const reach = Math.min(s.hipX, front) - this.startX, counted = Math.min(reach, r.topSpeed * s.time);
      this.distance = Math.max(this.distance, Math.min(counted, this.stepped + r.slideAllowance));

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
                bendsKnee: share(g.bend, 0.35, 1.0),
                heelFirst: f.heel && !f.toes ? share(f.pitch, 0, 0.2) : 0,
                toePush: g.push,
                armsOpposite: share(swing, 0.03, 0.5) * (1 - share(middle, 0.1, 0.6)),
              };
              let worth = r.step.plain;
              for (const k in now) { // no limping: most of the credit goes to what BOTH legs do
                this.style[k] += now[k]; this.bySide[k][i] += now[k];
                worth += r.step[k] * (0.3 * now[k] + 0.7 * Math.min(now[k], this.last[1 - i][k] || 0));
              }
              this.last[i] = now; this.sideSteps[i]++;
              const gain = Math.max(0, Math.min(counted - this.stepped, r.maxStride));
              if (gain > 0.05) this.progressAt = s.time;
              this.lastFoot = i; this.trying = 0; this.steps++; this.stepped += gain; this.earned += gain * worth;
            }
          }
          g.toesOnly = f.toes && !f.heel;
          this.slid += Math.min(f.slide, 5) * dt;
        }
        g.wasDown = f.down;
      }

      this.upright += dt * Math.max(0, 1 - Math.abs(s.lean) / 0.5);
      this.tall += dt * share(s.hipHeight, 0.6, 0.84);
      if (!s.feet[0].down && !s.feet[1].down) this.flight += dt;
      const n = s.speeds.length;
      if (this.prev) for (let i = 0; i < n; i++) { const d = commands[i] - this.prev[i]; this.jerk += d * d / n; }
      this.prev = Array.from(commands).slice(0, n);
      for (let i = 0; i < n; i++) this.effort += s.speeds[i] * s.speeds[i] * dt / 2;
      this.ticks++;

      if (s.time - this.progressAt > r.stallSeconds) { this.finished = true; this.reason = 'got stuck'; this.ending = 'stuck'; }
      if (s.time >= r.maxSeconds) { this.finished = true; this.reason = 'finished his turn'; this.ending = 'finished'; }
    }

    result() {
      const p = this.r.points, k = this.r.keep, secs = Math.max(0.1, this.time);
      const earned = { steps: p.stepMetre * this.earned, distance: p.metre * this.distance, upright: p.uprightSecond * this.upright, nextStep: p.nextStep * this.trying };
      const kept = {
        smooth: 1 / (1 + k.jerk * this.jerk / Math.max(1, this.ticks) * 10), // jerky commands
        calm: 1 / (1 + k.effort * this.effort / secs),                 // thrashing about
        grounded: 1 / (1 + k.flight * this.flight / secs),             // hopping or leaping
        gripped: 1 / (1 + k.slide * this.slid / secs),                 // feet skating on the floor
        posture: Math.max(0.1, Math.min(1, this.upright / secs)),      // stooping
        tall: Math.max(0.2, Math.min(1, this.tall / secs)),            // creeping along in a crouch
        standing: this.ending === 'finished' ? 1 : k.fall,              // falling over, or giving up and standing still
      };
      let score = 0; for (const n in earned) score += earned[n];
      for (const n in kept) score *= n === 'standing' ? kept[n] : 1 - (1 - kept[n]) * this.strict;
      const style = {}; for (const n in this.style) style[n] = this.steps ? this.style[n] / this.steps : 0;
      const bySide = {}; for (const n in this.bySide) bySide[n] = this.bySide[n].map((v, i) => (this.sideSteps[i] ? v / this.sideSteps[i] : 0));
      return { score, bySide, parts: Object.assign({}, earned, kept), style, distance: this.distance, walked: this.stepped, steps: this.steps, time: this.time, fell: this.fell, slid: this.slid, reason: this.reason, ending: this.ending };
    }
  }

  CM.Scoring = { RULES, WalkScorer };
})(globalThis.CM);
