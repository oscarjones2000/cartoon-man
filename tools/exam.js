// Tests saved brains with NO harness, on starts they never trained on. Run with: node tools/exam.js brains/some-brain.json
const CM = require('./load.js'), fs = require('fs');
const RUNS = 100, FIRST = 7000000;
function exam(genes, runs = RUNS) {
  const all = Array.from({ length: runs }, (_, i) => { // help = 0: no cable, no steadying, no pulling
    const t = new CM.Trial(genes, FIRST + i, CM.CHALLENGES.walk, 0); let loose = 0, gap = 0, n = 0;
    while (!t.done) { t.step(); loose = Math.max(loose, t.body.looseness()); }
    if (t.body.help !== 0) throw new Error('harness was on');
    return Object.assign(t.scorer.result(), { loose });
  });
  const m = f => all.reduce((a, r) => a + f(r), 0) / runs, pc = f => Math.round(m(f) * 100);
  return {
    'Fell over (%)': pc(r => (r.fell ? 1 : 0)), 'Finished all 12 seconds (%)': pc(r => (r.ending === 'finished' ? 1 : 0)), 'Distance (m)': +m(r => r.distance).toFixed(1), 'Steps': +m(r => r.steps).toFixed(1),
    'Knees bend (%)': pc(r => r.style.bendsKnee), 'Heel first (%)': pc(r => r.style.heelFirst), 'Toe push-off (%)': pc(r => r.style.toePush), 'Arms opposite (%)': pc(r => r.style.armsOpposite),
    'Both feet off the floor (% of time)': pc(r => (1 / r.parts.grounded - 1) / CM.Scoring.RULES.keep.flight), 'Foot skid (cm per second)': +(m(r => r.slid / r.time) * 100).toFixed(1),
    'Upright (%)': pc(r => r.parts.posture), 'Loosest joint gap (mm)': +(Math.max(...all.map(r => r.loose)) * 1000).toFixed(1), 'Score': +m(r => r.score).toFixed(1),
  };
}
module.exports = { exam };
if (require.main === module) for (const f of process.argv.slice(2)) { const d = JSON.parse(fs.readFileSync(f)); console.log(f, 'generation', d.generation); console.table(exam(d.genes)); }
