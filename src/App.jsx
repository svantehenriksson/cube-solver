import { useEffect, useRef, useState } from 'react'
import { FACE_COLORS, RubiksCube } from './cube/RubiksCube.js'
import './App.css'

const FACE_ORDER = ['R', 'L', 'U', 'D', 'F', 'B']
const DARK_TEXT_FACES = new Set(['U', 'D'])

function App() {
  const containerRef = useRef(null)
  const cubeRef = useRef(null)
  const [state, setState] = useState({ history: [], solved: true })

  useEffect(() => {
    const cube = new RubiksCube(containerRef.current, { onChange: setState })
    cubeRef.current = cube

    const onKeyDown = (event) => {
      if (event.target instanceof HTMLInputElement) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        cube.undo()
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const letter = event.key.toUpperCase()
      if (FACE_ORDER.includes(letter)) cube.move(event.shiftKey ? `${letter}'` : letter)
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      cube.dispose()
      cubeRef.current = null
    }
  }, [])

  const run = (fn) => () => cubeRef.current && fn(cubeRef.current)
  const recent = state.history.slice(-30)

  return (
    <div className="app">
      <div className="viewport" ref={containerRef} />

      <header className="hud">
        <h1>Rubik&apos;s Cube</h1>
        <p>
          Drag a face to turn it · drag the background to rotate the cube · scroll or pinch to
          zoom
        </p>
        <p className="keys">
          Keys: <kbd>R</kbd> <kbd>L</kbd> <kbd>U</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>B</kbd>,
          hold <kbd>Shift</kbd> for prime, <kbd>Ctrl</kbd>+<kbd>Z</kbd> to undo
        </p>
      </header>

      <div className={`status ${state.solved ? 'solved' : ''}`}>
        {state.solved
          ? 'Solved'
          : `${state.history.length} ${state.history.length === 1 ? 'move' : 'moves'}`}
      </div>

      <footer className="panel">
        <div className="moves">
          {FACE_ORDER.map((face) => (
            <div
              key={face}
              className="face-group"
              style={{
                '--face': FACE_COLORS[face],
                '--face-text': DARK_TEXT_FACES.has(face) ? '#111' : '#fff',
              }}
            >
              {[face, `${face}'`, `${face}2`].map((move) => (
                <button key={move} type="button" onClick={run((c) => c.move(move))}>
                  {move}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="actions">
          <button type="button" onClick={run((c) => c.scramble())}>
            Scramble
          </button>
          <button type="button" onClick={run((c) => c.undo())} disabled={!state.history.length}>
            Undo
          </button>
          <button type="button" onClick={run((c) => c.reset())}>
            Reset
          </button>
          <button type="button" onClick={run((c) => c.resetView())}>
            Reset view
          </button>
        </div>

        <div className="history" title={state.history.join(' ')}>
          {recent.length ? recent.join(' ') : 'No moves yet'}
        </div>
      </footer>
    </div>
  )
}

export default App
