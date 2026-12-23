import { render, screen } from '@testing-library/react'
import { makeAnomaly } from '../fixtures'
import { DataNotes } from './DataNotes'

it('renders nothing without notes', () => {
  const { container } = render(<DataNotes notes={[]} />)
  expect(container).toBeEmptyDOMElement()
})

it('lists reasons, and says when a year is still under review', () => {
  render(
    <DataNotes
      notes={[
        makeAnomaly({ year: 2018, resolution: 'park closure', reason: 'Visitor center closed' }),
        makeAnomaly({ year: 2019, type: 'gap', resolution: 'weather/disaster' }),
        makeAnomaly({ year: 2020, type: 'spike' }),
      ]}
    />,
  )
  const [closed, storm, review] = screen.getAllByRole('listitem')
  expect(closed).toHaveTextContent(
    '2018 · Total Visits (sharp drop): Park closure — Visitor center closed',
  )
  expect(storm).toHaveTextContent('2019 · Total Visits (gap in months): Weather/disaster')
  expect(storm).not.toHaveTextContent('—')
  expect(review).toHaveTextContent('2020 · Total Visits (sharp spike): under review')
})
