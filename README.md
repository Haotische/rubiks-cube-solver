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
3. A deep hunt the first hunt cannot afford: cubes still at 18+ moves are attacked one by
   one, shortest first (their remaining wins are the cheapest to reach), with decision
   searches at 14x the per-call budget of step 2 in every view, retrying a view that just
   paid off at the new target before moving on, until the cube reaches 16 moves or its
   budget is spent.
4. A deep dive the deep hunt cannot afford: the cubes still longest are attacked one by
   one, longest first (their par gaps are the largest), with single decision searches at
   50x the per-call budget of step 2. The identity view is the one steps 1-3 already search
   at every scale, so the dive leads with the two axis rotations - a fresh U-D pairing is
   where an outsized budget changes the search's luck most - then the identity, then the
   inverses. A cube that pays off is banked and left: the next cube's first shot is worth
   more than a second shot at a harder target on the same cube.

This version's engine is the same search with its hot loops flattened - local table
bindings, hoisted row bases, a tabled slice move and parity table, inlined distance
checks, narrower table types - which visits the same nodes and returns the same solutions
at any given budget, about 1.17x faster (22.8M to 26.7M nodes/sec on a fixed battery of
decision searches). The saved time is reinvested in the budgets: the first hunt's
per-cube cap and the deep hunt's caps are trimmed to what their winning cubes actually
consume (measured on the practice set), and the deep dive's global budget grows from
150M to 540M nodes, enough to fund a second cube's full shot sequence after the first
one's win. That second win is i006, 20 moves to 19.

The hunt is budgeted in search nodes, never the clock, so two runs write the same bytes;
a 52-second wall-clock brake only guards against a far slower machine than the one the
budgets were sized on.

On the kit's practice set this scores 771,318 against the house baseline's 564,967, the
previous version's 767,083 and the first version's 711,317 (all measured with the kit's
own scorer), in about 42 seconds of the 60-second budget.
