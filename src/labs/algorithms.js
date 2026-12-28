// Algorithm Labs registry. Adding an algorithm only needs a new entry here;
// it gets the route /algorithms/<id> and a button in the Labs menu automatically.

export const ALGORITHMS = [
  {
    id: 'easy-move',
    name: 'Easy Move',
    description: 'For inserting white corners after the white cross in beginner-friendly method.',
    moves: ['R', 'U', "R'", "U'"],
    // Optional: the cubelet the algorithm is about, drawn more prominently.
    focus: 'URF',
  },
  {
    id: 'rightward-edge-insertion',
    name: 'Rightward Edge Insertion',
    description: 'Beginner-method insertion of the UF edge into the right-front slot of the middle layer.',
    moves: ['U', 'R', "U'", "R'", "U'", "F'", 'U', 'F'],
    // Optional: the cubelet the algorithm is about, drawn more prominently.
    focus: 'UF',
  },
  {
    id: 'leftward-edge-insertion',
    name: 'Leftward Edge Insertion',
    description: 'Beginner-method insertion of the UF edge into the left-front slot of the middle layer.',
    moves: ["U'", "L'", 'U', 'L', 'U', 'F', "U'", "F'"],
    focus: 'UF',
  },
  {
    id:'yellow-cross',
    name: 'Yellow Cross',
    description: 'For creating the yellow cross after two full layers are solved, in beginner-friendly method.',
    moves: ['F', 'R', "U", "R'", "U'", "F'"],
    //focus: 'URF',
  },
  {
    id: 'sune',
    name: 'Sune',
    description: 'Orients three last-layer corners while preserving the first two layers and upper edge orientations.',
    moves: ['R', 'U', "R'", 'U', 'R', 'U2', "R'"],
    //focus: 'URF',
  },
  {
    id: 'corner-solver',
    name: 'Last Layer Corner Solver',
    description: 'Solves the last layer corners after top layer is all yellow, in beginner-friendly method.',
    moves: ["L'", "U", "R", "U'", "L", "U", "R'"],
    //focus: 'URF',
  },
  {
    id: 'final-edges',
    name: 'Final Edge Solver',
    description: 'For inserting the last edges after yellow top layer and corners are solved, in beginner-friendly method.',
    moves: ["F2", "U", "R'", "L", "F2", "L'", "R", "U", "F2"],
    //focus: 'UF',
  }
]

export const algorithmPath = (algorithm) => `/algorithms/${algorithm.id}`

export const findAlgorithm = (id) => ALGORITHMS.find((algorithm) => algorithm.id === id)
