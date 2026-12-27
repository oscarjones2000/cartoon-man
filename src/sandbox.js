/* SANDBOX — one dummy you can poke, plus the boxes, balls and ramps around him. He is run by his own brain, with no
   harness, no score and no clock. Objects are ordinary physics bodies. Drawing reads the same sizes used here. */
(function (CM) {
  'use strict';
  const P = CM.Physics, pl = CM.planck, V = (x, y) => new pl.Vec2(x, y), S = P.SKIN;
  const THINK_EVERY = 4;
  const SIZES = {
    box: [{ size: 0.33, kg: 12, colour: 'white' }, { size: 0.24, kg: 5, colour: 'orange' }], // turn and turn about, as in the picture
    ball: [{ r: 0.11, kg: 1, colour: 'white' }],
    ramp: [{ length: 1.5, height: 0.35, colour: 'orange' }],
  };
  const corners = h => [[-h, -h], [h, -h], [h, h], [-h, h]];
  const wedge = p => [[-p.length / 2, 0], [p.length / 2, 0], [p.length / 2, p.height]];
  const outline = p => (p.kind === 'box' ? corners(p.size / 2) : p.kind === 'ramp' ? wedge(p) : null);

  function put(doll, spec) {
    const w = doll.world, p = Object.assign({}, spec), fixed = p.kind === 'ramp';
    const b = p.body = w.createBody({ type: fixed ? 'static' : 'dynamic', position: V(p.x, p.y), angle: p.angle, angularDamping: 0.3 });
    b.prop = p;
    if (p.kind === 'ball') b.createFixture(new pl.Circle(V(0, 0), p.r), { density: p.kg / (Math.PI * p.r * p.r), friction: 0.6, restitution: 0.55 });
    if (p.kind === 'box') b.createFixture(new pl.Polygon(corners(p.size / 2 - S).map(c => V(c[0], c[1]))), { density: p.kg / (p.size - 2 * S) ** 2, friction: 0.5 });
    if (p.kind === 'ramp') { const h = p.length / 2; b.createFixture(new pl.Polygon([V(-h, -S), V(-h, -0.2), V(h - S, -0.2), V(h - S, p.height - S)]), { friction: doll.floorFriction() }); }
    if (!fixed) { b.setLinearVelocity(V(p.vx || 0, p.vy || 0)); b.setAngularVelocity(p.spin || 0); }
    doll.props.push(p); doll.ramps = doll.props.filter(q => q.kind === 'ramp');
    return p;
  }

  /* An object from the course, standing on the floor. level: how much of its full size it has grown to. */
  function build(item, level) {
    const p = Object.assign({ id: item.id, kind: item.kind, x: item.x, y: 0, angle: 0 }, SIZES[item.kind][item.v % SIZES[item.kind].length]), f = 0.1 + 0.9 * level;
    if (p.kind === 'ramp') p.height *= level;
    if (p.kind === 'ball') { p.r *= 0.4 + 0.6 * level; p.y = p.r; }
    if (p.kind === 'box') { p.size *= f; p.kg *= f * f; p.y = p.size / 2; }
    return p;
  }
  /* How far a point (seen from the object) is from its outline. */
  function distanceToProp(p, x, y) {
    if (p.kind === 'ball') return Math.hypot(x, y) - p.r;
    if (p.kind === 'box') return Math.max(Math.abs(x), Math.abs(y)) - p.size / 2;
    return Math.max(-y, Math.abs(x) - p.length / 2, y - p.height * (x / p.length + 0.5));
  }

  /* How far a point is from a part's outline: 0 or less means inside. */
  function distanceTo(shape, x, y) {
    let best = 1e9;
    for (const [x1, y1, r1, x2, y2, r2] of shape) {
      const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(x - x1 - t * dx, y - y1 - t * dy) - r1 - t * (r2 - r1));
    }
    return best;
  }
  const FRONT_FIRST = ['handR', 'foreArmR', 'upperArmR', 'head', 'thighR', 'shinR', 'toesR', 'footR', 'torso', 'pelvis', 'thighL', 'shinL', 'toesL', 'footL', 'upperArmL', 'foreArmL', 'handL'];

  function pickPart(doll, x, y, slack) {
    let best = null, near = slack;
    for (const n of FRONT_FIRST) {
      const b = doll.parts[n], q = b.getLocalPoint(V(x, y)), d = distanceTo(P.PARTS[n.replace(/[LR]$/, '')].shape, q.x, q.y);
      if (d <= 0) return { body: b, part: n, gap: 0 }; if (d < near) { near = d; best = { body: b, part: n, gap: d }; }
    }
    return best;
  }

  class Sandbox {
    /* keep: what an earlier sandbox's carry() returned, so objects stay put when a new dummy steps in. */
    constructor(genes, seed, world, keep) {
      const props = keep ? keep.props : [];
      this.body = new P.Ragdoll({ rand: CM.randomiser(seed), world, startX: this._clearSpot(keep ? keep.x : 0, props) });
      this.brain = new CM.Brain(genes); this.sense = this.body.sense(); this.startX = this.sense.hipX;
      this.tick = 0; this.fallen = false; this.wobbling = 0; this.rest = 0; this.shoves = []; this.held = null;
      for (const p of props) put(this.body, p);
    }
    get props() { return this.body.props; }
    get done() { return this.fallen; }
    get distance() { return this.sense.hipX - this.startX; }
    pose() { return this.body.pose(); }

    _clearSpot(x, props) {
      x = Math.max(-50, Math.min(380, x));
      const blocked = () => props.some(p => { const half = (p.length || p.size * 1.42 || p.r * 2) / 2; return p.y < 2.2 && Math.abs(p.x - x) < half + 0.6; });
      while (blocked() && x > -55) x -= 0.2;
      return x;
    }
    carry() {
      return { x: this.sense.hipX - 0.4, props: this.props.map(p => { const b = p.body, at = b.getPosition(), v = b.getLinearVelocity(), { body, before, ...plain } = p; return Object.assign(plain, { x: at.x, y: at.y, angle: b.getAngle(), vx: v.x, vy: v.y, spin: b.getAngularVelocity() }); }) };
    }

    /* ---------- Objects ---------- */
    add(item, x) { // drop one of the lab's objects in from above, at x
      const p = build(item, 1); p.x = x;
      if (p.kind !== 'ramp') { p.y = 1.6; for (const q of this.props) { const at = q.body.getPosition(); if (Math.abs(at.x - x) < 0.5) p.y = Math.max(p.y, at.y + 0.6); } }
      put(this.body, p);
    }
    remove(p) {
      if (this.held && this.held.prop === p) this.release();
      this.shoves = this.shoves.filter(s => s.body !== p.body);
      this.body.world.destroyBody(p.body); this.body.props = this.props.filter(q => q !== p); this.body.ramps = this.props.filter(q => q.kind === 'ramp');
    }
    setWorld(world) { this.body.setWorld(world); for (const p of this.body.ramps) for (let f = p.body.getFixtureList(); f; f = f.getNext()) f.setFriction(this.body.floorFriction()); this.body.refreshGrip(); }

    /* ---------- What is under the pointer? ---------- */
    pick(x, y, slack = 0.05, propsOnly = false) {
      let best = propsOnly ? null : pickPart(this.body, x, y, slack), near = best ? best.gap : slack;
      if (best && best.gap === 0) return best;
      for (const p of [...this.props].reverse()) {
        const q = p.body.getLocalPoint(V(x, y)), d = distanceToProp(p, q.x, q.y);
        if (d <= 0) return { body: p.body, prop: p }; if (d < near) { near = d; best = { body: p.body, prop: p }; }
      }
      return best;
    }

    /* ---------- Hands ---------- */
    grab(x, y) {
      const hit = this.pick(x, y); if (!hit) return null;
      this.release(); this.held = hit;
      if (hit.prop && hit.prop.kind === 'ramp') { hit.offset = hit.body.getPosition().x - x; return hit; }
      // A firm, springy hold, equally firm whichever part you take: strong enough to lift all of him, not to pull him apart.
      const load = hit.prop ? hit.prop.kg : 75, m = hit.body.getMass(), k = load * (2 * Math.PI * 3) ** 2, w = Math.sqrt(k / m);
      hit.body.setAwake(true);
      hit.joint = this.body.world.createJoint(new pl.MouseJoint({ maxForce: load * 9.81 * (hit.prop ? 12 : 3), frequencyHz: w / (2 * Math.PI), dampingRatio: 0.7 * load * 2 * Math.PI * 3 / (m * w) }, this.body.ground, hit.body, V(x, y)));
      hit.joint.setTarget(V(x, y)); return hit;
    }
    drag(x, y) {
      const h = this.held; if (!h) return;
      if (h.joint) { h.body.setAwake(true); h.joint.setTarget(V(x, Math.max(0.02, y))); } else h.target = Math.max(-50, Math.min(380, x + h.offset));
    }
    release() { if (this.held && this.held.joint) this.body.world.destroyJoint(this.held.joint); this.held = null; }

    /* A shove, in newton-seconds, spread over a tenth of a second like a real one. 75 would change his speed by 1 m/s. */
    push(hit, x, y, ix, iy) {
      const m = hit.body.getMass(), size = Math.hypot(ix, iy) || 1, k = Math.min(1, (hit.prop ? m * 5 : 200 * Math.min(1, m / 3)) / size);
      if (hit.prop && hit.prop.kind === 'ramp') return;
      this.shoves.push({ body: hit.body, at: hit.body.getLocalPoint(V(x, y)), fx: ix * k * 10, fy: iy * k * 10, left: 12 });
    }

    step() {
      const b = this.body, think = this.tick++ % THINK_EVERY === 0;
      if (think) {
        const s = this.sense = b.sense();
        if (!this.fallen) {
          b.command(this.brain.think(s));
          const lost = Math.abs(s.lean) > 1.2 || s.hipHeight < 0.5;
          this.wobbling = lost && !this.held ? this.wobbling + THINK_EVERY * P.STEP : 0;
          if (s.crashed || this.wobbling > 0.8) { this.fallen = true; b.goLimp(); }
        }
      }
      for (const s of this.shoves) { s.body.applyForce(V(s.fx, s.fy), s.body.getWorldPoint(s.at), true); s.left--; }
      this.shoves = this.shoves.filter(s => s.left > 0);
      const h = this.held;
      if (h && h.target !== undefined) { const x = h.body.getPosition().x, d = h.target - x; if (Math.abs(d) > 1e-4) { h.body.setPosition(V(x + Math.max(-0.02, Math.min(0.02, d)), 0)); b.wake(); } }
      b.step();
      this.rest = this.fallen && !h && !this.shoves.length ? this.rest + P.STEP : 0;
    }
  }
  /* ---------- The course ----------
     One attempt's own copy of everything in the lab, all at once: every object, in the same place each time, and your
     shoves. Everyone in a generation meets the same shoves at the same moments, so it is a fair race. */
  class Lesson {
    constructor(body, spec, seed) {
      this.rand = CM.randomiser(seed ^ 0x3c6ef372); this.body = body; this.shove = spec.shove; this.next = 1 + this.rand() * 1.5; this.left = 0;
      for (const item of spec.items) put(body, build(item, item.level));
    }
    step() {
      const b = this.body, s = this.shove; if (!s) return;
      if (this.left > 0) { this.left--; b.parts.torso.applyForceToCenter(V(this.force, 0), true); return; }
      if (b.time < this.next) return;
      const way = this.rand() * (s.left + s.right) < s.right ? s.right : -s.left;
      this.force = way * s.level * (0.7 + 0.3 * this.rand()) * 10; this.left = 12; this.next = b.time + 2 + this.rand() * 1.5;
    }
  }

  CM.Sandbox = Sandbox; CM.Lesson = Lesson; CM.Props = { outline, build, distanceTo: distanceToProp, pickPart };
})(globalThis.CM);
