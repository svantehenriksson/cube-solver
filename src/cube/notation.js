// Standard move notation, shared by the solver and Algorithm Labs.

// Outward axis of each face in the cube's own frame (x = right, y = up, z = front).
export const FACES = {
  R: { axis: 'x', sign: 1 },
  L: { axis: 'x', sign: -1 },
  U: { axis: 'y', sign: 1 },
  D: { axis: 'y', sign: -1 },
  F: { axis: 'z', sign: 1 },
  B: { axis: 'z', sign: -1 },
}

export const QUARTER = Math.PI / 2

export function parseMove(move) {
  const face = FACES[move[0]]
  if (!face) throw new Error(`Unknown move: ${move}`)
  const suffix = move.slice(1)
  // A clockwise turn (seen from outside the face) is a negative rotation about the outward normal.
  const turns = suffix === "'" ? 1 : suffix === '2' ? -2 : -1
  return { axis: face.axis, layer: face.sign, angle: turns * face.sign * QUARTER }
}

export function invertMove(move) {
  if (move.endsWith('2')) return move
  return move.endsWith("'") ? move[0] : `${move[0]}'`
}
