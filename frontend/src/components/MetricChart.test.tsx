import { render, screen } from '@testing-library/react'
import { cloneElement, type ReactElement } from 'react'
import { makeAnomaly } from '../fixtures'
import { MetricChart } from './MetricChart'

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    // jsdom has no layout, so give the chart a fixed size.
    ResponsiveContainer: ({ children }: { children: ReactElement<Record<string, unknown>> }) =>
      cloneElement(children, { width: 800, height: 400 }),
  }
})

it('says so when there is no data', () => {
  render(<MetricChart data={[]} metrics={[]} notes={[]} />)
  expect(screen.getByText('No data for this selection.')).toBeInTheDocument()
})

it('draws a line and an independent y axis for each metric', () => {
  const metrics = [
    { metric: 'TV', description: 'Total Visits' },
    { metric: 'TH', description: 'Total Hours' },
  ]
  const { container } = render(
    <MetricChart
      data={[
        { date: '2024-01', TV: 10, TH: 1000 },
        { date: '2024-02', TV: 20, TH: 3000 },
      ]}
      metrics={metrics}
      notes={[]}
    />,
  )
  expect(screen.getByTestId('metric-chart')).toBeInTheDocument()
  expect(container.querySelectorAll('.recharts-yAxis')).toHaveLength(2)
  expect(container.querySelectorAll('.recharts-line')).toHaveLength(2)
  expect(container.querySelectorAll('.recharts-reference-area')).toHaveLength(0)
})

it('shades flagged years that are on the chart', () => {
  const notes = [
    makeAnomaly({ year: 2024, resolution: 'data error' }),
    makeAnomaly({ year: 2024, resolution: null }),
    makeAnomaly({ year: 1999 }), // not on the chart, so nothing to shade
  ]
  const { container } = render(
    <MetricChart
      data={[
        { date: '2024-01', TV: 10 },
        { date: '2024-02', TV: 20 },
      ]}
      metrics={[{ metric: 'TV', description: 'Total Visits' }]}
      notes={notes}
    />,
  )
  expect(container.querySelectorAll('.recharts-reference-area')).toHaveLength(2)
})
