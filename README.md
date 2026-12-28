# Crash test dummy

**To open:** download `index.html` and double-click it. Nothing to install, and no internet needed.

The front door offers **Play** (four levels with the Professor; in the first you pick which dummies carry on, in the rest you test an idea on one of two identical teams) and **Sandbox** (the full lab). They keep separate dummies.

He starts from nothing every time you open it, and you watch fifty beginners at once try, fall and improve.
The sliders under **Coach** change what earns points, and he adapts while you watch.
There is one lab: every box, ball, ramp and shove you add is faced by all fifty, together, in the same place every time.
Objects are solid and full size as soon as you place them.
Last time's learner is kept: press **Carry on** to bring him back. This is still being worked on.

- **To go back to the version before the sandbox tools:** open `versions/2-live-learning/index.html`.
- **To go back to the cartoon man:** open `versions/1-cartoon-man/index.html`. That folder is a complete copy and is left alone.
- **Trained walkers** are kept in `brains`. `walker-2.json` is the optional "Trained dummy" button. `walker-1.json`
  learned on an earlier, softer floor and falls more often on today's.

## How reliably he learns

Measured on an earlier version (kept in `versions/2-live-learning`), before he had eyes and before the stronger
coaching rewards. Ten fresh random starts, on the real page in a real browser on a 4-core machine: all ten learned a wobbly walk (at least
5 metres and 8 steps on average, over 20 new starts with no harness), in 52 to 124 seconds.

## How he learns

Fifty copies start with random brains. Each is scored, and the next fifty come from a blend of the best, plus random
changes. Nothing tells him how to walk, and his left and right sides are wired the same, so what one leg learns the other learns too.

**The harness.** Beginners learn on a harness, like a toddler on walking reins. It keeps his chest upright and draws him
forward, but never moves his arms or legs. It loosens as he improves until it is gone. The best walker is always chosen
by runs without it.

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
| `src/play.js` | The game: guess, watch, coach, practise |
| `src/pick.js` | The breeding rules for level 1, Pick the winners |
| `brains/before-the-knock.json` | The walker level 1 starts from, before random damage |
| `src/lines.js` | Everything the Professor and Dummy say. Change the jokes here |
| `src/sandbox.js` | The dummy you can poke, and the boxes, balls and ramps |
| `src/drawing.js`, `src/game.js`, `src/page.html` | Pictures, buttons and page |

`node tools/exam.js brains/walker-2.json` tests a saved walker on 100 new starts with no harness.

Physics engine: [Planck.js](https://github.com/piqnt/planck.js) 1.4.2, MIT licence (`vendor/planck-LICENSE.txt`).
