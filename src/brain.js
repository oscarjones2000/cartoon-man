/* BRAIN — a small neural network. Numbers in (what he feels), numbers out (what his muscles should do).
   It contains no walking instructions, no rhythm and no clock: only weights, which start as random noise. */
(function (CM) {
  'use strict';
  const MEMORY = 2; // outputs that are fed back in next time, so he can remember a little

  const NAMES = CM.Physics.MOTORS.map(m => (m.side ? m.side + ' ' : '') + m.kind);
  const INPUTS = ['lean', 'lean speed', 'hip tilt', 'forward speed', 'up/down speed', 'hip height',
    ...NAMES, ...NAMES.map(n => n + ' speed'), 'L heel down', 'L toes down', 'R heel down', 'R toes down', 'memory 1', 'memory 2', 'floor just ahead', 'floor further on'];
  const OUTPUTS = [...NAMES, 'memory 1', 'memory 2'];
  const SIZES = [INPUTS.length, 14, OUTPUTS.length];
  // GENES = every connection in the brain. Left and right share nothing: he has to learn each side separately.
  const GENES = (SIZES[0] + 1) * SIZES[1] + (SIZES[1] + 1) * SIZES[2];
  const REST = CM.Physics.MOTORS.map(m => m.rest);

  /* Brains saved before he had eyes get two more connections per thinking cell, set to "ignore" (or to a given value). */
  const BLIND = GENES - 2 * SIZES[1];
  function widen(genes, fill = 0) {
    if (genes.length !== BLIND) return genes;
    const out = [], row = SIZES[0] - 1;
    for (let j = 0; j < SIZES[1]; j++) out.push(...genes.slice(j * row, (j + 1) * row), fill, fill);
    return out.concat(Array.from(genes.slice(SIZES[1] * row)));
  }

  function wire(genes) { // genes -> one weight table per layer: table[j][0] is bias, table[j][i + 1] is input i
    genes = widen(genes); let k = 0;
    return [1, 2].map(l => Array.from({ length: SIZES[l] }, () => Float64Array.from(genes.slice(k, k += SIZES[l - 1] + 1))));
  }

  /* Turn body readings into brain inputs of roughly -1 to 1. */
  function inputsFrom(s, memory) {
    const yes = b => (b ? 1 : -1), [L, R] = s.feet;
    return [s.lean * 2, s.leanSpeed * 0.3, s.tilt * 2, s.vx * 0.7, s.vy * 0.7, (s.hipHeight - 0.88) * 5,
      ...s.angles.map((a, i) => (a - REST[i]) * 1.2), ...s.speeds.map(w => w * 0.12),
      yes(L.heel), yes(L.toes), yes(R.heel), yes(R.toes), memory[0], memory[1], s.eyes[0] * 4, s.eyes[1] * 4];
  }

  class Brain {
    constructor(genes) {
      this.tables = wire(genes);
      this.layers = SIZES.map(n => new Float64Array(n));
      this.memory = new Float64Array(MEMORY);
    }
    think(sense) {
      this.layers[0].set(inputsFrom(sense, this.memory));
      for (let l = 1; l < SIZES.length; l++) {
        const a = this.layers[l - 1], b = this.layers[l];
        for (let j = 0; j < b.length; j++) {
          const row = this.tables[l - 1][j];
          let sum = row[0];
          for (let i = 0; i < a.length; i++) sum += row[i + 1] * a[i];
          b[j] = Math.tanh(sum);
        }
      }
      const out = this.layers[SIZES.length - 1];
      for (let i = 0; i < MEMORY; i++) this.memory[i] = out[out.length - MEMORY + i];
      return out;
    }
  }

  CM.Brain = Brain;
  CM.BrainSpec = { widen, INPUTS, OUTPUTS, SIZES, GENES };
})(globalThis.CM);
