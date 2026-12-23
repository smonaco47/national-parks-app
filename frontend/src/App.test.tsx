import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'

vi.mock('./pages/ParkListPage', () => ({ ParkListPage: () => <h1>list page</h1> }))
vi.mock('./pages/ParkDetailPage', () => ({ ParkDetailPage: () => <h1>detail page</h1> }))
vi.mock('./pages/MapPage', () => ({ MapPage: () => <h1>map page</h1> }))
vi.mock('./pages/QualityPage', () => ({ QualityPage: () => <h1>quality page</h1> }))
vi.mock('./pages/SummaryPage', () => ({ SummaryPage: () => <h1>summary page</h1> }))

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

it.each([
  ['/', 'list page'],
  ['/parks/ACAD', 'detail page'],
  ['/map', 'map page'],
  ['/quality', 'quality page'],
  ['/summary', 'summary page'],
])('routes %s', (path, heading) => {
  renderAt(path)
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
})

it('has a not found page and navigation', () => {
  renderAt('/nope')
  expect(screen.getByText('Page not found.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Map' })).toHaveAttribute('href', '/map')
  // the Park Summary and Data Quality tabs sit in their own nav, pushed to the right of the header
  const tab = screen.getByRole('link', { name: 'Data Quality' })
  expect(tab).toHaveAttribute('href', '/quality')
  expect(tab.closest('nav')).toHaveClass('right')
  const summary = screen.getByRole('link', { name: 'Park Summary' })
  expect(summary).toHaveAttribute('href', '/summary')
  expect(summary.closest('nav')).toBe(tab.closest('nav'))
})
