// Views of a cube for the two-phase search: the inverse cube and whole-cube rotations that put a
// different pair of faces on the U-D axis. A solution found for any view maps back to a solution of
// the original cube with the same length (conjugation preserves length), and the two-phase search
// behaves differently in each view, so the shortest over views beats any single view.
//
// Rotations are built on facelets: every facelet gets 3D coordinates (position + outward normal)
// from the net in cube.mjs's header; a rotation is a signed permutation of the axes applied to
// both, and a lookup table maps the image (position, normal) back to a facelet index.

import { Cube, FACES } from './cube.mjs';

// face -> [normal, position of (row, col)] with x: L->R, y: D->U, z: B->F, each in {-1, 0, 1}.
function faceletCoords() {
  const pos = new Array(54);
  const put = (face, fn) => {
    const base = 9 * FACES.indexOf(face);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) pos[base + 3 * r + c] = fn(r, c);
  };
  put('U', (r, c) => [[c - 1, 1, r - 1], [0, 1, 0]]);
  put('D', (r, c) => [[c - 1, -1, 1 - r], [0, -1, 0]]);
  put('F', (r, c) => [[c - 1, 1 - r, 1], [0, 0, 1]]);
  put('B', (r, c) => [[1 - c, 1 - r, -1], [0, 0, -1]]);
  put('R', (r, c) => [[1, 1 - r, 1 - c], [1, 0, 0]]);
  put('L', (r, c) => [[-1, 1 - r, c - 1], [-1, 0, 0]]);
  return pos;
}

const COORDS = faceletCoords();
const KEY = (p, n) => p.join(',') + '|' + n.join(',');
const INDEX_OF = new Map(COORDS.map((pn, i) => [KEY(pn[0], pn[1]), i]));

/** A rotation of the cube: {name, facelets(s)->s', moveFace[f'] = the original face a rotated-frame move turns}. */
function makeRotation(name, rot) {
  const src = new Array(54); // rotated string's index i takes its sticker from src[i]
  const newFaceOf = new Array(6); // where each original face's centre lands
  for (let i = 0; i < 54; i++) {
    const [p, n] = COORDS[i];
    const j = INDEX_OF.get(KEY(rot(p), rot(n)));
    src[j] = i;
    if (i % 9 === 4) newFaceOf[(i / 9) | 0] = (j / 9) | 0;
  }
  const moveFace = new Array(6); // rotated-frame face f' -> original face
  for (let f = 0; f < 6; f++) moveFace[newFaceOf[f]] = f;
  return {
    name,
    // Rotate the stickers, then rename every colour by where its centre landed, so the centres
    // sit on their own faces again (the fixed-centre frame the cubie model uses).
    facelets: (s) => src.map((i) => FACES[newFaceOf[FACES.indexOf(s[i])]]).join(''),
    // A move of face f' in the rotated frame is a move of moveFace[f'] in the original frame, same power.
    mapMove: (m) => moveFace[(m / 3) | 0] * 3 + (m % 3),
  };
}

// F tips up to U (rotation about the R-L axis): (x, y, z) -> (x, z, -y)
export const ROT_X = makeRotation('rotX', ([x, y, z]) => [x, z, -y]);
// R tips up to U (rotation about the F-B axis): (x, y, z) -> (-y, x, z)
export const ROT_Z = makeRotation('rotZ', ([x, y, z]) => [-y, x, z]);

/** The inverse cube (the scramble run backwards): solving it and inverting the answer solves the original. */
export function inverseCube(cube) {
  const inv = new Cube();
  const invCp = new Array(8);
  const invEp = new Array(12);
  for (let j = 0; j < 8; j++) invCp[cube.cp[j]] = j;
  for (let j = 0; j < 12; j++) invEp[cube.ep[j]] = j;
  for (let i = 0; i < 8; i++) {
    inv.cp[i] = invCp[i];
    inv.co[i] = (3 - cube.co[invCp[i]]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[i] = invEp[i];
    inv.eo[i] = cube.eo[invEp[i]];
  }
  return inv;
}

/** The move that undoes move m (quarter <-> counter-quarter, half stays). */
export const inverseMove = (m) => ((m / 3) | 0) * 3 + (2 - (m % 3));

/** Inverts a whole solution: reverse order, invert each move. */
export const invertSolution = (moves) => moves.slice().reverse().map(inverseMove);

/**
 * The views to try for a cube, as {cube, back(solutionMoves) -> moves for the original cube}.
 * Identity, the two axis rotations, and the inverse of each.
 */
export function viewsOf(cube) {
  const views = [{ name: 'id', cube, back: (s) => s.slice() }];
  for (const rot of [ROT_X, ROT_Z]) {
    const rc = Cube.fromFacelets(rot.facelets(cube.toFacelets()));
    views.push({ name: rot.name, cube: rc, back: (s) => s.map((m) => rot.mapMove(m)) });
  }
  const base = views.slice();
  for (const v of base) {
    views.push({
      name: v.name + '-inv',
      cube: inverseCube(v.cube),
      back: (s) => v.back(invertSolution(s)),
    });
  }
  return views;
}
