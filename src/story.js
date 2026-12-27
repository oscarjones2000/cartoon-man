/* STORY — which generations to remember, and how to describe him in plain English. Words and numbers only. */
(function (CM) {
  'use strict';
  /* Milestones: 1, 10, 25, 50, 100, 250, 500, 1000, 2500 and so on for ever. */
  function isMilestone(n) {
    if (n === 1) return true;
    while (n >= 100 && n % 10 === 0) n /= 10;
    return n === 10 || n === 25 || n === 50;
  }

  const ENDINGS = {
    backwards: ['falls backwards', 'fell backwards'], forwards: ['falls flat on his face', 'fell on his face'],
    buckled: ['crumples in a heap', 'crumpled in a heap'], stuck: ['gets stuck', 'got stuck'], finished: ['is still going at the bell', 'still going at the bell'],
  };
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const steps = n => (WORDS[n] || n) + (n === 1 ? ' step' : ' steps');

  /* Boil several test runs down to what he can typically do: the middle result, and the commonest ending. */
  function abilityFrom(runs) {
    const middle = k => runs.map(r => r[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)], count = {};
    for (const r of runs) count[r.ending] = (count[r.ending] || 0) + 1;
    const ending = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    return { steps: middle('steps'), distance: middle('distance'), ending, times: count[ending], runs: runs.length };
  }

  function describe(generation, a, help) {
    const start = `Gen ${generation}: ` + (help > 0 ? `learning on the harness (${Math.max(1, Math.round(help * 100))}% support). Without it, he ` : ''), harness = help > 0;
    if (!a) return `Gen ${generation}: fifty random brains having a go, steadied by the harness`;
    const usually = a.times === a.runs ? '' : a.times * 2 > a.runs ? 'usually ' : 'often ', ends = usually + ENDINGS[a.ending][0], far = a.distance.toFixed(0) + ' metres';
    if (a.ending === 'finished') return start + `${usually}walks for his whole turn without falling, about ${far} in ${steps(a.steps)}`;
    if (a.steps === 0) return start + `can't manage a single step yet, and ${ends}`;
    if (a.distance >= 5) return start + `can walk about ${far} in ${steps(a.steps)}, then ${ends}`;
    return start + `can manage ${steps(a.steps)}, then ${ends}`;
  }

  const LESSONS = {
    shove: { name: 'Being shoved', done: 'At least half the crowd now stays up through your shoves' }, ramp: { name: 'Walking over ramps', done: 'At least half the crowd now gets over your ramps' },
    box: { name: 'Boxes in his way', done: 'At least half the crowd now gets past your boxes' }, ball: { name: 'Balls underfoot', done: 'At least half the crowd now copes with your balls' },
  };
  /* Things worth shouting about the first time they happen. */
  const FIRSTS = [
    ['step1', r => r.steps >= 1, 'First step'], ['step3', r => r.steps >= 3, 'First three steps in a row'], ['step6', r => r.steps >= 6, 'First six steps in a row'],
    ['m2', r => r.distance >= 2, 'First 2 metres'], ['m5', r => r.distance >= 5, 'First 5 metres'], ['m10', r => r.distance >= 10, 'First 10 metres'], ['m15', r => r.distance >= 15, 'First 15 metres'],
    ['whole', r => r.ending === 'finished' && r.steps >= 5, 'First to walk for a whole turn without falling'],
  ];
  function discoveries(seen, generation, results, help, tested) {
    const out = [], kind = help > 0 ? 'held ' : 'free ';
    for (const [key, test, text] of FIRSTS) {
      const i = results.findIndex(test); if (i < 0 || seen[kind + key]) continue;
      seen[kind + key] = true; out.push({ generation, key: kind + key, text: text + (help > 0 ? ', on the harness' : ' with no harness') + (tested ? '' : ` (No. ${i + 1})`) });
    }
    return out;
  }
  function loosened(seen, generation, help) {
    for (const [key, below, text] of [['gone', 1e-9, 'Harness taken away completely'], ['quarter', 0.25, 'Harness down to a quarter'], ['half', 0.5, 'Harness down to half'], ['loose', 1, 'Harness starts to loosen']]) {
      if (help >= below || seen[key]) continue;
      seen[key] = true; return [{ generation, key, text }];
    }
    return [];
  }

  CM.Story = { LESSONS, discoveries, loosened, isMilestone, abilityFrom, describe, ENDINGS };
})(globalThis.CM);
