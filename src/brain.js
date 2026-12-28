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
  // FULL = every connection in the brain, as older saved brains have it: each side learned separately, which let him limp.
  const FULL = (SIZES[0] + 1) * SIZES[1] + (SIZES[1] + 1) * SIZES[2];
  /* Now both sides are wired the same, like a real body: each connection has a twin on the other side, so whatever one
     leg learns the other learns too. Only half the connections are genes. What they do is still entirely learned. */
  const other = name => ({ L: 'R' + name.slice(1), R: 'L' + name.slice(1) }[/^[LR] /.test(name) ? name[0] : ''] || { 'memory 1': 'memory 2', 'memory 2': 'memory 1' }[name] || name);
  const TWIN = [INPUTS.map(n => INPUTS.indexOf(other(n))), Array.from({ length: SIZES[1] }, (_, i) => i ^ 1), OUTPUTS.map(n => OUTPUTS.indexOf(other(n)))];
  function mirrored(genes) { // half the connections -> all of them
    let k = 0;
    return [1, 2].map(l => {
      const twin = TWIN[l], from = TWIN[l - 1], rows = [];
      for (let j = 0; j < SIZES[l]; j++) if (twin[j] > j) {
        const row = Float64Array.from(genes.slice(k, k += SIZES[l - 1] + 1)), pair = new Float64Array(row.length); pair[0] = row[0];
        for (let i = 0; i < from.length; i++) pair[from[i] + 1] = row[i + 1];
        rows[j] = row; rows[twin[j]] = pair;
      } else if (twin[j] === j) { // the waist belongs to both sides
        const row = rows[j] = new Float64Array(SIZES[l - 1] + 1); row[0] = genes[k++];
        for (let i = 0; i < from.length; i++) if (from[i] >= i) row[i + 1] = row[from[i] + 1] = genes[k++];
      }
      return rows;
    });
  }
  const GENES = SIZES[1] / 2 * (SIZES[0] + 1) + (OUTPUTS.length - 1) / 2 * (SIZES[1] + 1) + 1 + SIZES[1] / 2;
  const REST = CM.Physics.MOTORS.map(m => m.rest);

  /* Brains saved before he had eyes get two more connections per thinking cell, set to "ignore" (or to a given value). */
  const BLIND = FULL - 2 * SIZES[1];
  function widen(genes, fill = 0) {
    if (genes.length !== BLIND) return genes;
    const out = [], row = SIZES[0] - 1;
    for (let j = 0; j < SIZES[1]; j++) out.push(...genes.slice(j * row, (j + 1) * row), fill, fill);
    return out.concat(Array.from(genes.slice(SIZES[1] * row)));
  }

  function wire(genes) { // genes -> one weight table per layer: table[j][0] is bias, table[j][i + 1] is input i
    if (genes.length === GENES) return mirrored(genes);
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
      if (genes.length === GENES) { this.memory[0] = 1; this.memory[1] = -1; } // the only difference between his sides: which one he thinks of first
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
  CM.BrainSpec = { widen, INPUTS, OUTPUTS, SIZES, GENES, FULL };
})(globalThis.CM);
