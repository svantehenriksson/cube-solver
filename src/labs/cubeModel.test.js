import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findAlgorithm } from './algorithms.js'
import {
  algorithmOrder,
  applyAlgorithm,
  createSolvedCube,
  isSolved,
  netEffect,
  isCubieHome,
  permutationCycles,
  pieceType,
  positionId,
  stickerFacing,
} from './cubeModel.js'

// Rotate a cycle so it starts at `first`, making comparisons independent of where the cycle begins.
function cycleFrom(cycles, first) {
  const cycle = cycles.find((c) => c.includes(first))
  assert.ok(cycle, `${first} should be in a cycle`)
  const start = cycle.indexOf(first)
  return [...cycle.slice(start), ...cycle.slice(0, start)]
}

describe('cube model', () => {
  it('starts with 26 cubelets and 54 uniquely labelled stickers', () => {
    const { cubies } = createSolvedCube()
    const stickers = cubies.flatMap((c) => c.stickers.map((s) => s.id))
    assert.equal(cubies.length, 26)
    assert.equal(stickers.length, 54)
    assert.equal(new Set(stickers).size, 54)
    assert.ok(stickers.includes('DRF-f') && stickers.includes('DRF-r') && stickers.includes('DRF-d'))
  })

  it('returns to solved after four quarter turns of any face', () => {
    for (const face of ['R', 'L', 'U', 'D', 'F', 'B']) {
      assert.ok(isSolved(applyAlgorithm(createSolvedCube(), [face, face, face, face])), face)
      assert.ok(isSolved(applyAlgorithm(createSolvedCube(), [face, `${face}'`])), `${face} ${face}'`)
    }
  })
})

describe('Easy Move (R U R\' U\')', () => {
  const { moves } = findAlgorithm('easy-move')
  const effect = netEffect(moves)
  const byId = Object.fromEntries(effect.cube.cubies.map((c) => [c.id, c]))

  it('lists the affected pieces cycle by cycle in reading order', () => {
    assert.deepEqual(effect.affected, ['URF', 'DRF', 'URB', 'ULB', 'UR', 'UB', 'RF'])
  })

  it('affects exactly four corners and three edges', () => {
    const types = effect.affected.map((id) => pieceType(byId[id]))
    assert.equal(types.filter((t) => t === 'corner').length, 4)
    assert.equal(types.filter((t) => t === 'edge').length, 3)
    assert.equal(effect.affected.length, 7)
  })

  it('has the cycles URF ↔ DRF, URB ↔ ULB and UR → UB → RF → UR', () => {
    const cycles = permutationCycles(effect.cube)
    assert.equal(cycles.length, 3)
    assert.deepEqual(cycleFrom(cycles, 'URF'), ['URF', 'DRF'])
    assert.deepEqual(cycleFrom(cycles, 'URB'), ['URB', 'ULB'])
    assert.deepEqual(cycleFrom(cycles, 'UR'), ['UR', 'UB', 'RF'])
  })

  it('has order 6', () => {
    let cube = createSolvedCube()
    for (let repetition = 1; repetition <= 6; repetition++) {
      cube = applyAlgorithm(cube, moves)
      assert.equal(isSolved(cube), repetition === 6, `after ${repetition} repetitions`)
    }
    assert.equal(algorithmOrder(moves), 6)
  })
})

// Final position and facing of each sticker, as { position, facings: { u: 'F', ... } } with
// lowercase original faces and uppercase current facing directions.
function placement(cube, id) {
  const cubie = cube.cubies.find((c) => c.id === id)
  const facings = Object.fromEntries(
    cubie.stickers.map((s) => [s.face.toLowerCase(), stickerFacing(cubie, s)]),
  )
  return { position: positionId(cubie.position), facings }
}

describe("Rightward Edge Insertion (U R U' R' U' F' U F)", () => {
  const { moves } = findAlgorithm('rightward-edge-insertion')
  const effect = netEffect(moves)
  const byId = Object.fromEntries(effect.cube.cubies.map((c) => [c.id, c]))
  const movable = effect.cube.cubies.filter((c) => pieceType(c) !== 'center')

  it('has 8 quarter-turn moves', () => {
    assert.equal(moves.length, 8)
    assert.ok(moves.every((m) => !m.endsWith('2')))
  })

  it('affects exactly three corners and five edges, leaving 12 movable cubelets unchanged', () => {
    const types = effect.affected.map((id) => pieceType(byId[id]))
    assert.equal(types.filter((t) => t === 'corner').length, 3)
    assert.equal(types.filter((t) => t === 'edge').length, 5)
    assert.equal(effect.affected.length, 8)
    assert.equal(movable.filter(isCubieHome).length, 12)
  })

  it('has the cycles URB → ULF → ULB and UF → RF → UB → UR → UL', () => {
    const cycles = permutationCycles(effect.cube)
    assert.equal(cycles.length, 2)
    assert.deepEqual(cycleFrom(cycles, 'URB'), ['URB', 'ULF', 'ULB'])
    assert.deepEqual(cycleFrom(cycles, 'UF'), ['UF', 'RF', 'UB', 'UR', 'UL'])
  })

  it('leaves the bottom layer and every middle-layer edge except RF unchanged', () => {
    const bottom = effect.cube.cubies.filter((c) => c.home[1] === -1)
    const middleEdges = effect.cube.cubies.filter((c) => c.home[1] === 0 && pieceType(c) === 'edge' && c.id !== 'RF')
    assert.equal(bottom.length, 9)
    assert.equal(middleEdges.length, 3)
    assert.ok([...bottom, ...middleEdges].every(isCubieHome))
  })

  it('moves every affected sticker to the specified facing direction', () => {
    const expected = {
      URB: { position: 'ULF', facings: { r: 'U', u: 'F', b: 'L' } },
      ULB: { position: 'URB', facings: { l: 'B', u: 'U', b: 'R' } },
      ULF: { position: 'ULB', facings: { l: 'L', u: 'B', f: 'U' } },
      UF: { position: 'RF', facings: { u: 'R', f: 'F' } },
      UR: { position: 'UL', facings: { r: 'U', u: 'L' } },
      UB: { position: 'UR', facings: { u: 'U', b: 'R' } },
      UL: { position: 'UF', facings: { l: 'F', u: 'U' } },
      RF: { position: 'UB', facings: { r: 'B', f: 'U' } },
    }
    for (const [id, want] of Object.entries(expected)) {
      assert.deepEqual(placement(effect.cube, id), want, id)
    }
  })

  it('takes the UF edge along the specified trajectory', () => {
    const trajectory = [
      ['UF', 'U', 'F'],
      ['UL', 'U', 'L'],
      ['UL', 'U', 'L'],
      ['UF', 'U', 'F'],
      ['UF', 'U', 'F'],
      ['UR', 'U', 'R'],
      ['UR', 'U', 'R'],
      ['UF', 'U', 'F'],
      ['RF', 'R', 'F'],
    ]
    let cube = createSolvedCube()
    trajectory.forEach(([position, u, f], step) => {
      if (step) cube = applyAlgorithm(cube, [moves[step - 1]])
      assert.deepEqual(placement(cube, 'UF'), { position, facings: { u, f } }, `after step ${step}`)
    })
  })

  it('has order 15', () => {
    assert.equal(algorithmOrder(moves), 15)
    let cube = createSolvedCube()
    for (let repetition = 1; repetition <= 15; repetition++) cube = applyAlgorithm(cube, moves)
    assert.ok(isSolved(cube))
  })
})
