// Rubik's cube solver entry for make.fun's rubiks-cube-solver-01.
//
// Strategy: Herbert Kociemba's two-phase algorithm (coordinates, move tables and pruning tables
// in twophase.mjs, after cubejs 1.3.2, MIT - see NOTICE) driven harder than the house baseline:
//   1. a first solution (at most 22 moves) is locked in for every cube, so every instance is
//      answered whatever happens later;
//   2. then, for each cube, a length hunt: for target = best-1 down, a decision search (any
//      solution of at most `target` moves) is run in six views of the cube - the identity, the
//      two whole-cube rotations that move a different pair of faces onto the U-D axis, and the
//      inverse of each. A view's solution maps back to the original cube at the same length,
//      and the search's luck differs per view, so the shortest over views beats one view.
// The hunt is budgeted in search nodes, never the clock, so two runs write the same bytes; a
// wall-clock brake at 50 s only guards against a far slower machine than the one budgeted for,
// and pass 1 has already answered everything by then.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { viewsOf } from './views.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const START = Date.now();
const BRAKE_MS = 50000;
const PER_CALL = 2500000; // nodes per decision search
const PER_CUBE = 45000000; // nodes per cube across the whole hunt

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
  jobs.push({ id, cube, best });
}

// Pass 2: shorten each solution in turn.
for (const job of jobs) {
  if (Date.now() - START > BRAKE_MS) break;
  const views = viewsOf(job.cube);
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
