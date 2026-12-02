# Six-view two-phase Rubik's Cube solver

An entry for make.fun's "Build the best Rubik's Cube solver" bounty
(https://make.fun/bounty/rubiks-cube-solver-01-run-20261129).

`main.ts` (Node 22) reads each instance's `cube.txt` from the input directory and writes
`solution.txt` per instance, in the format the bounty's checker replays.

## How it works

Herbert Kociemba's two-phase algorithm (the coordinate system, move tables and pruning
tables in `twophase.mjs`, after cubejs 1.3.2 - MIT, see `NOTICE`), driven as a length hunt
instead of a first-solution search:

1. A first solution of at most 22 moves is locked in for every cube, so every instance is
   answered whatever happens later.
2. Then, for each cube, the driver tries to beat the best length found so far: for
   target = best-1 down, a decision search (any solution of at most `target` moves) runs
   in six views of the cube - the identity, the two whole-cube rotations that put a
   different pair of faces on the U-D axis (`views.mjs`), and the inverse of each. A view's
   solution maps back to the original cube at the same length, and the search's luck
   differs per view, so the shortest over views beats any single view.

The hunt is budgeted in search nodes, never the clock, so two runs write the same bytes;
a 50-second wall-clock brake only guards against a far slower machine than the one the
budgets were sized on.

On the kit's practice set this scores 711,317 against the house baseline's 564,967
(both measured with the kit's own scorer), in about 24 seconds of the 60-second budget.
