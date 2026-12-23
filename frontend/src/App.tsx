import { NavLink, Route, Routes } from 'react-router-dom'
import { MapPage } from './pages/MapPage'
import { ParkDetailPage } from './pages/ParkDetailPage'
import { ParkListPage } from './pages/ParkListPage'
import { QualityPage } from './pages/QualityPage'
import { SummaryPage } from './pages/SummaryPage'

export function App() {
  return (
    <>
      <header className="topbar">
        <span className="brand">National Parks Explorer</span>
        <nav>
          <NavLink to="/" end>
            Parks
          </NavLink>
          <NavLink to="/map">Map</NavLink>
        </nav>
        <nav className="right">
          <NavLink to="/summary">Park Summary</NavLink>
          <NavLink to="/quality">Data Quality</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ParkListPage />} />
          <Route path="/parks/:unitCode" element={<ParkDetailPage />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/summary" element={<SummaryPage />} />
          <Route path="/quality" element={<QualityPage />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}
