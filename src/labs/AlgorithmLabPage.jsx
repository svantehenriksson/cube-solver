import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { findAlgorithm } from './algorithms.js'
import { algorithmOrder, netEffect } from './cubeModel.js'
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
  const order = useMemo(() => algorithmOrder(algorithm.moves), [algorithm])

  const [playback, setPlayback] = useState({ index: -1, running: false, applied: 0 })
  const [showLabels, setShowLabels] = useState(true)
  const [showTextures, setShowTextures] = useState(true)
  const [highlight, setHighlight] = useState(null)

  useEffect(() => {
    const cube = new LabCube(containerRef.current, {
      moves: algorithm.moves,
      colors,
      focus: algorithm.focus,
      onChange: setPlayback,
    })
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
    if (index === playback.index) return 'current'
    return playback.index >= 0 && index > playback.index ? 'pending' : 'played'
  }
  // Between applications (index -1) the cube is exactly `applied` repetitions from the start.
  const backToInitial = playback.applied > 0 && playback.applied % order === 0 && playback.index === -1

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
          <button type="button" onClick={() => cubeRef.current?.apply()}>
            Apply ▶
          </button>
          <button
            type="button"
            className="lab-reset"
            title="Reset to the initial state"
            aria-label="Reset to the initial state"
            onClick={() => cubeRef.current?.reset()}
          >
            ↺
          </button>
          <span className="lab-count">Applied {playback.applied}×</span>
          {backToInitial && <span className="lab-back">Back to initial</span>}
        </div>

        <div className="lab-controls">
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
              {id === algorithm.focus ? `★ ${id}` : id}
            </button>
          ))}
        </div>
      </footer>
    </div>
  )
}

export default AlgorithmLabPage
