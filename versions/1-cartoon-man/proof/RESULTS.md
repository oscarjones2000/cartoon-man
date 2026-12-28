# Proof that he learns

Made by `node tools/proof.js`, using the same physics, brain, scoring and training files as the game, with no graphics.

![Progress chart](progress.svg)

## Exam: the best brain so far, on 100 new starts it never trained on (average of four runs)

| After generation | Distance | Proper steps | Time before stopping (15 s max) | Fell over | Upright | Smoothness |
|---|---|---|---|---|---|---|
| 1 | 0.2 m | 0.5 | 1.8 s | 85% | 53% | 78% |
| 10 | 3.1 m | 6.2 | 4.3 s | 93% | 58% | 88% |
| 25 | 5.9 m | 8.8 | 6.4 s | 83% | 55% | 86% |
| 50 | 13.0 m | 18.9 | 12.0 s | 34% | 72% | 92% |
| 100 | 16.9 m | 26.9 | 13.4 s | 14% | 78% | 96% |
| 150 | 17.0 m | 27.3 | 12.9 s | 21% | 81% | 96% |

## Each run separately (exam distance)

| Run | Gen 1 | Gen 10 | Gen 25 | Gen 50 | Gen 100 | Gen 150 | Falls at gen 150 | Best luck without learning |
|---|---|---|---|---|---|---|---|---|
| 101 | 0.1 m | 6.2 m | 5.9 m | 15.3 m | 18.0 m | 14.5 m | 32% | 9.8 m |
| 102 | 0.1 m | 4.2 m | 4.2 m | 9.8 m | 16.5 m | 18.8 m | 13% | 2.1 m |
| 103 | 0.1 m | 1.2 m | 2.5 m | 10.0 m | 17.8 m | 16.5 m | 21% | 3.6 m |
| 104 | 0.5 m | 0.8 m | 11.0 m | 17.0 m | 15.3 m | 18.0 m | 18% | 2.5 m |

"Best luck without learning" is the furthest any of 7,500 random brains got when nothing was passed on.

## Does cheating pay?

| Movement fed to the scorer | Score | Distance counted |
|---|---|---|
| Dive forward (body flies 2 m, feet left behind) | 0.0 | 0.1 m |
| Shuffle (feet slide, never lift) | 1.8 | 0.5 m |
| Hop on one leg (feet never take turns) | 3.2 | 0.8 m |
| Genuine walk at the same speed | 184.5 | 15.0 m |
