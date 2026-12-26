import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import AlgorithmLabPage from './labs/AlgorithmLabPage.jsx'
import LabsLayout from './labs/LabsLayout.jsx'
import SolvingPage from './solving/SolvingPage.jsx'
import './App.css'

function TopBar() {
  const navigate = useNavigate()
  const inLabs = useLocation().pathname.startsWith('/algorithms')

  return (
    <nav className="topbar">
      <span className="topbar-title">{inLabs ? 'Algorithm Labs' : "Rubik's Cube"}</span>
      <button type="button" onClick={() => navigate(inLabs ? '/' : '/algorithms')}>
        {inLabs ? 'Back to Solving' : 'Algorithm Labs'}
      </button>
    </nav>
  )
}

// Hash routing (#/algorithms/...) keeps deep links working on GitHub Pages, which has no SPA fallback.
function App() {
  return (
    <HashRouter>
      <div className="shell">
        <TopBar />
        <main className="page">
          <Routes>
            <Route path="/" element={<SolvingPage />} />
            <Route path="/algorithms" element={<LabsLayout />}>
              <Route path=":algorithmId" element={<AlgorithmLabPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}

export default App
