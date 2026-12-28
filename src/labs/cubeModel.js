// Logical (non-visual) cube model for Algorithm Labs.
// Each cubelet keeps its permanent identity (named after its solved position) and tracks its
// current position plus full orientation with exact integer vectors.

import { FACES, QUARTER, parseMove } from '../cube/notation.js'

const AXIS_INDEX = { x: 0, y: 1, z: 2 }
const IDENTITY = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]

// +90° rotation about each axis (right-handed, matching three.js).
const ROTATE_90 = {
  x: ([x, y, z]) => [x, -z, y],
  y: ([x, y, z]) => [z, y, -x],
  z: ([x, y, z]) => [-y, x, z],
}

const clean = (v) => v.map((n) => n || 0) // turns -0 into 0
const sameVector = (a, b) => a.every((n, i) => n === b[i])

function rotate(vector, axis, quarterTurns) {
  let v = vector
  const steps = ((quarterTurns % 4) + 4) % 4
  for (let i = 0; i < steps; i++) v = ROTATE_90[axis](v)
  return clean(v)
}

// Name of a position in the solved cube: up/down, then right/left, then front/back (e.g. URF, UB, RF).
export function positionId([x, y, z]) {
  return [y === 1 ? 'U' : y === -1 ? 'D' : '', x === 1 ? 'R' : x === -1 ? 'L' : '', z === 1 ? 'F' : z === -1 ? 'B' : ''].join('')
}

export function pieceType(cubie) {
  const nonZero = cubie.home.filter((n) => n !== 0).length
  return ['core', 'center', 'edge', 'corner'][nonZero]
}

function faceNormal(face) {
  const { axis, sign } = FACES[face]
  const normal = [0, 0, 0]
  normal[AXIS_INDEX[axis]] = sign
  return normal
}

// Face letter (U, D, R, L, F, B) that a sticker of this cubelet currently faces.
export function stickerFacing(cubie, sticker) {
  const normal = [0, 1, 2].map((axis) => sticker.homeNormal.reduce((sum, n, i) => sum + n * cubie.orientation[i][axis], 0))
  return Object.keys(FACES).find((face) => sameVector(faceNormal(face), normal))
}

export function createSolvedCube() {
  const cubies = []
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue
        const home = [x, y, z]
        const id = positionId(home)
        const stickers = Object.entries(FACES)
          .filter(([, { axis, sign }]) => home[AXIS_INDEX[axis]] === sign)
          .map(([face]) => face)
          .map((face) => ({ id: `${id}-${face.toLowerCase()}`, face, homeNormal: faceNormal(face) }))
        // orientation = where the cubelet's own x, y and z axes currently point.
        cubies.push({ id, home, position: home, orientation: IDENTITY, stickers })
      }
    }
  }
  return { cubies }
}

export function applyMove(cube, move) {
  const { axis, layer, angle } = parseMove(move)
  const turns = Math.round(angle / QUARTER)
  const index = AXIS_INDEX[axis]
  return {
    cubies: cube.cubies.map((cubie) =>
      cubie.position[index] !== layer
        ? cubie
        : {
            ...cubie,
            position: rotate(cubie.position, axis, turns),
            orientation: cubie.orientation.map((v) => rotate(v, axis, turns)),
          },
    ),
  }
}

export function applyAlgorithm(cube, moves) {
  return moves.reduce(applyMove, cube)
}

// Old isCubieHome function: return sameVector(cubie.position, cubie.home) && cubie.orientation.every((v, i) => sameVector(v, IDENTITY[i]))
// 28.12.26: Attempting to write by hand a special case: center cubelets are also home even when they are rotated (only one color side).

export function isCubieHome(cubie) {
  if (pieceType(cubie) === 'center') {
    // enough to check position, orientation is irrelevant
    // (except for special cubes that have pictures etc.)
    return sameVector(cubie.position, cubie.home)
  }
  else {
    return sameVector(cubie.position, cubie.home) && cubie.orientation.every((v, i) => sameVector(v, IDENTITY[i]))
  }

}

export function isSolved(cube) {
  return cube.cubies.every(isCubieHome)
}

// How many repetitions of an algorithm bring a solved cube back to solved. Every move
// sequence has a finite order (at most 1260 on a 3×3), so the loop always ends.
export function algorithmOrder(moves) {
  let cube = applyAlgorithm(createSolvedCube(), moves)
  let order = 1
  while (!isSolved(cube)) {
    cube = applyAlgorithm(cube, moves)
    order++
  }
  return order
}

// Where each displaced cubelet went, as cycles of ids: ['UR', 'UB', 'RF'] means
// UR moved to UB's place, UB to RF's place and RF back to UR's place.
export function permutationCycles(cube) {
  const destination = Object.fromEntries(cube.cubies.map((c) => [c.id, positionId(c.position)]))
  const visited = new Set()
  const cycles = []
  for (const { id } of cube.cubies) {
    if (visited.has(id) || destination[id] === id) continue
    const cycle = []
    for (let current = id; !visited.has(current); current = destination[current]) {
      visited.add(current)
      cycle.push(current)
    }
    cycles.push(cycle)
  }
  return cycles
}

const TYPE_ORDER = { corner: 0, edge: 1, center: 2 }

// Reading order for listing pieces: corners, edges, centers; within each, up before down,
// front before back, right before left (URF, URB, ULB, ..., UR, UB, RF, ...).
function compareIds(cubiesById) {
  const key = (id) => {
    const { home } = cubiesById[id]
    const [x, y, z] = home
    return [TYPE_ORDER[pieceType(cubiesById[id])], -y, -z, -x]
  }
  return (a, b) => {
    const ka = key(a)
    const kb = key(b)
    const i = ka.findIndex((n, j) => n !== kb[j])
    return i === -1 ? 0 : ka[i] - kb[i]
  }
}

// Net effect of an algorithm applied to a solved cube. `affected` lists every cubelet whose
// position or orientation changed, grouped by permutation cycle (corners first, then edges).
export function netEffect(moves) {
  const cube = applyAlgorithm(createSolvedCube(), moves)
  const compare = compareIds(Object.fromEntries(cube.cubies.map((c) => [c.id, c])))

  const cycles = permutationCycles(cube)
    .map((cycle) => {
      // Start each cycle at its first piece in reading order; the cyclic direction is unchanged.
      const start = cycle.indexOf([...cycle].sort(compare)[0])
      return [...cycle.slice(start), ...cycle.slice(0, start)]
    })
    .sort((a, b) => compare(a[0], b[0]))
  const inCycles = new Set(cycles.flat())
  const twistedInPlace = cube.cubies
    .filter((c) => !inCycles.has(c.id) && !isCubieHome(c))
    .map((c) => c.id)
    .sort(compare)

  return { cube, cycles, affected: [...cycles.flat(), ...twistedInPlace] }
}
