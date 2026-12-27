/* BRAIN — a small neural network. Numbers in (what he feels), numbers out (what his muscles should do).
   It contains no walking instructions, no rhythm and no clock: only weights, which start as random noise. */
(function (CM) {
  'use strict';
  const MEMORY = 2; // outputs that are fed back in next time, so he can remember a little

  const INPUTS = ['lean', 'lean speed', 'forward speed', 'up/down speed', 'hip height',
    'L hip', 'R hip', 'L knee', 'R knee', 'L ankle', 'R ankle',
    'L hip speed', 'R hip speed', 'L knee speed', 'R knee speed', 'L ankle speed', 'R ankle speed',
    'L foot down', 'R foot down', 'memory 1', 'memory 2'];
  const OUTPUTS = CM.Physics.MOTORS.map(m => m.label).concat(['memory 1', 'memory 2']);
  const SIZES = [INPUTS.length, 12, OUTPUTS.length];

  /* Left/right wiring. Like most animals, his left and right sides are mirror images: the left half of the
     brain is wired the same way as the right half, just swapped over. This is NOT a walking pattern (it says
     nothing about when or how to move); it only means a trick learned with one leg also works for the other.
     GENES is therefore the number of values evolution has to find: half of all the connections. */
  const MIRROR = [
    i => (i < 5 ? i : ((i - 5) ^ 1) + 5),          // inputs: first five are whole-body, the rest are L/R pairs
    i => (i + SIZES[1] / 2) % SIZES[1],            // hidden: first half is left, second half is right
    i => i ^ 1,                                    // outputs: L/R pairs
  ];
  const isLeft = [null, j => j < SIZES[1] / 2, j => j % 2 === 0];
  const GENES = (SIZES[0] + 1) * SIZES[1] / 2 + (SIZES[1] + 1) * SIZES[2] / 2;

  function wire(genes) { // genes -> one full weight table per layer: table[j][0] is bias, table[j][i + 1] is input i
    let k = 0;
    return [1, 2].map(l => {
      const table = [];
      for (let j = 0; j < SIZES[l]; j++) if (isLeft[l](j)) {
        const row = Float64Array.from(genes.slice(k, k += SIZES[l - 1] + 1)), twin = new Float64Array(row.length);
        twin[0] = row[0];
        for (let i = 0; i < SIZES[l - 1]; i++) twin[MIRROR[l - 1](i) + 1] = row[i + 1];
        table[j] = row; table[MIRROR[l](j)] = twin;
      }
      return table;
    });
  }

  /* Turn body readings into brain inputs of roughly -1 to 1. */
  function inputsFrom(s, memory) {
    const a = s.angles, w = s.speeds;
    return [s.lean * 2, s.leanSpeed * 0.3, s.vx * 0.7, s.vy * 0.7, (s.hipHeight - 0.85) * 5,
      a[0], a[1], a[2] + 0.4, a[3] + 0.4, a[4] * 1.5, a[5] * 1.5,
      w[0] * 0.15, w[1] * 0.15, w[2] * 0.15, w[3] * 0.15, w[4] * 0.15, w[5] * 0.15,
      s.feet[0].down ? 1 : -1, s.feet[1].down ? 1 : -1, memory[0], memory[1]];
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
  CM.BrainSpec = { INPUTS, OUTPUTS, SIZES, GENES };
})(globalThis.CM);
