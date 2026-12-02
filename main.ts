// Rubik's cube solver entry for make.fun's rubiks-cube-solver-01 — v4 driver.
//
// The same two-phase algorithm and the same six views (views.mjs) as the earlier versions, on an
// engine (twophase.mjs, after cubejs 1.3.2, MIT — see NOTICE) whose hot loops are flattened —
// local table bindings, hoisted row bases, tabled slice/parity moves, inlined distance checks —
// so each search node costs less time. The traversal, the node counting and every returned
// solution at a given budget are unchanged; the speed dividend is spent below, in the budgets:
// the first hunt's per-cube cap is trimmed to just past where its last improving call lands
// (measured on the practice set), the deep hunt's caps are trimmed to what its two winning
// cubes actually consume, and everything saved goes to the deep dive's global budget, which
// grows from 150M to 540M nodes — enough for a second cube's full shot sequence after the
// first one's win. The hunt:
//   1. a first solution (at most 22 moves) is locked in for every cube, so every instance is
//      answered whatever happens later;
//   2. v1's length hunt, unchanged: for target = best-1 down, a decision search (any solution
//      of at most `target` moves) in six views of the cube — the identity, the two whole-cube
//      rotations that move a different pair of faces onto the U-D axis, and the inverse of
//      each. A view's solution maps back to the original cube at the same length, and the
//      search's luck differs per view, so the shortest over views beats one view;
//   3. a deep hunt the first hunt cannot afford: cubes still at 18+ moves are attacked one by
//      one, shortest first (their remaining wins are the cheapest to reach), with decision
//      searches 14x v1's per-call budget in every view, retrying a view that just paid off;
//   4. a deep dive the deep hunt cannot afford: the cubes still longest are attacked one by
//      one, longest first (their par gaps are the largest), with single decision searches at
//      50x v1's per-call budget. The identity view is the one passes 1-3 already search
//      at every scale, so the dive leads with the two axis rotations — a fresh U-D pairing is
//      where an outsized budget changes the search's luck most — then the identity, then the
//      inverses. A cube that pays off is banked and left: the next cube's first shot is worth
//      more than a second shot at a harder target on the same cube.
// Everything is budgeted in search nodes, never the clock, so two runs write the same bytes; a
// wall-clock brake at 52 s only guards against a far slower machine than the one budgeted for,
// and pass 1 has already answered everything by then.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { viewsOf } from './views.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const START = Date.now();
const BRAKE_MS = 52000;
const PER_CALL = 2500000; // nodes per decision search in the first hunt
const PER_CUBE = 20000000; // nodes per cube across the first hunt (past its last improving call)
const DEEP_CALL = 35000000; // nodes per decision search in the deep hunt
const DEEP_CUBE = 150000000; // nodes per cube across the deep hunt
const DEEP_GLOBAL = 247000000; // nodes across the whole deep hunt (what its winning cubes consume)
const DIVE_CALL = 125000000; // nodes per decision search in the deep dive
const DIVE_GLOBAL = 540000000; // nodes across the whole deep dive

initTables();
const ids = readdirSync(I).sort();
const jobs = [];
for (const id of ids) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  mkdirSync(join(O, id), { recursive: true });
  if (cube === null) {
    writeFileSync(join(O, id, 'solution.txt'), '\n');
    continue;
  }
  // Pass 1: lock in a first solution.
  let best = null;
  for (const maxLength of [22, 24, 26]) {
    const r = solve(cube, { maxLength, nodes: 20000000, first: true });
    if (r.moves) {
      best = r.moves;
      break;
    }
  }
  if (best === null) {
    writeFileSync(join(O, id, 'solution.txt'), '\n');
    continue;
  }
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
  jobs.push({ id, cube, best, views: viewsOf(cube) });
}

// Pass 2: v1's length hunt, with the per-cube cap trimmed as described in the header.
for (const job of jobs) {
  if (Date.now() - START > BRAKE_MS) break;
  const views = job.views;
  let spent = 0;
  outer: for (let target = job.best.length - 1; target >= 13; target--) {
    for (const v of views) {
      if (spent > PER_CUBE || Date.now() - START > BRAKE_MS) break outer;
      const r = solve(v.cube, { maxLength: target, nodes: PER_CALL, first: true });
      spent += r.nodes;
      if (r.moves && r.moves.length < job.best.length) {
        job.best = v.back(r.moves);
        writeFileSync(join(O, job.id, 'solution.txt'), job.best.map(moveName).join(' ') + '\n');
        continue outer;
      }
    }
  }
}

// Pass 3: the deep hunt on the cubes still long, shortest first.
let deepSpent = 0;
const deepOrder = jobs.filter((j) => j.best.length >= 18).sort((a, b) => a.best.length - b.best.length || (a.id < b.id ? -1 : 1));
for (const job of deepOrder) {
  if (deepSpent >= DEEP_GLOBAL || Date.now() - START > BRAKE_MS) break;
  let cubeSpent = 0;
  let vi = 0;
  while (vi < job.views.length && job.best.length > 16) {
    if (cubeSpent >= DEEP_CUBE || deepSpent >= DEEP_GLOBAL || Date.now() - START > BRAKE_MS) break;
    const v = job.views[vi];
    const budget = Math.min(DEEP_CALL, DEEP_CUBE - cubeSpent, DEEP_GLOBAL - deepSpent);
    const r = solve(v.cube, { maxLength: job.best.length - 1, nodes: budget, first: true });
    cubeSpent += r.nodes;
    deepSpent += r.nodes;
    if (r.moves && r.moves.length < job.best.length) {
      job.best = v.back(r.moves);
      writeFileSync(join(O, job.id, 'solution.txt'), job.best.map(moveName).join(' ') + '\n');
      // A view that just paid off is tried again at the new target before moving on.
    } else {
      vi++;
    }
  }
}

// Pass 4: the deep dive on the cubes still longest, longest first.
// The dive's view order: the two axis rotations first (a fresh U-D pairing for the outsized
// budget), then the identity, then the inverses in their usual order.
const diveViews = (views) => [
  ...views.filter((v) => v.name === 'rotX' || v.name === 'rotZ'),
  ...views.filter((v) => v.name === 'id'),
  ...views.filter((v) => v.name.endsWith('-inv')),
];
let diveSpent = 0;
const diveOrder = jobs
  .filter((j) => j.best.length >= 16)
  .sort((a, b) => b.best.length - a.best.length || (a.id < b.id ? -1 : 1));
for (const job of diveOrder) {
  if (diveSpent >= DIVE_GLOBAL || Date.now() - START > BRAKE_MS) break;
  for (const v of diveViews(job.views)) {
    if (diveSpent >= DIVE_GLOBAL || Date.now() - START > BRAKE_MS) break;
    const budget = Math.min(DIVE_CALL, DIVE_GLOBAL - diveSpent);
    const r = solve(v.cube, { maxLength: job.best.length - 1, nodes: budget, first: true });
    diveSpent += r.nodes;
    if (r.moves && r.moves.length < job.best.length) {
      job.best = v.back(r.moves);
      writeFileSync(join(O, job.id, 'solution.txt'), job.best.map(moveName).join(' ') + '\n');
      break; // bank the win and move on to the next cube
    }
  }
}
