import { NavLink, Outlet } from 'react-router'
import { ALGORITHMS, algorithmPath } from './algorithms.js'
import './Labs.css'

function LabsLayout() {
  return (
    <div className="lab-layout">
      <nav className="lab-menu">
        {ALGORITHMS.map((algorithm) => (
          <NavLink key={algorithm.id} to={algorithmPath(algorithm)} title={algorithm.description}>
            {algorithm.name}
          </NavLink>
        ))}
      </nav>
      <div className="lab-content">
        <Outlet />
      </div>
    </div>
  )
}

export default LabsLayout
