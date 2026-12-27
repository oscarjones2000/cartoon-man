# Crash test dummy

**To open:** download `index.html` and double-click it. Nothing to install, and no internet needed.

This is stage 1 (body, look and walking) of an open test lab. It is still being worked on.

- **To go back to the cartoon man:** open `versions/1-cartoon-man/index.html`. That folder is a complete copy and is left alone.
- **Trained walkers** are kept in `brains`. `walker-1.json` is the one built into the lab.

## How he learns

Fifty copies start with random brains. Each is scored, and the next fifty come from a blend of the best, plus random
changes. Nothing tells him how to walk, and his left and right sides share nothing.

**The harness.** Beginners learn on a harness, like a toddler on walking reins. It keeps his chest upright and draws him
forward, but never moves his arms or legs. It loosens as he improves until it is gone. The best walker is always chosen
by runs without it, and the trained dummy never uses it.

## Where everything lives

Edit the files in `src`, not `index.html`, then run `node tools/build.js`.

| File | Its one job |
|---|---|
| `src/physics.js` | The body, joints, motors, harness and floor |
| `src/brain.js` | The neural network |
| `src/scoring.js` | The rewards, all listed at the top under `RULES` |
| `src/evolution.js`, `src/training.js`, `src/trial.js` | Breeding, generations, and one attempt |
| `src/crew.js` | Background helpers for "Learn faster" |
| `src/story.js`, `src/memory.js` | Plain-English descriptions, and saving |
| `src/drawing.js`, `src/game.js`, `src/page.html` | Pictures, buttons and page |

`node tools/exam.js brains/walker-1.json` tests a saved walker on 100 new starts with no harness.

Physics engine: [Planck.js](https://github.com/piqnt/planck.js) 1.4.2, MIT licence (`vendor/planck-LICENSE.txt`).
