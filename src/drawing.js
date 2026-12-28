/* DRAWING — turns numbers into pictures. It only ever reads; nothing here can help him walk.
   The dummy is drawn straight from the same shape list the physics uses, so what you see is what collides. */
(function (CM) {
  'use strict';
  const P = CM.Physics, PX = P.PX, TAU = Math.PI * 2;
  const FONT = 'Inter, "Helvetica Neue", "Segoe UI", system-ui, Arial, sans-serif';
  const INK = '#1c1c1e', LINE = 5 * PX;
  const WALL = '#e9eaee', GRID = '#d6d8de', FLOOR = '#b9bdc6', ORANGE = '#ee8353';
  const NEAR = { skin: '#e9c450', dark: '#2c2d33', toes: '#474a55' }, FAR = { skin: '#c59f3a', dark: '#1f2025', toes: '#363943' };

  /* One rounded capsule, shrunk by "inset" so that outlines stay inside the physical shape. */
  function capsule(g, [x1, y1, r1, x2, y2, r2], inset = 0) {
    const a = r1 - inset, b = r2 - inset, base = Math.atan2(y2 - y1, x2 - x1), open = Math.acos((r1 - r2) / Math.hypot(x2 - x1, y2 - y1));
    g.moveTo(x1 + a * Math.cos(base + open), y1 + a * Math.sin(base + open));
    g.arc(x1, y1, a, base + open, base - open + TAU); g.arc(x2, y2, b, base - open, base + open); g.closePath();
  }
  function part(g, pose, name, fill) {
    const p = pose[name], shapes = P.PARTS[name.replace(/[LR]$/, '')].shape;
    g.save(); g.translate(p.x, p.y); g.rotate(p.angle);
    g.fillStyle = INK; for (const c of shapes) { g.beginPath(); capsule(g, c); g.fill(); }
    g.fillStyle = fill; for (const c of shapes) { g.beginPath(); capsule(g, c, LINE); g.fill(); }
    g.restore();
  }
  /* The black and white quartered marker, fixed to its body part so that it turns with it. */
  function marker(g, pose, name, x, y, r) {
    const p = pose[name]; g.save(); g.translate(p.x, p.y); g.rotate(p.angle); g.translate(x * PX, y * PX); r *= PX;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = INK; g.fill();
    g.fillStyle = '#fff'; const q = r * 0.84;
    for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, q, a + Math.PI / 2, a + Math.PI); g.closePath(); g.fill(); }
    g.restore();
  }
  function arm(g, pose, s, c) {
    part(g, pose, 'hand' + s, c.dark); part(g, pose, 'foreArm' + s, c.skin); marker(g, pose, 'hand' + s, 0, 0, 13);
    part(g, pose, 'upperArm' + s, c.skin); marker(g, pose, 'foreArm' + s, 0, 0, 18); marker(g, pose, 'upperArm' + s, 0, 0, 21);
  }
  function leg(g, pose, s, c) {
    part(g, pose, 'foot' + s, c.dark); part(g, pose, 'toes' + s, c.toes); marker(g, pose, 'toes' + s, 0, 0, 12);
    part(g, pose, 'shin' + s, c.skin); marker(g, pose, 'foot' + s, 0, 0, 18);
    part(g, pose, 'thigh' + s, c.skin); marker(g, pose, 'shin' + s, 0, 0, 24);
  }
  function drawDummy(g, pose) { // furthest away first
    arm(g, pose, 'L', FAR);
    leg(g, pose, 'L', FAR);
    part(g, pose, 'pelvis', NEAR.dark);
    marker(g, pose, 'head', 0, 0, 16);
    part(g, pose, 'torso', NEAR.skin); part(g, pose, 'head', NEAR.skin); marker(g, pose, 'head', 11, 100, 26);
    marker(g, pose, 'torso', 0, 0, 20);
    leg(g, pose, 'R', NEAR); marker(g, pose, 'thighR', 0, 0, 26);
    arm(g, pose, 'R', NEAR);
  }
  function drawGhost(g, pose) {
    g.fillStyle = '#6d7484'; g.beginPath();
    for (const n in pose) {
      const p = pose[n], c = Math.cos(p.angle), s = Math.sin(p.angle);
      for (const q of P.PARTS[n.replace(/[LR]$/, '')].shape) capsule(g, [p.x + q[0] * c - q[1] * s, p.y + q[0] * s + q[1] * c, q[2], p.x + q[3] * c - q[4] * s, p.y + q[3] * s + q[4] * c, q[5]]);
    }
    g.fill();
  }
  /* Part-way between two moments, so that slow motion is smooth. Both ends are exact physics. */
  const between = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: a.angle + (b.angle - a.angle) * k });
  const placeOf = body => { const p = body.getPosition(); return { x: p.x, y: p.y, angle: body.getAngle() }; };
  function shown(now, before, k) { if (!before) return now; const o = {}; for (const n in now) o[n] = between(before[n], now[n], k); return o; }
  function drawProp(g, p, k) {
    const at = p.before ? between(p.before, placeOf(p.body), k) : placeOf(p.body), fill = p.colour === 'orange' ? ORANGE : '#fff', ring = CM.Props.outline(p);
    g.save(); g.translate(at.x, at.y); g.rotate(at.angle); g.lineJoin = 'round'; g.beginPath();
    if (ring) { ring.forEach(q => g.lineTo(q[0], q[1])); g.closePath(); } else g.arc(0, 0, p.r, 0, TAU);
    g.fillStyle = fill; g.fill(); g.clip(); g.strokeStyle = INK; g.lineWidth = LINE * 2; g.stroke(); // the outline stays inside the solid shape
    if (!ring) { g.lineWidth = LINE * 0.8; g.beginPath(); g.moveTo(-p.r, 0); g.lineTo(p.r, 0); g.stroke(); } // a seam, so you can see it roll
    g.restore();
  }
  /* The full size of something that is still growing. */
  /* A chequered post and strip. faint: only showing where it would go. */
  function drawFinish(g, x, faint) {
    const q = 0.06; g.save(); g.translate(x, 0); g.globalAlpha = faint ? 0.45 : 1;
    g.fillStyle = INK; g.fillRect(-0.012, 0, 0.024, 2);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : INK; g.fillRect(0.012 + i * q, 1.74 + j * q, q + 0.002, q + 0.002); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : INK; g.fillRect((i - 2) * q, -0.13 + j * q, q + 0.002, q + 0.002); }
    g.restore();
  }
  function drawPlan(g, p) {
    const ring = CM.Props.outline(p); g.save(); g.translate(p.x, p.y); g.setLineDash([0.035, 0.03]); g.lineWidth = 0.011; g.strokeStyle = '#4d525e'; g.beginPath();
    if (ring) { ring.forEach(q => g.lineTo(q[0], q[1])); g.closePath(); } else g.arc(0, 0, p.r, 0, TAU);
    g.fillStyle = p.colour === 'orange' ? 'rgba(238,131,83,.18)' : 'rgba(255,255,255,.45)'; g.fill(); g.stroke(); g.restore();
  }
  function drawArrow(g, [x1, y1, x2, y2]) {
    const a = Math.atan2(y2 - y1, x2 - x1), len = Math.hypot(x2 - x1, y2 - y1); if (len < 0.03) return;
    g.strokeStyle = g.fillStyle = '#c2410c'; g.lineWidth = 0.025; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - 0.05 * Math.cos(a), y2 - 0.05 * Math.sin(a)); g.stroke();
    g.beginPath(); g.moveTo(x2, y2); for (const d of [2.6, -2.6]) g.lineTo(x2 + 0.1 * Math.cos(a + d), y2 + 0.1 * Math.sin(a + d)); g.closePath(); g.fill();
  }

  /* The training harness: a cable from the ceiling to his back. Paler as it helps less. */
  function drawHarness(g, pose, help, top) {
    const t = pose.torso, x = t.x - 163 * PX * Math.sin(t.angle), y = t.y + 163 * PX * Math.cos(t.angle);
    g.save(); g.globalAlpha *= 0.35 + 0.65 * help; g.strokeStyle = ORANGE; g.lineWidth = 0.01 + 0.022 * help; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.12, top); g.stroke();
    g.fillStyle = ORANGE; g.beginPath(); g.arc(x, y, 0.035, 0, TAU); g.fill(); g.restore();
  }

  /* ---------- Canvas helper: sharp on every screen ---------- */
  function fit(canvas) {
    const d = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    return { g, w, h };
  }

  /* ---------- The lab ---------- */
  class Stage {
    constructor(canvas) { this.canvas = canvas; this.camX = 0.6; this.lanes = new Map(); }
    /* Where in the lab is this point of the screen? */
    toLab(px, py) { const v = this.view; return v ? [v.camX + (px - v.w / 2) / v.scale, (v.floor - py) / v.scale] : [0, 0]; }
    draw(scene) { const { g, w, h } = fit(this.canvas); this._scene(g, w, h, this, scene); }

    /* Several dummies side by side, each in his own window with his own camera. runners: [{ trial, title, note }] */
    drawLanes({ runners, dt, level }) {
      const { g, w, h } = fit(this.canvas), { cols, rows } = Stage.grid(runners.length, w), lw = w / cols, lh = h / rows;
      runners.forEach((r, i) => {
        if (!this.lanes.has(i)) this.lanes.set(i, { camX: 0.6 });
        g.save(); g.translate((i % cols) * lw, Math.floor(i / cols) * lh); g.beginPath(); g.rect(0, 0, lw, lh); g.clip();
        this._scene(g, lw, lh, this.lanes.get(i), { trials: [], star: r.trial, ghosts: false, dt, level, ahead: -0.2, floorShare: 0.16 });
        g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(0, 0, lw, lh);
        g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = INK;
        g.font = '700 16px ' + FONT; g.fillText(r.title, 12, 10);
        g.fillStyle = '#5d616b'; g.font = '500 13px ' + FONT; g.fillText(r.note, 12, 31, lw - 20);
        g.restore();
      });
    }
    /* Pens: everyone in a lane of his own, with a camera that never moves. */
    drawPens({ trials, packs, cols, dt, level, track, finish }) {
      const { g, w, h } = fit(this.canvas), rows = Math.ceil(trials.length / cols), lw = w / cols, lh = h / rows, floorPx = Math.min(30, lh * 0.2);
      trials.forEach((t, i) => {
        const cam = { camX: (track[0] + track[1]) / 2 }, base = Math.min((lh - floorPx) / 2.32, lw / 2.2);
        g.save(); g.translate((i % cols) * lw, Math.floor(i / cols) * lh); g.beginPath(); g.rect(0, 0, lw, lh); g.clip();
        this._scene(g, lw, lh, cam, { trials: packs ? packs[i] : [], star: t, ghosts: !!packs, dt, level, floorPx, track, line: { x: finish }, zoom: Math.min(1, lw / (track[1] - track[0]) / base) });
        g.restore();
      });
    }
    static grid(n, w) {
      const most = Math.max(2, Math.floor(w / 230)), rows = Math.ceil(n / Math.min(most, 5));
      return { rows, cols: Math.ceil(n / rows) };
    }

    _scene(g, w, h, cam, { trials, star: lead, ghosts, dt, level, ahead = 0.25, floorShare = 0.16, floorPx, blend = 1, arrow, hold, plans = [], line, zoom = 1, track }) {
      const floor = h - (floorPx ? Math.min(floorPx, h * 0.45) : Math.max(h * floorShare, floorShare > 0.1 && h > 380 ? 104 : 30)), base = Math.min(floor / 2.32, w / 2.2), scale = base * zoom;
      const pose = lead && shown(lead.body.pose(), lead.before, blend), half = w / 2 / scale;
      // If the whole track fits on the screen, the camera stands still. Otherwise it follows him.
      const middle = track && (track[0] + track[1]) / 2, still = track && 2 * half >= (track[1] - track[0]) * 0.99;
      const want = hold ? cam.camX : still ? middle : pose ? pose.pelvis.x + ahead : 0.6;
      cam.camX += (want - cam.camX) * (Math.abs(want - cam.camX) > 6 ? 1 : 1 - Math.exp(-dt * 6));
      const camX = cam.camX; cam.view = { camX, scale, floor, w, base };
      const sx = x => w / 2 + (x - camX) * scale, a = camX - w / 2 / scale, b = camX + w / 2 / scale, pts = level.ground;

      // wall and grid: the squares are a quarter of a metre and fixed to the lab, so any sliding would show
      g.fillStyle = WALL; g.fillRect(0, 0, w, h); g.strokeStyle = GRID; g.lineWidth = Math.max(1, scale * 0.007);
      g.beginPath();
      for (let k = Math.floor(a * 4); k <= b * 4; k++) { g.moveTo(sx(k / 4), 0); g.lineTo(sx(k / 4), h); }
      for (let k = 1; k * scale / 4 < h; k++) { g.moveTo(0, floor - k * scale / 4); g.lineTo(w, floor - k * scale / 4); }
      g.stroke();

      g.save(); g.translate(w / 2 - camX * scale, floor); g.scale(scale, -scale);
      g.beginPath(); g.moveTo(pts[0][0], -9); for (const p of pts) g.lineTo(p[0], p[1]); g.lineTo(pts[pts.length - 1][0], -9); g.closePath(); g.fillStyle = FLOOR; g.fill();
      if (ghosts) for (const t of trials) if (t !== lead && t.sense.hipX > a - 1 && t.sense.hipX < b + 1) { g.globalAlpha = t.done ? 0.07 : 0.17; drawGhost(g, t.body.pose()); }
      g.globalAlpha = 1;
      if (line) drawFinish(g, line.x, line.faint);
      for (const p of plans) drawPlan(g, p);
      if (lead && lead.props) for (const p of lead.props) drawProp(g, p, blend);
      if (lead) { if (lead.body.help > 0 && !lead.body.limp) drawHarness(g, pose, lead.body.help, floor / scale); drawDummy(g, pose); }
      // the floor line sits just below floor level, so shoes rest on top of it
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1] - 0.006) : g.moveTo(p[0], p[1] - 0.006))); g.strokeStyle = INK; g.lineWidth = 0.012; g.stroke();
      if (arrow) drawArrow(g, arrow);
      g.restore();

      g.font = '600 12px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#6a6f7b';
      const every = scale > 40 ? 1 : scale > 20 ? 2 : 5;
      for (let m = Math.ceil(a / every) * every; m <= b; m += every) { g.fillRect(sx(m) - 0.75, floor + 6, 1.5, 7); g.fillText(m + ' m', sx(m), floor + 16); }
    }
  }

  /* ---------- Live brain ---------- */
  const POS = '#c98a00', NEG = '#2b6fd6';
  function drawBrain(canvas, brain) {
    const { g, w, h } = fit(canvas), S = CM.BrainSpec;
    if (!brain) return;
    const xs = [Math.min(108, w * 0.29), w * 0.52, w - Math.min(82, w * 0.22)];
    const at = (l, i) => [xs[l], 8 + (h - 16) * (i + 0.5) / S.SIZES[l]];
    const colour = v => (v >= 0 ? POS : NEG);
    for (let l = 1; l < 3; l++) for (let j = 0; j < S.SIZES[l]; j++) {
      const row = brain.tables[l - 1][j], [x2, y2] = at(l, j);
      for (let i = 0; i < S.SIZES[l - 1]; i++) {
        const flow = row[i + 1] * brain.layers[l - 1][i], m = Math.min(1, Math.abs(flow) * 1.3);
        if (m < 0.04) continue;
        const [x1, y1] = at(l - 1, i);
        g.globalAlpha = 0.08 + m * 0.75; g.strokeStyle = colour(flow); g.lineWidth = 0.6 + m * 2.4;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
    }
    g.globalAlpha = 1; g.font = '600 11px ' + FONT; g.textBaseline = 'middle';
    for (let l = 0; l < 3; l++) for (let i = 0; i < S.SIZES[l]; i++) {
      const [x, y] = at(l, i), v = brain.layers[l][i], m = Math.min(1, Math.abs(v)), r = l === 0 ? 4 : 6;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#fff'; g.fill();
      g.globalAlpha = m; g.fillStyle = colour(v); g.fill(); g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = 1.3; g.stroke();
      g.fillStyle = '#414b63';
      if (l === 0) { g.textAlign = 'right'; g.fillText(S.INPUTS[i], x - 9, y); }
      if (l === 2) { g.textAlign = 'left'; g.fillText(S.OUTPUTS[i], x + 11, y); }
    }
  }

  /* ---------- Progress graph: distance per generation ---------- */
  const BEST = '#c2410c', AVG = '#2b6fd6';
  function drawGraph(canvas, history, hoverX) {
    const { g, w, h } = fit(canvas), box = { l: 34, r: w - 64, t: 12, b: h - 34 };
    g.font = '600 12px ' + FONT; g.fillStyle = '#58627a'; g.textBaseline = 'middle';
    if (!history.length) { g.textAlign = 'center'; g.fillText('The first dot appears when generation 1 has had its turn.', w / 2, h / 2, w - 20); return null; }
    const top = Math.max(1, ...history.map(p => p.best)), step = [0.5, 1, 2, 5, 10, 20, 50, 100].find(s => top / s <= 4) || 200, max = Math.ceil(top / step) * step;
    const first = history[0].generation, last = history[history.length - 1].generation, span = Math.max(1, last - first);
    const X = p => box.l + (box.r - box.l) * (p.generation - first) / span, Y = v => box.b - (box.b - box.t) * v / max;
    g.lineWidth = 1;
    for (let v = 0; v <= max + 1e-9; v += step) { g.strokeStyle = v ? '#dfe5ec' : '#9aa5b8'; g.beginPath(); g.moveTo(box.l, Y(v)); g.lineTo(box.r, Y(v)); g.stroke(); g.textAlign = 'right'; g.fillText(String(v), box.l - 7, Y(v)); }
    g.textAlign = 'left'; g.fillText(String(first), box.l, box.b + 12); g.textAlign = 'center'; g.fillText('generation', (box.l + box.r) / 2, box.b + 22);
    if (last > first) { g.textAlign = 'right'; g.fillText(String(last), box.r, box.b + 12); }
    const ends = {};
    for (const [key, colour] of [['average', AVG], ['best', BEST]]) {
      g.strokeStyle = g.fillStyle = colour; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      history.forEach(p => g.lineTo(X(p), Y(p[key]))); g.stroke();
      const e = history[history.length - 1]; ends[key] = Y(e[key]);
      g.beginPath(); g.arc(X(e), ends[key], 4, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.stroke();
    }
    let yb = ends.best, ya = ends.average; if (ya - yb < 15) { const m = (ya + yb) / 2; yb = m - 7.5; ya = m + 7.5; }
    g.textAlign = 'left'; g.fillStyle = '#1b2338'; g.fillText('best', box.r + 9, yb); g.fillText('average', box.r + 9, ya);
    if (hoverX == null) return null;
    const p = history.reduce((a, b) => (Math.abs(X(b) - hoverX) < Math.abs(X(a) - hoverX) ? b : a));
    g.strokeStyle = '#58627a'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(p), box.t); g.lineTo(X(p), box.b); g.stroke();
    for (const [k, c] of [['average', AVG], ['best', BEST]]) { g.beginPath(); g.arc(X(p), Y(p[k]), 4.5, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    return { point: p, x: X(p) };
  }

  CM.Drawing = { Stage, placeOf, drawBrain, drawGraph };
})(globalThis.CM);
