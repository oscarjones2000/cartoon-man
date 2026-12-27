// Checks the body: joints stay within human-like limits, parts stay joined, shoes rest on the floor, drawing = physics.
const CM = require('./load.js'), P = CM.Physics, deg = r => Math.round(r * 180 / Math.PI);
const brain = JSON.parse(require('fs').readFileSync(process.argv[2] || 'brains/walker-1.json')).genes;
const seen = {}; let over = 0, sink = 0;
const watch = (t, name) => { for (const l of P.LINKS) { const a = t.joints[l.name].getJointAngle(), k = seen[l.kind] = seen[l.kind] || { walk: [9, -9], any: [9, -9] }; for (const w of [name, 'any']) { k[w][0] = Math.min(k[w][0], a); k[w][1] = Math.max(k[w][1], a); } over = Math.max(over, l.lo - a, a - l.hi); } };
for (let s = 0; s < 10; s++) { // walking
  const t = new CM.Trial(brain, 5e6 + s, CM.CHALLENGES.walk, 0);
  while (!t.done) { t.step(); watch(t.body, 'walk'); for (const f of ['footL', 'footR', 'toesL', 'toesR']) sink = Math.max(sink, -t.body.lowest(f)); }
}
for (let s = 0; s < 30; s++) { // hurled about, then left to crash
  const r = CM.randomiser(s), b = new P.Ragdoll({ rand: r, push: r() * 8 - 4 });
  for (let i = 0; i < 480; i++) { if (i % 15 === 0 && i < 200) b.command(P.MOTORS.map(() => r() * 2 - 1)); if (i === 200) b.goLimp(); b.step(); watch(b, 'any'); }
}
console.table(Object.fromEntries(Object.entries(P.JOINTS).map(([n, j]) => [n, { 'limit back': deg(j.lo), 'limit forward': deg(j.hi), 'used walking': seen[n].walk.map(deg).join(' to '), 'worst crash': seen[n].any.map(deg).join(' to '), 'driven by': j.motor ? 'brain' : 'spring' }])));
console.log('Furthest any joint was forced past its limit:', deg(over), 'degrees. Deepest a shoe sank into the floor while walking:', (sink * 1000).toFixed(0), 'mm.');
let kg = 0; for (const n in new P.Ragdoll().parts) kg += P.PARTS[n.replace(/[LR]$/, '')].kg; console.log('Weight', kg.toFixed(0), 'kg.');
// drawing = physics: every physical shape is the same capsule the drawing reads (flat sides sit under Box2D's own thin skin)
let worst = 0; const doll = new P.Ragdoll();
for (const n in doll.parts) { const got = []; for (let f = doll.parts[n].getFixtureList(); f; f = f.getNext()) if (f.getType() === 'circle') { const c = f.getShape().getCenter(); got.push([c.x, c.y, f.getShape().getRadius()]); }
  for (const c of P.PARTS[n.replace(/[LR]$/, '')].shape) for (const i of [0, 3]) worst = Math.max(worst, Math.min(...got.map(q => Math.hypot(q[0] - c[i], q[1] - c[i + 1]) + Math.abs(q[2] - c[i + 2])))); }
console.log('Biggest difference between drawn and physical shapes:', (worst * 1000).toFixed(3), 'mm.');
