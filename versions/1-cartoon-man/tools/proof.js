// Trains him with no graphics at all and writes down what happened. Run with: node tools/proof.js
// Four separate beginners are trained side by side, each from different random brains.
const CM = require('./load.js'), fs = require('fs'), path = require('path');
const { fork } = require('child_process');
const GENERATIONS = 150, SEEDS = [101, 102, 103, 104], MILESTONES = [1, 10, 25, 50, 100, 150], EXAMS = 100;

function exam(genes) { // 100 starts he never saw in training
  const r = Array.from({ length: EXAMS }, (_, i) => new CM.Trial(genes, 900000 + i).run()), mean = f => r.reduce((a, x) => a + f(x), 0) / EXAMS;
  return { distance: mean(x => x.distance), steps: mean(x => x.steps), time: mean(x => x.time), fell: mean(x => (x.fell ? 100 : 0)), upright: mean(x => x.parts.posture * 100), smooth: mean(x => x.parts.smooth * 100) };
}
function worker(seed) {
  const t = new CM.Training(seed), exams = [];
  while (t.generation <= GENERATIONS) { const g = t.generation; t.runGeneration(); if (MILESTONES.includes(g)) exams.push(Object.assign({ generation: g }, exam(t.best.genes))); }
  // Comparison group: just as many brand new random brains, but no learning from one generation to the next.
  const lucky = new CM.Evolution(CM.BrainSpec.GENES, seed + 5000), starts = CM.randomiser(seed + 6000), control = [];
  for (let g = 1; g <= GENERATIONS; g++) {
    const s = Math.floor(starts() * 1e9), d = Array.from({ length: 50 }, () => new CM.Trial(lucky.noise(lucky.cfg.startNoise), s).run().distance);
    control.push({ generation: g, best: Math.max(...d), average: d.reduce((a, b) => a + b) / 50 });
  }
  process.send({ seed, history: t.history, exams, control, save: t.save() });
}
function cheats() { // hand-made "cheating" movements, fed straight to the scorer
  const run = f => { const s = new CM.Scoring.WalkScorer(); for (let i = 0; i < 600 && !s.finished; i++) s.update(Object.assign({ time: i / 30, hipHeight: 0.9, lean: 0, crashed: null, speeds: [0, 0, 0, 0, 0, 0] }, f(i / 30)), [0, 0, 0, 0, 0, 0], 1 / 30); return s.result(); };
  const foot = (x, down = true, height = 0) => ({ x, down, height });
  return {
    'Dive forward (body flies 2 m, feet left behind)': run(t => ({ hipX: t * 4, lean: -t * 2, feet: [foot(0.1), foot(0)] })),
    'Shuffle (feet slide, never lift)': run(t => ({ hipX: t, feet: [foot(t + 0.1), foot(t - 0.1)] })),
    'Hop on one leg (feet never take turns)': run(t => ({ hipX: t, feet: [foot(t + 0.2, t % 0.5 > 0.25, 0.1), foot(t - 0.2, false, 0.3)] })),
    'Genuine walk at the same speed': run(t => { const k = Math.floor(t / 0.5), u = (t % 0.5) / 0.5, sw = { x: k * 0.5 - 0.25 + u, down: u < 0.05, height: 0.1 }, st = foot(k * 0.5 + 0.25); return { hipX: t, feet: k % 2 ? [sw, st] : [st, sw] }; }),
  };
}

function chart(runs) {
  const W = 860, H = 430, l = 60, r = W - 170, t = 70, b = H - 55, max = Math.ceil(Math.max(...runs.flatMap(x => x.history.map(p => p.best))) / 5) * 5;
  const X = g => l + (r - l) * (g - 1) / (GENERATIONS - 1), Y = v => b - (b - t) * v / max, avg = (k, g) => runs.reduce((a, x) => a + x[k][g].average, 0) / runs.length;
  const line = (f, c, w, o = 1) => `<polyline fill="none" stroke="${c}" stroke-width="${w}" opacity="${o}" stroke-linejoin="round" points="${Array.from({ length: GENERATIONS }, (_, g) => X(g + 1).toFixed(1) + ',' + Y(f(g)).toFixed(1)).join(' ')}"/>`;
  const best = g => runs.reduce((a, x) => a + x.history[g].best, 0) / runs.length, luck = g => runs.reduce((a, x) => a + x.control[g].best, 0) / runs.length;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Trebuchet MS, Arial, sans-serif" font-size="14" fill="#58627a"><rect width="${W}" height="${H}" fill="#fbfdfc"/><text x="${l}" y="30" font-size="19" font-weight="700" fill="#1b2338">Metres walked in each generation</text><text x="${l}" y="51">Bold: average of four separate training runs. Faint: best man in each run.</text>`;
  for (let v = 0; v <= max; v += 5) s += `<line x1="${l}" x2="${r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v ? '#dfe5ec' : '#9aa5b8'}"/><text x="${l - 9}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`;
  for (const g of [1, 25, 50, 75, 100, 125, 150]) s += `<text x="${X(g)}" y="${b + 20}" text-anchor="middle">${g}</text>`;
  s += `<text x="${(l + r) / 2}" y="${b + 42}" text-anchor="middle">generation</text>`;
  for (const x of runs) s += line(g => x.history[g].best, '#c2410c', 1, 0.3);
  s += line(best, '#c2410c', 3) + line(g => avg('history', g), '#2b6fd6', 3) + line(luck, '#58627a', 3);
  const e = GENERATIONS - 1; for (const [v, c, n] of [[best(e), '#c2410c', 'best man'], [avg('history', e), '#2b6fd6', 'average man'], [luck(e), '#58627a', 'best without learning']]) s += `<circle cx="${r}" cy="${Y(v)}" r="5" fill="${c}"/><text x="${r + 12}" y="${Y(v) + 5}" fill="#1b2338">${n}</text>`;
  return s + '</svg>';
}

async function main() {
  const began = Date.now();
  const runs = await Promise.all(SEEDS.map(s => new Promise((ok, no) => { let got; const c = fork(__filename, ['run', String(s)]); c.on('message', m => { got = m; }); c.on('exit', code => (got ? ok(got) : no(new Error('run ' + s + ' stopped with code ' + code)))); })));
  const f = (n, d = 1) => n.toFixed(d), mean = (g, k) => runs.reduce((a, x) => a + x.exams.find(e => e.generation === g)[k], 0) / runs.length;
  let md = `# Proof that he learns\n\nMade by \`node tools/proof.js\`, using the same physics, brain, scoring and training files as the game, with no graphics.\n\n![Progress chart](progress.svg)\n\n## Exam: the best brain so far, on ${EXAMS} new starts it never trained on (average of four runs)\n\n| After generation | Distance | Proper steps | Time before stopping (15 s max) | Fell over | Upright | Smoothness |\n|---|---|---|---|---|---|---|\n`;
  for (const g of MILESTONES) md += `| ${g} | ${f(mean(g, 'distance'))} m | ${f(mean(g, 'steps'))} | ${f(mean(g, 'time'))} s | ${f(mean(g, 'fell'), 0)}% | ${f(mean(g, 'upright'), 0)}% | ${f(mean(g, 'smooth'), 0)}% |\n`;
  md += `\n## Each run separately (exam distance)\n\n| Run | ${MILESTONES.map(g => 'Gen ' + g).join(' | ')} | Falls at gen ${GENERATIONS} | Best luck without learning |\n|---|${MILESTONES.map(() => '---|').join('')}---|---|\n`;
  for (const x of runs) md += `| ${x.seed} | ${x.exams.map(e => f(e.distance) + ' m').join(' | ')} | ${f(x.exams[x.exams.length - 1].fell, 0)}% | ${f(Math.max(...x.control.map(c => c.best)))} m |\n`;
  md += `\n"Best luck without learning" is the furthest any of ${(GENERATIONS * 50).toLocaleString('en-GB')} random brains got when nothing was passed on.\n\n## Does cheating pay?\n\n| Movement fed to the scorer | Score | Distance counted |\n|---|---|---|\n`;
  for (const [n, r] of Object.entries(cheats())) md += `| ${n} | ${f(r.score)} | ${f(r.distance)} m |\n`;
  const dir = path.join(__dirname, '..', 'proof');
  fs.writeFileSync(path.join(dir, 'RESULTS.md'), md); fs.writeFileSync(path.join(dir, 'progress.svg'), chart(runs));
  fs.writeFileSync(path.join(dir, 'raw-results.json'), JSON.stringify(runs.map(({ seed, history, exams, control }) => ({ seed, history, exams, control }))));
  const last = x => x.exams[x.exams.length - 1], pick = runs.reduce((a, x) => (last(x).distance * (1 - last(x).fell / 100) > last(a).distance * (1 - last(a).fell / 100) ? x : a));
  fs.writeFileSync(path.join(dir, '..', 'trained-brain.json'), JSON.stringify(Object.assign({ kind: 'cartoon-man-brain', version: 1 }, pick.save)));
  console.log(md, `\ntrained-brain.json comes from run ${pick.seed}. Took ${Math.round((Date.now() - began) / 1000)} s.`);
}
if (process.argv[2] === 'run') worker(Number(process.argv[3])); else main();
