# Cartoon Man Learns to Walk

**To play:** download `index.html` and double-click it. Nothing to install, and no internet needed.

**To see a trained man straight away:** press **Load brain** and choose `trained-brain.json`.

## How he learns

1. Fifty copies of him start with random brains. Nearly all fall over at once.
2. Each one gets a score for real steps, distance, staying upright and moving smoothly.
3. The next fifty are born from a blend of the best brains, with small random changes.
4. Repeat. Nobody ever shows him how to walk.

One built-in head start: his left and right legs share the same wiring, mirrored, as in most animals. A trick learned
with one leg works for the other. It says nothing about when or how to move.

## The buttons

| Button | What it does |
|---|---|
| Pause | Freezes everything |
| 1×, 2×, 4×, Fastest | Training speed. "Fastest" goes as fast as your computer can |
| Watch best only | Shows the best brain so far on his own, at normal speed. Training carries on behind |
| Life story | Replays the best walker he had at generations 1, 10, 25, 50, 100, 250, 500, 1000 and so on, side by side from the same start. "Same brain" means nobody had beaten the previous one yet |
| Save brain / Load brain | Keeps his brain, graph and life story as a small file, or brings one back |
| Reset | Wipes his memory (it asks first) |

The dark strip sums him up in plain English. It describes what his best brain typically did in five test runs.

Training stops while the browser tab is hidden.

## Autosave

His brain, graph and life story are saved in your browser as he trains, and come back when you reopen the game. They stay
in that browser on that computer. Clearing your browsing data or using a private window loses them, and some browsers may
lose them if you move or rename the file. For a safe copy, use **Save brain**. Keep the game open in one tab only: two
tabs share the same autosave, so the last one to save wins. **Reset** wipes the autosave too.

## Proof

See [proof/RESULTS.md](proof/RESULTS.md).

## Where everything lives (for adding things later)

Edit the files in `src`, not `index.html`, then run `node tools/build.js` to rebuild it.

| File | Its one job |
|---|---|
| `src/physics.js` | The body, the motors and the ground |
| `src/brain.js` | The neural network |
| `src/scoring.js` | What counts as good, what counts as cheating |
| `src/evolution.js` | Breeding the next generation |
| `src/trial.js` | One man's turn, and the list of challenges |
| `src/training.js` | Running generation after generation |
| `src/story.js` | Milestones and the plain-English descriptions |
| `src/memory.js` | Autosave, and checking saved files |
| `src/drawing.js` | All the pictures and faces |
| `src/game.js`, `src/page.html` | Buttons and page layout |

- **Jumping:** a new scorer in `scoring.js`, plus an entry in `CHALLENGES` in `trial.js`.
- **Stairs:** a new ground shape in `LEVELS` in `physics.js`, plus a `CHALLENGES` entry. He will also need a new brain input so he can see the next step.
- **Kicking a ball:** a ball in `physics.js`, brain inputs for where it is, a scorer, and a picture in `drawing.js`.

Adding brain inputs changes the brain's size, so older saved brains will not load afterwards.

`node tools/proof.js` repeats the graphics-free proof (about four minutes).

Physics engine: [Planck.js](https://github.com/piqnt/planck.js) 1.4.2, a JavaScript version of Box2D, MIT licence (`vendor/planck-LICENSE.txt`).
