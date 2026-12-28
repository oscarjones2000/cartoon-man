/* PICK — the breeding rules for "Pick the winners". You choose the parents; nothing here helps you choose, or nudges the result.
   The dummy could walk once. A knock on the head (random changes to his brain) has left him able to stagger a step or two. */
(function (CM) {
  'use strict';
  const FLAG = 4, SEED = 1, KNOCK = 0.12, MISTAKE = 0.05, LANES = 8, course = { finish: FLAG, items: [], shove: null };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  const nudge = (genes, by) => Float64Array.from(genes, g => g + by * gauss());
  const mistakes = genes => nudge(genes, MISTAKE * (Math.random() < 0.5 ? 0.5 : 1.3)); // some small, some bigger
  // Everyone starts from exactly the same stance every round, so a copy does exactly what his parent did.
  const job = genes => ({ genes, seed: SEED, help: 0, coach: CM.Scoring.COACH, world: CM.Physics.WORLD, keep: {}, lesson: course });
  const trial = genes => new CM.Trial(genes, SEED, CM.CHALLENGES.walk, 0, false, CM.Scoring.COACH, CM.Physics.WORLD, course, {});
  function knocked(before) { // a different knock every game, but always one that leaves him staggering
    let last; for (let i = 0; i < 80; i++) { last = nudge(before, KNOCK); const d = trial(last).run().distance; if (d > 0.5 && d < 1.5) break; } return last;
  }
  const first = genes => [{ genes, from: 'The original' }, ...Array.from({ length: LANES - 1 }, () => ({ genes: mistakes(genes), from: 'Original + mistakes' }))];
  /* The first eight. If one of them happens to reach the flag at once there is nothing to do, so another knock is drawn. */
  function opening(before) {
    let eight; for (let i = 0; i < 6; i++) { eight = first(knocked(before)); if (!eight.some(q => trial(q.genes).run().crossed)) break; } return eight;
  }
  /* parents: [{ genes, no }], one to three of them. Each is copied exactly once; the rest are copies with mistakes, or mixtures of two. */
  function breed(parents) {
    const next = parents.map(p => ({ genes: p.genes, from: `Exact copy of ${p.no}` }));
    for (let i = 0; next.length < LANES; i++) {
      const a = parents[i % parents.length], b = parents[(i + 1) % parents.length];
      if (parents.length > 1 && i >= LANES - parents.length - 2) next.push({ genes: mistakes(a.genes.map((g, k) => (Math.random() < 0.5 ? g : b.genes[k]))), from: `Mix of ${a.no} and ${b.no}` });
      else next.push({ genes: mistakes(a.genes), from: `${a.no} + mistakes` });
    }
    return next;
  }
  CM.Pick = { FLAG, LANES, opening, breed, trial, job };
})(globalThis.CM);
