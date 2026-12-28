/* PHYSICS — the world and the dummy's body. Knows nothing about brains, points or drawing.
   Uses Planck.js (a JavaScript version of Box2D). Units: metres, kilograms, seconds, radians. */
(function (CM) {
  'use strict';
  const pl = CM.planck, V = (x, y) => new pl.Vec2(x, y);
  const STEP = 1 / 120;
  pl.Settings.linearSlop = 0.002; // how much touching things may overlap: 2 mm
  pl.Settings.baumgarte = 0.4;    // push overlapping things apart briskly
  const SKIN = 2 * pl.Settings.linearSlop; // Box2D gives flat shapes a thin invisible skin; allowed for below

  /* ---------- The body, measured from the reference picture ----------
     Measurements are in picture pixels; PX turns them into metres so that he stands 1.75 m tall.
     Every part is made of rounded "capsules": [x1, y1, radius1, x2, y2, radius2], measured from the part's own
     joint, standing straight and facing right. Physics and drawing both use this one list, so they always match. */
  const PX = 0.00182;
  const PARTS = {
    pelvis:   { kg: 10.7, shape: [[2, 24, 51, 0, 0, 54]] },
    torso:    { kg: 26,   shape: [[4, 40, 50, 8, 163, 68]] },
    head:     { kg: 5.5,  shape: [[5, 76, 53, 8, 108, 61], [55, 86, 11, 66, 80, 11]] },
    thigh:    { kg: 7.5,  shape: [[0, 0, 47, 0, -232, 35]] },
    shin:     { kg: 3.5,  shape: [[0, 0, 32, 0, -228, 21]] },
    foot:     { kg: 1.2,  shape: [[-30, -33, 20, 71, -37, 16], [0, 0, 21, 71, -37, 16]] },
    toes:     { kg: 0.4,  shape: [[0, 0, 16, 41, 0, 16]] },
    upperArm: { kg: 2.1,  shape: [[0, 0, 32, 0, -154, 24]] },
    foreArm:  { kg: 1.3,  shape: [[0, 0, 23, 0, -137, 14]] },
    hand:     { kg: 0.5,  shape: [[0, 0, 17, 0, -49, 19]] },
  };
  for (const n in PARTS) PARTS[n].shape = PARTS[n].shape.map(c => c.map(v => v * PX));

  const D = Math.PI / 180;
  /* ---------- Joints ----------
     at = where the joint sits on the parent part. lo/hi = furthest bend either way, in degrees, close to a real person's.
     rest = where a "do nothing" command leaves it. torque = strength. motor: true means the brain drives it. */
  const JOINTS = {
    waist:    { a: 'pelvis',   b: 'torso',    at: [4, 69],    lo: -45, hi: 20,  rest: 0,   torque: 180, motor: true },
    neck:     { a: 'torso',    b: 'head',     at: [9, 205],   lo: -40, hi: 40,  rest: 0,   torque: 20 },
    hip:      { a: 'pelvis',   b: 'thigh',    at: [0, 0],     lo: -25, hi: 115, rest: 8,   torque: 200, motor: true, pair: true },
    knee:     { a: 'thigh',    b: 'shin',     at: [0, -232],  lo: -135, hi: 0,  rest: -14, torque: 180, motor: true, pair: true },
    ankle:    { a: 'shin',     b: 'foot',     at: [0, -228],  lo: -45, hi: 22,  rest: 8,   torque: 140, motor: true, pair: true },
    toe:      { a: 'foot',     b: 'toes',     at: [71, -37],  lo: -25, hi: 60,  rest: 0,   torque: 25,  motor: true, pair: true },
    shoulder: { a: 'torso',    b: 'upperArm', at: [8, 168],   lo: -50, hi: 170, rest: 0,   torque: 45,  motor: true, pair: true },
    elbow:    { a: 'upperArm', b: 'foreArm',  at: [0, -154],  lo: 0,   hi: 145, rest: 15,  torque: 30,  motor: true, pair: true },
    wrist:    { a: 'foreArm',  b: 'hand',     at: [0, -137],  lo: -60, hi: 60,  rest: 0,   torque: 3,   pair: true },
  };
  for (const n in JOINTS) { const j = JOINTS[n]; j.at = j.at.map(v => v * PX); j.lo *= D; j.hi *= D; j.rest *= D; }
  const SIDED = ['thigh', 'shin', 'foot', 'toes', 'upperArm', 'foreArm', 'hand'];

  // The full list with left and right spelled out, parents before children.
  const LINKS = [];
  for (const n in JOINTS) for (const s of JOINTS[n].pair ? ['L', 'R'] : ['']) {
    const j = JOINTS[n], name = p => (SIDED.includes(p) ? p + s : p);
    LINKS.push(Object.assign({}, j, { name: n + s, kind: n, side: s, a: name(j.a), b: name(j.b) }));
  }
  const MOTORS = LINKS.filter(l => l.motor);
  const STIFFNESS = 14, MAX_JOINT_SPEED = 12;

  /* LEVELS — the ground, as a list of [x, y] points joined by straight lines. */
  const WORLD = { gravity: 1, grip: 1 }; // the lab's own settings, 1 = normal
  const LEVELS = { flat: { ground: [[-60, 0], [400, 0]] } };
  function groundHeight(points, x) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (x <= b[0]) return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * Math.max(0, (x - a[0]) / (b[0] - a[0]));
    }
    return points[points.length - 1][1];
  }

  /* The four corners where the straight sides of a capsule meet its round ends. */
  function sides([x1, y1, r1, x2, y2, r2]) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), base = Math.atan2(dy, dx), open = Math.acos((r1 - r2) / len);
    const p = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
    return [p(x1, y1, r1, base - open), p(x2, y2, r2, base - open), p(x2, y2, r2, base + open), p(x1, y1, r1, base + open)];
  }

  const MASS = {}; // weight and balance of each part, worked out once and reused
  function addShapes(b, kind, spec) {
    const def = { density: 1, friction: kind === 'foot' || kind === 'toes' ? 1 : 0.5, filterGroupIndex: -1 };
    for (const c of spec.shape) {
      b.createFixture(new pl.Circle(V(c[0], c[1]), c[2]), def).setUserData(kind === 'foot' ? 'heel' : kind);
      b.createFixture(new pl.Circle(V(c[3], c[4]), c[5]), def).setUserData(kind === 'foot' ? 'toes' : kind);
      const inner = sides([c[0], c[1], c[2] - SKIN, c[3], c[4], c[5] - SKIN]);
      b.createFixture(new pl.Polygon(inner.map(q => V(q[0], q[1]))), def).setUserData(kind);
    }
  }
  function massOf(world, kind) {
    if (!MASS[kind]) {
      const b = world.createDynamicBody(), m = { mass: 0, center: V(0, 0), I: 0 }, kg = PARTS[kind].kg;
      addShapes(b, kind, PARTS[kind]); b.getMassData(m); world.destroyBody(b);
      MASS[kind] = { mass: kg, center: { x: m.center.x, y: m.center.y }, I: m.I * kg / m.mass };
    }
    const m = MASS[kind]; return { mass: m.mass, center: V(m.center.x, m.center.y), I: m.I };
  }

  class Ragdoll {
    /* opts.unseen: true for practice nobody is watching. Only the shoes then get solid shapes, because if anything else
       reaches the floor he has fallen and the attempt is over. Weights and joints are identical, but it runs faster.
       opts.level: a LEVELS entry. opts.rand: random source for the slightly wobbly starting pose. */
    constructor(opts = {}) {
      this.level = opts.level || LEVELS.flat;
      const rand = opts.rand || (() => 0.5), wob = a => (rand() * 2 - 1) * a;
      this.lab = Object.assign({}, WORLD, opts.world); this.props = []; this.ramps = []; // objects in the lab; see sandbox.js
      const world = this.world = new pl.World({ gravity: V(0, -9.81 * this.lab.gravity), continuousPhysics: false });
      this.time = 0; this.unseen = !!opts.unseen; this.help = opts.help || 0; this.parts = {}; this.joints = {}; this.limp = false;
      this.targets = MOTORS.map(m => m.rest);
      this.touching = { heelL: 0, heelR: 0, toesL: 0, toesR: 0 };
      this.crashed = null; // first part other than a foot to hit the floor

      this.ground = world.createBody();
      // The floor is solid, 3 m deep, so nothing can slip through it.
      for (let i = 1; i < this.level.ground.length; i++) {
        const p = this.level.ground[i - 1], q = this.level.ground[i];
        this.ground.createFixture(new pl.Polygon([V(p[0], p[1] - SKIN), V(p[0], p[1] - 3), V(q[0], q[1] - 3), V(q[0], q[1] - SKIN)]), { friction: this.floorFriction() });
      }

      // Starting pose: standing, left foot slightly in front, a little different every time.
      const lead = 1, angle = { pelvis: wob(0.03) }, place = { pelvis: [opts.startX || 0, 1] };
      for (const l of LINKS) {
        const bend = l.rest + (l.motor ? wob(0.03) : 0) + (l.kind === 'hip' ? 0.12 * lead * (l.side === 'L' ? 1 : -1) : 0);
        const A = angle[l.a], p = place[l.a];
        angle[l.b] = l.kind === 'ankle' ? 0 : A + Math.max(l.lo, Math.min(l.hi, bend));
        place[l.b] = [p[0] + l.at[0] * Math.cos(A) - l.at[1] * Math.sin(A), p[1] + l.at[0] * Math.sin(A) + l.at[1] * Math.cos(A)];
      }
      for (const name in place) {
        const kind = name.replace(/[LR]$/, ''), spec = PARTS[kind];
        const b = world.createDynamicBody({ position: V(place[name][0], place[name][1]), angle: angle[name], angularDamping: 0.02 });
        if (!opts.unseen || kind === 'foot' || kind === 'toes') addShapes(b, kind, spec);
        b.setMassData(massOf(world, kind));
        b.setUserData(name); this.parts[name] = b;
      }
      for (const l of LINKS) {
        this.joints[l.name] = world.createJoint(new pl.RevoluteJoint({
          localAnchorA: V(l.at[0], l.at[1]), localAnchorB: V(0, 0), referenceAngle: 0,
          enableLimit: true, lowerAngle: l.lo, upperAngle: l.hi, enableMotor: true, maxMotorTorque: l.torque, motorSpeed: 0,
        }, this.parts[l.a], this.parts[l.b]));
      }
      const low = Math.min(this.lowest('footL'), this.lowest('footR'));
      for (const n in this.parts) { const b = this.parts[n], p = b.getPosition(); b.setPosition(V(p.x, p.y - low)); }

      if (opts.push) for (const n in this.parts) this.parts[n].setLinearVelocity(V(opts.push, 0));

      const touch = (c, d) => {
        const fa = c.getFixtureA(), fb = c.getFixtureB();
        // f = his part, on = what it touches. His feet can stand on anything; other parts on the floor, or his body on a ramp, mean a fall.
        const stands = b => b === this.ground || !!b.prop, f = stands(fa.getBody()) ? fb : stands(fb.getBody()) ? fa : null;
        if (!f || stands(f.getBody())) return;
        const on = (f === fa ? fb : fa).getBody();
        const part = f.getBody().getUserData(), side = part.slice(-1), zone = f.getUserData();
        if (part.startsWith('foot') || part.startsWith('toes')) { if (zone !== 'foot') this.touching[zone + side] += d; }
        else if (d > 0 && !this.crashed && (on === this.ground || (on.prop.kind === 'ramp' && /^(head|torso|pelvis)$/.test(part)))) this.crashed = part;
      };
      world.on('begin-contact', c => touch(c, 1));
      world.on('end-contact', c => touch(c, -1));
    }

    /* Gravity and floor grip, both 1 = normal. Two surfaces share grip as the square root of their product, hence squared. */
    floorFriction() { return this.lab.grip * this.lab.grip; }
    setWorld(lab) {
      Object.assign(this.lab, lab); this.world.setGravity(V(0, -9.81 * this.lab.gravity));
      for (let f = this.ground.getFixtureList(); f; f = f.getNext()) f.setFriction(this.floorFriction());
      this.refreshGrip();
    }
    refreshGrip() { for (let c = this.world.getContactList(); c; c = c.getNext()) c.resetFriction(); this.wake(); }
    wake() { for (let b = this.world.getBodyList(); b; b = b.getNext()) if (b.isDynamic()) b.setAwake(true); }
    surface(x) { // height of the floor, or of any ramp standing on it
      let y = groundHeight(this.level.ground, x);
      for (const r of this.ramps) { const u = (x - r.body.getPosition().x) / r.length + 0.5; if (u >= 0 && u <= 1) y = Math.max(y, u * r.height); }
      return y;
    }

    /* His eyes: how much higher (or lower) things are this far ahead than the floor he is on. */
    look(ahead) {
      const from = this.parts.pelvis.getPosition().x, here = Math.max(this.surface(from), this.footing || 0), x = from + ahead; let y = this.surface(x);
      for (const p of this.props) if (p.kind !== 'ramp') { const at = p.body.getPosition(), half = p.r || p.wide * 0.5 + p.size * 0.1; if (Math.abs(at.x - x) < half + 0.1) y = Math.max(y, at.y + (p.r || p.size / 2)); }
      return y - here;
    }

    lowest(name) { // height of a part's lowest point above the ground
      const b = this.parts[name]; let low = 1e9;
      for (const c of PARTS[name.replace(/[LR]$/, '')].shape) for (const i of [0, 3]) {
        const p = b.getWorldPoint(V(c[i], c[i + 1]));
        low = Math.min(low, p.y - c[i + 2] - this.surface(p.x));
      }
      return low;
    }

    /* The brain's only way to affect the world: one number from -1 to 1 for each driven joint. */
    command(out) {
      for (let i = 0; i < MOTORS.length; i++) {
        const m = MOTORS[i], o = Math.max(-1, Math.min(1, out[i]));
        this.targets[i] = m.rest + (o > 0 ? o * (m.hi - m.rest) : o * (m.rest - m.lo));
      }
    }
    goLimp() {
      this.limp = true;
      for (const l of LINKS) { const j = this.joints[l.name]; j.setMotorSpeed(0); j.setMaxMotorTorque(l.torque * 0.03); }
    }
    /* TRAINING HARNESS. While learning, a beginner can be steadied like a toddler on reins: a gentle hand keeps his
       chest upright and draws him forwards at walking pace. It never moves his legs or arms. 1 = full help, 0 = none. */
    support(amount) {
      const t = this.parts.torso, v = t.getLinearVelocity(), cap = (x, m) => Math.max(-m, Math.min(m, x));
      t.applyTorque(amount * cap(-400 * t.getAngle() - 60 * t.getAngularVelocity(), 250), true);
      t.applyForceToCenter(V(amount * cap(250 * (1.1 - v.x), 220), 0), true);
    }

    step() {
      if (this.help > 0 && !this.limp) this.support(this.help);
      if (!this.limp) {
        const drive = (j, target, k) => j.setMotorSpeed(Math.max(-MAX_JOINT_SPEED, Math.min(MAX_JOINT_SPEED, k * (target - j.getJointAngle()))));
        for (let i = 0; i < MOTORS.length; i++) drive(this.joints[MOTORS[i].name], this.targets[i], STIFFNESS);
        for (const l of LINKS) if (!l.motor) drive(this.joints[l.name], l.rest, 8);
      }
      this.world.step(STEP, 30, 10); // many careful passes, so that shoes do not sink into the floor
      this.time += STEP;
    }

    /* Position and angle of every part, for the drawing module. */
    pose() { const o = {}; for (const n in this.parts) { const b = this.parts[n], p = b.getPosition(); o[n] = { x: p.x, y: p.y, angle: b.getAngle() }; } return o; }

    /* Everything other modules may know about the body, as plain numbers. */
    /* What he is standing on: 0 on the floor, or the height of the box under his lower foot. In mid-step, the last one. */
    findFooting() {
      const under = [];
      for (const s of ['L', 'R']) if (this.touching['heel' + s] > 0 || this.touching['toes' + s] > 0) {
        const x = this.parts['foot' + s].getPosition().x + 0.05, low = Math.min(this.lowest('foot' + s), this.lowest('toes' + s)); let on = 0;
        for (const p of this.props) if (p.kind === 'box') { const at = p.body.getPosition(), top = at.y + p.size / 2; if (Math.abs(at.x - x) < p.wide / 2 + 0.2 && low > top - 0.03) on = Math.max(on, top); }
        under.push(on);
      }
      if (under.length) this.footing = Math.min(...under);
      return this.footing || 0;
    }

    sense() {
      if (this.unseen && !this.crashed) for (const n in this.parts) if (!/^(foot|toes)/.test(n) && this.lowest(n) < 0.004) { this.crashed = n; break; }
      const pelvis = this.parts.pelvis, torso = this.parts.torso, hip = pelvis.getPosition(), v = torso.getLinearVelocity();
      // How fast the point of a shoe that is touching the floor skids along it (a foot that rolls does not skid).
      const skid = (b, x, y, r) => { const p = b.getWorldPoint(V(x * PX, y * PX)); return Math.abs(b.getLinearVelocityFromWorldPoint(V(p.x, p.y - r * PX)).x); };
      const foot = s => {
        const f = this.parts['foot' + s], t = this.parts['toes' + s];
        const heel = this.touching['heel' + s] > 0, toes = this.touching['toes' + s] > 0, slides = [];
        if (heel) slides.push(skid(f, -30, -33, 20));
        if (toes) slides.push(skid(t, 0, 0, 16), skid(t, 41, 0, 16));
        return { x: f.getPosition().x, height: Math.min(this.lowest('foot' + s), this.lowest('toes' + s)), pitch: f.getAngle(), heel, toes, down: heel || toes, slide: slides.length ? Math.min(...slides) : 0 };
      };
      return {
        time: this.time, hipX: hip.x, hipHeight: hip.y - Math.max(this.surface(hip.x), this.props.length ? this.findFooting() : 0), hipAbove: hip.y - this.surface(hip.x),
        lean: torso.getAngle(), leanSpeed: torso.getAngularVelocity(), tilt: pelvis.getAngle(), vx: v.x, vy: v.y,
        angles: MOTORS.map(m => this.joints[m.name].getJointAngle()), speeds: MOTORS.map(m => this.joints[m.name].getJointSpeed()),
        eyes: this.props.length ? [this.look(0.4), this.look(0.8)] : [0, 0],
        footing: this.footing || 0, feet: [foot('L'), foot('R')], crashed: this.crashed,
      };
    }
    /* How far the two halves of the loosest joint have drifted apart, in metres. Used by the checks. */
    looseness() { let w = 0; for (const n in this.joints) { const j = this.joints[n], a = j.getAnchorA(), b = j.getAnchorB(); w = Math.max(w, Math.hypot(a.x - b.x, a.y - b.y)); } return w; }
  }

  CM.Physics = { STEP, SKIN, WORLD, PX, PARTS, JOINTS, LINKS, MOTORS, LEVELS, Ragdoll, groundHeight, sides };
})(globalThis.CM = globalThis.CM || {});
