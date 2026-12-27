/* PHYSICS — the world and the ragdoll. Knows nothing about brains, points or drawing.
   Uses Planck.js (a JavaScript version of Box2D). Units: metres, kilograms, seconds, radians. */
(function (CM) {
  'use strict';
  const pl = CM.planck, V = (x, y) => new pl.Vec2(x, y);
  const STEP = 1 / 60;

  // Each part: size (half width, half height), weight in kg.
  const PARTS = {
    torso:    { hw: 0.13, hh: 0.24, kg: 16 },
    head:     { r: 0.27, kg: 3 },
    thigh:    { hw: 0.06, hh: 0.20, kg: 4.5 },
    shin:     { hw: 0.05, hh: 0.20, kg: 3 },
    foot:     { hw: 0.17, hh: 0.045, kg: 1.2 },
    upperArm: { hw: 0.04, hh: 0.16, kg: 1 },
    foreArm:  { hw: 0.035, hh: 0.16, kg: 0.8 },
  };

  // The motorised joints, in the order the brain drives them.
  // lo/hi = how far the joint can bend, rest = where a "do nothing" command puts it, torque = strength.
  const MOTORS = [
    { name: 'hipL',      label: 'L hip',      lo: -0.6, rest: 0.12,  hi: 1.1,  torque: 160 },
    { name: 'hipR',      label: 'R hip',      lo: -0.6, rest: 0.12,  hi: 1.1,  torque: 160 },
    { name: 'kneeL',     label: 'L knee',     lo: -1.7, rest: -0.24, hi: 0,    torque: 130 },
    { name: 'kneeR',     label: 'R knee',     lo: -1.7, rest: -0.24, hi: 0,    torque: 130 },
    { name: 'ankleL',    label: 'L ankle',    lo: -0.6, rest: 0.17,  hi: 0.6,  torque: 70 },
    { name: 'ankleR',    label: 'R ankle',    lo: -0.6, rest: 0.17,  hi: 0.6,  torque: 70 },
    { name: 'shoulderL', label: 'L shoulder', lo: -1.3, rest: 0,     hi: 1.5,  torque: 18 },
    { name: 'shoulderR', label: 'R shoulder', lo: -1.3, rest: 0,     hi: 1.5,  torque: 18 },
  ];
  const STIFFNESS = 12, MAX_JOINT_SPEED = 9;

  /* LEVELS — the ground, as a list of [x, y] points joined by straight lines.
     Stairs, for example, would be another entry here with more points. */
  const LEVELS = {
    flat: { ground: [[-30, 0], [300, 0]] },
  };

  function groundHeight(points, x) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (x <= b[0]) return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * Math.max(0, (x - a[0]) / (b[0] - a[0]));
    }
    return points[points.length - 1][1];
  }

  class Ragdoll {
    /* opts.level: a LEVELS entry. opts.rand: random source for the slightly wobbly starting pose. */
    constructor(opts = {}) {
      this.level = opts.level || LEVELS.flat;
      const rand = opts.rand || (() => 0.5), wob = a => (rand() * 2 - 1) * a;
      const world = this.world = new pl.World({ gravity: V(0, -9.81) });
      this.time = 0;
      this.parts = {};
      this.joints = {};
      this.targets = MOTORS.map(m => m.rest);
      this.limp = false;
      this.touching = { footL: 0, footR: 0 };
      this.crashed = null; // name of the first body part (other than a foot) to hit the floor

      this.ground = world.createBody();
      this.ground.createFixture(new pl.Chain(this.level.ground.map(p => V(p[0], p[1]))), { friction: 1 });
      this.ground.setUserData('ground');

      // Starting pose: built joint by joint from the hips so that everything lines up.
      const lead = rand() < 0.5 ? 1 : -1;
      const pose = {};
      for (const m of MOTORS) pose[m.name] = m.rest + wob(0.04);
      pose.hipL += 0.12 * lead; pose.hipR -= 0.12 * lead;
      const lean = wob(0.03), hip = { x: 0, y: 1 };
      const add = (name, spec, x, y, angle) => {
        const b = world.createDynamicBody({ position: V(x, y), angle, linearDamping: 0.02, angularDamping: 0.05 });
        const shape = spec.r ? new pl.Circle(spec.r) : new pl.Box(spec.hw, spec.hh);
        const area = spec.r ? Math.PI * spec.r * spec.r : 4 * spec.hw * spec.hh;
        // Body parts ignore each other and only collide with the scenery.
        b.createFixture(shape, { density: spec.kg / area, friction: name.startsWith('foot') ? 1 : 0.5, filterGroupIndex: -1 });
        b.setUserData(name);
        this.parts[name] = b;
        return b;
      };
      const at = (o, a, dx, dy) => ({ x: o.x + dx * Math.cos(a) - dy * Math.sin(a), y: o.y + dx * Math.sin(a) + dy * Math.cos(a) });
      const link = (name, a, b, p, lo, hi, torque) => {
        this.joints[name] = world.createJoint(new pl.RevoluteJoint({
          enableLimit: true, lowerAngle: lo, upperAngle: hi, enableMotor: true, maxMotorTorque: torque, motorSpeed: 0,
        }, a, b, V(p.x, p.y)));
        // Angles are measured from "straight", not from the starting pose.
        this.joints[name].m_referenceAngle = 0;
      };
      const P = PARTS, M = {};
      for (const m of MOTORS) M[m.name] = m;
      const jm = (n, a, b, p) => link(n, a, b, p, M[n].lo, M[n].hi, M[n].torque);

      const tc = at(hip, lean, 0, P.torso.hh), torso = add('torso', P.torso, tc.x, tc.y, lean);
      const neck = at(hip, lean, 0, 2 * P.torso.hh), hc = at(neck, lean, 0.02, P.head.r * 0.9);
      const head = add('head', P.head, hc.x, hc.y, lean);
      link('neck', torso, head, neck, -0.35, 0.35, 12);
      for (const s of ['L', 'R']) {
        const a1 = lean + pose['hip' + s], c1 = at(hip, a1, 0, -P.thigh.hh), knee = at(hip, a1, 0, -2 * P.thigh.hh);
        const thigh = add('thigh' + s, P.thigh, c1.x, c1.y, a1); jm('hip' + s, torso, thigh, hip);
        const a2 = a1 + pose['knee' + s], c2 = at(knee, a2, 0, -P.shin.hh), ankle = at(knee, a2, 0, -2 * P.shin.hh);
        const shin = add('shin' + s, P.shin, c2.x, c2.y, a2); jm('knee' + s, thigh, shin, knee);
        const c3 = at(ankle, 0, 0.07, -0.06);
        const foot = add('foot' + s, P.foot, c3.x, c3.y, 0); jm('ankle' + s, shin, foot, ankle);
        const sh = at(hip, lean, 0, 0.42), a4 = lean + pose['shoulder' + s], c4 = at(sh, a4, 0, -P.upperArm.hh);
        const ua = add('upperArm' + s, P.upperArm, c4.x, c4.y, a4); jm('shoulder' + s, torso, ua, sh);
        const el = at(sh, a4, 0, -2 * P.upperArm.hh), a5 = a4 + 0.35, c5 = at(el, a5, 0, -P.foreArm.hh);
        const fa = add('foreArm' + s, P.foreArm, c5.x, c5.y, a5); link('elbow' + s, ua, fa, el, 0, 1.4, 4);
      }
      // Lower him until his lowest shoe just meets the floor.
      const low = Math.min(this._sole('footL'), this._sole('footR')) - 0.012;
      for (const n in this.parts) { const b = this.parts[n], p = b.getPosition(); b.setPosition(V(p.x, p.y - low)); }

      const touch = (c, d) => {
        const a = c.getFixtureA().getBody(), b = c.getFixtureB().getBody();
        const o = a === this.ground ? b : b === this.ground ? a : null;
        if (!o) return;
        const n = o.getUserData();
        if (n in this.touching) this.touching[n] += d;
        else if (d > 0 && !this.crashed) this.crashed = n;
      };
      world.on('begin-contact', c => touch(c, 1));
      world.on('end-contact', c => touch(c, -1));
    }

    _sole(name) { // lowest point of a shoe, above the ground
      const b = this.parts[name], f = PARTS.foot;
      let low = 1e9;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const p = b.getWorldPoint(V(sx * f.hw, sy * f.hh));
        low = Math.min(low, p.y - groundHeight(this.level.ground, p.x));
      }
      return low;
    }

    /* The brain's only way to affect the world: eight numbers from -1 to 1, one per motor. */
    command(out) {
      for (let i = 0; i < MOTORS.length; i++) {
        const m = MOTORS[i], o = Math.max(-1, Math.min(1, out[i]));
        this.targets[i] = m.rest + (o > 0 ? o * (m.hi - m.rest) : o * (m.rest - m.lo));
      }
    }

    goLimp() {
      this.limp = true;
      for (const m of MOTORS) { const j = this.joints[m.name]; j.setMotorSpeed(0); j.setMaxMotorTorque(m.torque * 0.04); }
    }

    step() {
      const drive = (j, target, k) => j.setMotorSpeed(Math.max(-MAX_JOINT_SPEED, Math.min(MAX_JOINT_SPEED, k * (target - j.getJointAngle()))));
      if (!this.limp) MOTORS.forEach((m, i) => drive(this.joints[m.name], this.targets[i], STIFFNESS));
      drive(this.joints.neck, 0, 8); drive(this.joints.elbowL, 0.35, 6); drive(this.joints.elbowR, 0.35, 6);
      this.world.step(STEP, 8, 3);
      this.time += STEP;
    }

    /* Where everything is, as plain numbers, for the drawing module. */
    pose() {
      const p = this.parts, P = PARTS;
      const pt = (b, x, y) => { const q = b.getWorldPoint(V(x, y)); return { x: q.x, y: q.y }; };
      const h = p.head.getPosition(), side = s => ({
        shoulder: pt(p['upperArm' + s], 0, P.upperArm.hh), elbow: pt(p['foreArm' + s], 0, P.foreArm.hh), hand: pt(p['foreArm' + s], 0, -P.foreArm.hh),
        hip: pt(p['thigh' + s], 0, P.thigh.hh), knee: pt(p['shin' + s], 0, P.shin.hh), ankle: pt(p['shin' + s], 0, -P.shin.hh),
        foot: { x: p['foot' + s].getPosition().x, y: p['foot' + s].getPosition().y, angle: p['foot' + s].getAngle() },
      });
      return {
        head: { x: h.x, y: h.y, r: P.head.r, angle: p.head.getAngle() },
        neck: pt(p.torso, 0, P.torso.hh), hip: pt(p.torso, 0, -P.torso.hh), torsoAngle: p.torso.getAngle(),
        left: side('L'), right: side('R'),
      };
    }

    /* Everything other modules may know about the body, as plain numbers. */
    sense() {
      const t = this.parts.torso, hip = t.getWorldPoint(V(0, -PARTS.torso.hh)), v = t.getLinearVelocity();
      const foot = n => {
        const b = this.parts[n];
        return { x: b.getPosition().x, height: this._sole(n), down: this.touching[n] > 0 };
      };
      return {
        time: this.time, hipX: hip.x, hipHeight: hip.y - groundHeight(this.level.ground, hip.x),
        lean: t.getAngle(), leanSpeed: t.getAngularVelocity(), vx: v.x, vy: v.y,
        angles: MOTORS.map(m => this.joints[m.name].getJointAngle()),
        speeds: MOTORS.map(m => this.joints[m.name].getJointSpeed()),
        feet: [foot('footL'), foot('footR')], crashed: this.crashed,
      };
    }
  }

  CM.Physics = { STEP, PARTS, MOTORS, LEVELS, Ragdoll, groundHeight };
})(globalThis.CM = globalThis.CM || {});
