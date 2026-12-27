/* DRAWING — turns numbers into pictures. It only ever reads; nothing here can help him walk. */
(function (CM) {
  'use strict';
  const INK = '#1b2338', SKIN = '#ffc79a', TAU = Math.PI * 2;

  /* ---------- Faces ---------- */
  function moodOf(t) {
    const s = t.sense, r = t.scorer;
    if (r.fell) return 'dizzy';
    if (r.finished) return r.steps > 4 ? 'triumph' : 'baffled';
    if (Math.abs(s.lean) > 0.5 || Math.abs(s.leanSpeed) > 3.2) return 'panic';
    if (r.steps >= 12) return 'triumph';
    if (r.steps >= 4) return 'happy';
    if (s.time > 1.2 && s.time - r.progressAt > 1.2) return 'baffled';
    return 'effort';
  }

  function drawFace(g, mood, time) { // unit circle head, y up is negative (canvas), nose to the right
    const ell = (x, y, rx, ry, fill, line = 0.06) => {
      g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill();
      if (line) { g.lineWidth = line; g.stroke(); }
    };
    const curve = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
    g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round';
    // hair: three hopeless strands
    curve(0.07, -0.25, -0.98, -0.5, -1.35, -0.8, -1.25); curve(0.07, -0.12, -1, -0.15, -1.5, -0.45, -1.6); curve(0.07, 0.02, -1, 0.2, -1.35, 0.05, -1.55);
    ell(0, 0, 0.96, 1, SKIN, 0.09);
    ell(-0.42, 0.12, 0.17, 0.22, SKIN); curve(0.05, -0.46, 0.04, -0.34, 0.12, -0.44, 0.22);

    const E = { effort: [0.27, 0.22], happy: [0.28, 0.24], triumph: [0.3, 0.27], panic: [0.36, 0.33], baffled: [0.33, 0.2], dizzy: [0.3, 0.27] }[mood];
    const eyes = [[0.18, -0.22, E[0]], [0.68, -0.27, E[1]]];
    if (mood === 'happy' || mood === 'triumph') { g.globalAlpha *= 0.55; ell(0.02, 0.26, 0.17, 0.11, '#ff7f6b', 0); g.globalAlpha /= 0.55; }
    for (const [i, [x, y, r]] of eyes.entries()) {
      ell(x, y, r, r * 1.12, '#fff');
      if (mood === 'dizzy') {
        g.lineWidth = 0.055; g.beginPath();
        for (let a = 0; a < 14; a += 0.4) { const q = r * 0.85 * a / 14, b = a + time * 5 * (i ? -1 : 1); g.lineTo(x + q * Math.cos(b), y + q * Math.sin(b)); }
        g.stroke();
      } else {
        const p = { effort: [0.3, 0.35, 0.42], happy: [0.3, 0, 0.45], triumph: [0.1, -0.3, 0.5], panic: [0.2, 0.1, 0.2], baffled: [i ? 0.5 : -0.5, i ? 0.2 : -0.3, 0.36] }[mood];
        ell(x + p[0] * r, y + p[1] * r, r * p[2], r * p[2], INK, 0);
        ell(x + p[0] * r - r * 0.1, y + p[1] * r - r * 0.14, r * 0.1, r * 0.1, '#fff', 0);
      }
    }
    const brow = { effort: [-0.5, -0.42, -0.6, -0.68], happy: [-0.68, -0.72, -0.72, -0.66], triumph: [-0.76, -0.84, -0.84, -0.74], panic: [-0.7, -0.92, -0.92, -0.7], baffled: [-0.5, -0.56, -0.92, -0.78], dizzy: [-0.62, -0.7, -0.6, -0.74] }[mood];
    curve(0.1, -0.06, brow[0], 0.16, brow[1] - 0.08, 0.38, brow[1]); curve(0.1, 0.52, brow[2], 0.7, brow[2] - 0.08, 0.88, brow[3]);

    // mouth
    const mouth = (path, fill) => { g.beginPath(); path(); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 0.06; g.stroke(); };
    const tooth = (x, y) => { g.fillStyle = '#fff'; g.lineWidth = 0.04; g.beginPath(); g.rect(x, y, 0.12, 0.15); g.fill(); g.stroke(); };
    if (mood === 'happy' || mood === 'triumph') {
      const d = mood === 'triumph' ? 0.5 : 0.3;
      mouth(() => { g.moveTo(0.02, 0.4); g.quadraticCurveTo(0.4, 0.5, 0.78, 0.34); g.quadraticCurveTo(0.6, 0.5 + d, 0.32, 0.5 + d * 0.8); g.quadraticCurveTo(0.08, 0.6, 0.02, 0.4); }, '#7c1f35');
      tooth(0.34, 0.44); tooth(0.47, 0.43);
    } else if (mood === 'panic') {
      mouth(() => g.ellipse(0.42, 0.6, 0.2, 0.25 + 0.03 * Math.sin(time * 40), 0, 0, TAU), '#7c1f35');
    } else if (mood === 'dizzy') {
      g.lineWidth = 0.08; g.beginPath(); g.moveTo(0.06, 0.55);
      for (let i = 1; i < 7; i++) g.lineTo(0.06 + i * 0.1, 0.55 + (i % 2 ? -0.07 : 0.07)); g.stroke();
      mouth(() => { g.moveTo(0.42, 0.55); g.quadraticCurveTo(0.42, 0.95, 0.56, 0.93); g.quadraticCurveTo(0.7, 0.9, 0.64, 0.52); }, '#ff7f8e');
    } else if (mood === 'baffled') { curve(0.08, 0.16, 0.62, 0.4, 0.46, 0.66, 0.58); tooth(0.38, 0.53); }
    else { // effort: tongue poking out in concentration
      curve(0.08, 0.1, 0.5, 0.35, 0.62, 0.68, 0.46);
      mouth(() => { g.moveTo(0.46, 0.55); g.quadraticCurveTo(0.6, 0.82, 0.72, 0.66); g.quadraticCurveTo(0.74, 0.54, 0.64, 0.49); }, '#ff7f8e');
    }
    ell(0.58, 0.14, 0.3, 0.22, '#ff9f7d', 0.07); // the nose
    if (mood === 'panic') for (const [x, y] of [[-0.75, -0.75], [-0.95, -0.4]]) ell(x, y - 0.1 * Math.sin(time * 14 + x), 0.07, 0.12, '#8fd6ff', 0.04);
    if (mood === 'dizzy') for (let i = 0; i < 3; i++) {
      const a = time * 4 + i * TAU / 3; star(g, Math.cos(a) * 1.15, -1.15 + Math.sin(a) * 0.25, 0.17);
    }
  }
  function star(g, x, y, r) {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, q = i % 2 ? r * 0.45 : r; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
    g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = 0.05; g.stroke();
  }

  /* ---------- The man. Canvas is already scaled to metres, y pointing up. ---------- */
  function noodle(g, a, mid, b, width, colour) { // a bendy limb passing through its joint
    const c = { x: 2 * mid.x - (a.x + b.x) / 2, y: 2 * mid.y - (a.y + b.y) / 2 };
    g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(c.x, c.y, b.x, b.y);
    g.lineCap = 'round';
    g.strokeStyle = INK; g.lineWidth = width + 0.04; g.stroke();
    g.strokeStyle = colour; g.lineWidth = width; g.stroke();
  }
  function shoe(g, f, colour) {
    g.save(); g.translate(f.x, f.y); g.rotate(f.angle);
    g.beginPath(); g.moveTo(-0.17, -0.045); g.lineTo(0.15, -0.045); g.quadraticCurveTo(0.21, -0.03, 0.18, 0.04);
    g.quadraticCurveTo(0.12, 0.1, 0.02, 0.075); g.quadraticCurveTo(-0.03, 0.14, -0.13, 0.12); g.quadraticCurveTo(-0.2, 0.05, -0.17, -0.045); g.closePath();
    g.fillStyle = colour; g.fill(); g.lineWidth = 0.022; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
    g.beginPath(); g.moveTo(-0.17, -0.022); g.lineTo(0.18, -0.022); g.strokeStyle = '#fff'; g.lineWidth = 0.02; g.stroke();
    g.restore();
  }
  function hand(g, p) { g.beginPath(); g.arc(p.x, p.y, 0.065, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 0.02; g.strokeStyle = INK; g.stroke(); }

  function drawMan(g, trial, time) {
    const p = trial.body.pose(), L = p.left, R = p.right;
    noodle(g, L.shoulder, L.elbow, L.hand, 0.06, '#e5a679'); hand(g, L.hand);
    noodle(g, L.hip, L.knee, L.ankle, 0.08, '#e5a679'); shoe(g, L.foot, '#d9481c');
    // body: stripy vest and small optimistic shorts
    g.save(); g.translate(p.hip.x, p.hip.y); g.rotate(p.torsoAngle);
    const torso = () => { g.beginPath(); g.moveTo(-0.1, 0.5); g.quadraticCurveTo(-0.17, 0.25, -0.17, 0); g.quadraticCurveTo(0, -0.12, 0.18, 0); g.quadraticCurveTo(0.27, 0.15, 0.1, 0.5); g.closePath(); };
    torso(); g.fillStyle = '#fff'; g.fill(); g.save(); g.clip();
    g.fillStyle = '#e8364f'; for (let y = 0.14; y < 0.5; y += 0.11) g.fillRect(-0.3, y, 0.6, 0.055);
    g.fillStyle = '#2b57c9'; g.fillRect(-0.3, -0.15, 0.6, 0.23); g.restore();
    torso(); g.lineWidth = 0.025; g.strokeStyle = INK; g.stroke(); g.restore();
    noodle(g, R.hip, R.knee, R.ankle, 0.08, SKIN); shoe(g, R.foot, '#ff7a2f');
    noodle(g, R.shoulder, R.elbow, R.hand, 0.06, SKIN); hand(g, R.hand);
    g.save(); g.translate(p.head.x, p.head.y); g.rotate(p.head.angle); g.scale(p.head.r, -p.head.r);
    drawFace(g, moodOf(trial), time); g.restore();
  }

  function drawGhost(g, trial) { // the other 49, kept simple so the leader stands out
    const p = trial.body.pose();
    g.strokeStyle = g.fillStyle = '#35507a'; g.lineCap = g.lineJoin = 'round';
    for (const s of [p.left, p.right]) {
      g.lineWidth = 0.07; g.beginPath(); g.moveTo(s.hip.x, s.hip.y); g.lineTo(s.knee.x, s.knee.y); g.lineTo(s.ankle.x, s.ankle.y); g.lineTo(s.foot.x + 0.1 * Math.cos(s.foot.angle), s.foot.y + 0.1 * Math.sin(s.foot.angle)); g.stroke();
      g.lineWidth = 0.05; g.beginPath(); g.moveTo(s.shoulder.x, s.shoulder.y); g.lineTo(s.elbow.x, s.elbow.y); g.lineTo(s.hand.x, s.hand.y); g.stroke();
    }
    g.lineWidth = 0.22; g.beginPath(); g.moveTo(p.hip.x, p.hip.y); g.lineTo(p.neck.x, p.neck.y); g.stroke();
    g.beginPath(); g.arc(p.head.x, p.head.y, p.head.r, 0, TAU); g.fill();
  }

  /* ---------- Canvas helper: sharp on every screen ---------- */
  function fit(canvas) {
    const d = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    return { g, w, h };
  }

  /* ---------- The stage ---------- */
  class Stage {
    constructor(canvas) { this.canvas = canvas; this.camX = 0.6; this.lanes = new Map(); }
    draw(scene) {
      const { g, w, h } = fit(this.canvas);
      this._scene(g, w, h, this, scene);
    }

    /* Several men side by side, each in his own window with his own camera. runners: [{ trial, title, note }] */
    drawLanes({ runners, dt, time, level }) {
      const { g, w, h } = fit(this.canvas), { cols, rows } = Stage.grid(runners.length, w), lw = w / cols, lh = h / rows;
      runners.forEach((r, i) => {
        if (!this.lanes.has(i)) this.lanes.set(i, { camX: 0.6 });
        g.save(); g.translate((i % cols) * lw, Math.floor(i / cols) * lh); g.beginPath(); g.rect(0, 0, lw, lh); g.clip();
        this._scene(g, lw, lh, this.lanes.get(i), { trials: [], star: r.trial, record: 0, ghosts: false, dt, time, level, ahead: -0.35 });
        g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(0, 0, lw, lh);
        g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = INK;
        g.font = '800 16px ' + FONT; g.fillText(r.title, 10, 9);
        g.font = '700 13px ' + FONT; g.fillText(r.note, 10, 29, lw - 18);
        g.restore();
      });
    }
    static grid(n, w) {
      const most = Math.max(2, Math.floor(w / 230)), rows = Math.ceil(n / Math.min(most, 5));
      return { rows, cols: Math.ceil(n / rows) };
    }

    _scene(g, w, h, cam, { trials, star: lead, record, ghosts, dt, time, level, ahead = 0.4 }) {
      const scale = Math.min(h / 2.75, w / 3.4), floor = h - Math.max(46, h * 0.17);
      const want = lead ? lead.sense.hipX + ahead : 0.6;
      cam.camX += (want - cam.camX) * (Math.abs(want - cam.camX) > 6 ? 1 : 1 - Math.exp(-dt * 6));
      const camX = cam.camX, sx = x => w / 2 + (x - camX) * scale;

      const sky = g.createLinearGradient(0, 0, 0, floor); sky.addColorStop(0, '#7cc8f2'); sky.addColorStop(1, '#d9f1f7');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      this._scroll(w, 0.08, 460, (x, i) => { g.fillStyle = '#fff'; const y = h * (0.14 + 0.1 * (Math.abs(i) % 3)); g.beginPath(); g.arc(x, y, 20, 0, TAU); g.arc(x + 26, y - 9, 26, 0, TAU); g.arc(x + 56, y, 19, 0, TAU); g.rect(x, y, 56, 19); g.fill(); }, scale, camX);
      this._scroll(w, 0.2, 520, x => { g.fillStyle = '#a5dba0'; g.beginPath(); g.ellipse(x, floor + 30, 330, h * 0.3, 0, Math.PI, TAU); g.fill(); }, scale, camX);
      this._scroll(w, 0.45, 390, (x, i) => {
        g.fillStyle = '#6fbf7b'; g.beginPath(); g.ellipse(x, floor + 20, 230, h * 0.15, 0, Math.PI, TAU); g.fill();
        if (i % 2 === 0) { const y = floor - h * 0.1; g.fillStyle = '#8a5a3c'; g.fillRect(x - 4, y - 14, 8, 34); g.fillStyle = '#3f9c62'; g.beginPath(); g.arc(x, y - 34, 26, 0, TAU); g.fill(); }
      }, scale, camX);

      // ground follows the level's own shape
      const pts = level.ground;
      g.beginPath(); g.moveTo(sx(pts[0][0]), h + 5); for (const p of pts) g.lineTo(sx(p[0]), floor - p[1] * scale); g.lineTo(sx(pts[pts.length - 1][0]), h + 5); g.closePath();
      g.fillStyle = '#d8693f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
      const a = Math.floor(camX - w / 2 / scale) - 1, b = Math.ceil(camX + w / 2 / scale) + 1;
      g.textAlign = 'center'; g.textBaseline = 'top'; g.font = '700 14px ' + FONT;
      for (let m = a; m <= b; m++) {
        const y = floor - CM.Physics.groundHeight(pts, m) * scale;
        g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(sx(m) - 1.5, y + 3, 3, m % 5 ? 8 : 15);
        if (m >= 0) { g.fillStyle = '#fff'; g.fillText(m === 0 ? 'START' : m + ' m', sx(m), y + 19); }
      }
      if (record > 0.05) { // flag at the record distance
        const x = sx(record), y = floor - CM.Physics.groundHeight(pts, record) * scale;
        g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 0.95 * scale); g.stroke();
        g.fillStyle = '#ffd23f'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y - 0.95 * scale); g.lineTo(x + 66, y - 0.95 * scale + 15); g.lineTo(x, y - 0.95 * scale + 30); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = INK; g.font = '800 12px ' + FONT; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('BEST', x + 7, y - 0.95 * scale + 15.5);
      }

      g.save(); g.translate(w / 2 - camX * scale, floor); g.scale(scale, -scale);
      if (ghosts) {
        for (const t of trials) if (t !== lead) { const x = t.sense.hipX; if (x > a - 1 && x < b + 1) { g.globalAlpha = t.done ? 0.03 : 0.075; drawGhost(g, t); } }
        g.globalAlpha = 1;
      }
      if (lead) drawMan(g, lead, time);
      g.restore();
    }
    _scroll(w, speed, gap, paint, scale, camX) {
      const off = camX * scale * speed;
      for (let i = Math.floor((off - 350) / gap); i * gap - off < w + 350; i++) paint(i * gap - off, i);
    }
  }

  /* ---------- Live brain ---------- */
  const POS = '#e07b00', NEG = '#2b6fd6', FONT = 'ui-rounded, "Arial Rounded MT Bold", "Hiragino Maru Gothic ProN", "Trebuchet MS", system-ui, sans-serif';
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

  CM.Drawing = { Stage, drawBrain, drawGraph, drawFace, moodOf };
})(globalThis.CM);
