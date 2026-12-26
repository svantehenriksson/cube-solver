import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { findAlgorithm } from './algorithms.js'
import { netEffect } from './cubeModel.js'
import { LabCube } from './LabCube.js'
import { pastelColors } from './stickerTexture.js'

function AlgorithmLabPage() {
  const algorithm = findAlgorithm(useParams().algorithmId)
  if (!algorithm) return <Navigate to="/algorithms" replace />
  // Keyed so switching algorithms starts from a fresh cube and state.
  return <AlgorithmLab key={algorithm.id} algorithm={algorithm} />
}

function AlgorithmLab({ algorithm }) {
  const containerRef = useRef(null)
  const cubeRef = useRef(null)
  const { affected } = useMemo(() => netEffect(algorithm.moves), [algorithm])
  const colors = useMemo(() => pastelColors(affected), [affected])

  const [step, setStep] = useState({ index: -1, done: false })
  const [showLabels, setShowLabels] = useState(true)
  const [showTextures, setShowTextures] = useState(true)
  const [highlight, setHighlight] = useState(null)

  useEffect(() => {
    const cube = new LabCube(containerRef.current, { moves: algorithm.moves, colors, onStep: setStep })
    cubeRef.current = cube
    return () => {
      cube.dispose()
      cubeRef.current = null
    }
  }, [algorithm, colors])

  useEffect(() => {
    cubeRef.current?.setOptions({ showLabels, showTextures, highlight })
  }, [showLabels, showTextures, highlight])

  const moveState = (index) => {
    if (step.done || index < step.index) return 'played'
    return index === step.index ? 'current' : 'pending'
  }

  return (
    <div className="lab">
      <div className="lab-viewport" ref={containerRef} />

      <header className="lab-algorithm">
        <h2>{algorithm.name}</h2>
        <ol className="lab-moves">
          {algorithm.moves.map((move, index) => (
            <li key={index} className={moveState(index)}>
              {move}
            </li>
          ))}
        </ol>
      </header>

      <footer className="lab-panel">
        <div className="lab-controls">
          <button type="button" onClick={() => cubeRef.current?.replay()}>
            Replay
          </button>
          <label>
            <input type="checkbox" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
            Show labels
          </label>
          <label>
            <input type="checkbox" checked={showTextures} onChange={(e) => setShowTextures(e.target.checked)} />
            Show textures
          </label>
        </div>

        <div className="lab-legend">
          <button type="button" className={highlight === null ? 'selected' : ''} onClick={() => setHighlight(null)}>
            All
          </button>
          {affected.map((id) => (
            <button
              key={id}
              type="button"
              className={highlight === id ? 'selected' : ''}
              style={{ '--swatch': colors[id] }}
              onClick={() => setHighlight(highlight === id ? null : id)}
            >
              {id}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}

export default AlgorithmLabPage
