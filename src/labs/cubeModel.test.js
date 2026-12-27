import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { findAlgorithm } from './algorithms.js'
import {
  algorithmOrder,
  applyAlgorithm,
  createSolvedCube,
  isSolved,
  netEffect,
  permutationCycles,
  pieceType,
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

describe('Sexy Move (R U R\' U\')', () => {
  const { moves } = findAlgorithm('sexy-move')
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
