// Algorithm Labs registry. Adding an algorithm only needs a new entry here;
// it gets the route /algorithms/<id> and a button in the Labs menu automatically.

export const ALGORITHMS = [
  {
    id: 'sexy-move',
    name: 'Sexy Move',
    description: 'The commutator of R and U. Repeating it six times returns the cube to solved.',
    moves: ['R', 'U', "R'", "U'"],
  },
]

export const algorithmPath = (algorithm) => `/algorithms/${algorithm.id}`

export const findAlgorithm = (id) => ALGORITHMS.find((algorithm) => algorithm.id === id)
