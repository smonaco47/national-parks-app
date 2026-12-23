import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { api } from '../api'
import type { ChartRow } from '../chart'
import { makeAnomaly, makePark } from '../fixtures'
import type { Anomaly, MetricInfo, MetricPoint } from '../types'
import { ParkDetailPage } from './ParkDetailPage'

vi.mock('../api')
vi.mock('../components/DetailMap', () => ({ DetailMap: () => <div data-testid="map" /> }))
vi.mock('../components/MetricChart', () => ({
  MetricChart: ({
    data,
    metrics,
    notes,
  }: {
    data: ChartRow[]
    metrics: MetricInfo[]
    notes: Anomaly[]
  }) => (
    <div data-testid="chart" data-notes={notes.map((n) => `${n.metric}${n.year}`).join(',')}>
      {metrics.map((m) => m.metric).join(',')} | {data.map((r) => r.date).join(',')}
    </div>
  ),
}))

const point = (metric: string, year: number, value = 1): MetricPoint => ({
  metric,
  description: null,
  year,
  month: 1,
  value,
})

const available: MetricInfo[] = [
  { metric: 'TV', description: 'Total Visits' },
  { metric: 'TRV', description: 'Recreation Visits' },
]

const renderPage = (code = 'ACAD') =>
  render(
    <MemoryRouter initialEntries={[`/parks/${code}`]}>
      <Routes>
        <Route path="/parks/:unitCode" element={<ParkDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.mocked(api.parkMetrics).mockImplementation((_code, metric) =>
    Promise.resolve({
      park: makePark(),
      total: 2,
      available_metrics: available,
      anomalies: [],
      items: metric === 'TRV' ? [point('TRV', 2024)] : [point('TV', 2010), point('TV', 2024)],
    }),
  )
})

it('shows all park info, the map and the chart', async () => {
  renderPage()
  expect(await screen.findByRole('heading', { name: 'Acadia National Park' })).toBeInTheDocument()
  expect(screen.getByRole('rowheader', { name: 'Region code' })).toBeInTheDocument()
  expect(screen.getByText('Northeast Region')).toBeInTheDocument()
  expect(screen.getByText('-68.3')).toBeInTheDocument()
  expect(screen.getByText('ME')).toBeInTheDocument()
  expect(screen.getByTestId('map')).toBeInTheDocument()
  expect(await screen.findByTestId('chart')).toHaveTextContent('TV | 2010-01,2024-01')
})

it('links to the NPS count procedure changes for the park', async () => {
  renderPage()
  const link = await screen.findByRole('link', { name: /count procedure changes/ })
  expect(link).toHaveAttribute(
    'href',
    expect.stringMatching(/Count%20Procedure%20Changes\?Park=ACAD$/),
  )
  expect(link).toHaveAttribute('target', '_blank')
})

it('shows - for missing fields', async () => {
  vi.mocked(api.parkMetrics).mockResolvedValue({
    park: makePark({ full_name: null, unit_name: null, west: null }),
    total: 0,
    available_metrics: [],
    anomalies: [],
    items: [],
  })
  renderPage()
  expect(await screen.findByRole('heading', { name: 'ACAD' })).toBeInTheDocument()
  expect(screen.getAllByText('-').length).toBeGreaterThan(0)
})

it('only offers metrics the park has data for', async () => {
  renderPage()
  await screen.findByTestId('chart')
  // the park has only two of the fifteen metrics
  expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  expect(screen.getByRole('checkbox', { name: 'Total Visits' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Recreation Visits' })).not.toBeChecked()
})

it('starts with the first available metric when total visits is missing', async () => {
  vi.mocked(api.parkMetrics).mockResolvedValue({
    park: makePark(),
    total: 1,
    available_metrics: [{ metric: 'TH', description: 'Total Visitor Hours' }],
    anomalies: [],
    items: [point('TH', 2024)],
  })
  renderPage()
  expect(await screen.findByTestId('chart')).toHaveTextContent('TH | 2024-01')
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
})

it('says so when the park has no metric data', async () => {
  vi.mocked(api.parkMetrics).mockResolvedValue({
    park: makePark(),
    total: 0,
    available_metrics: [],
    anomalies: [],
    items: [],
  })
  renderPage()
  expect(await screen.findByText('No metrics are reported for this park.')).toBeInTheDocument()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
})

it('shows an error when the park cannot be loaded', async () => {
  vi.mocked(api.parkMetrics).mockRejectedValue(new Error('Request failed: 404'))
  renderPage('NOPE')
  expect(await screen.findByText(/Request failed: 404/)).toBeInTheDocument()
})

it('adds and removes metrics from the chart', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByTestId('chart')
  await user.click(await screen.findByRole('checkbox', { name: 'Recreation Visits' }))
  await waitFor(() => expect(screen.getByTestId('chart')).toHaveTextContent('TV,TRV'))
  expect(api.parkMetrics).toHaveBeenCalledWith('ACAD', 'TRV')
  await user.click(screen.getByRole('checkbox', { name: 'Total Visits' }))
  await waitFor(() => expect(screen.getByTestId('chart')).toHaveTextContent(/^TRV \|/))
})

describe('data quality', () => {
  const withAnomalies = (anomalies: Anomaly[]) =>
    vi.mocked(api.parkMetrics).mockResolvedValue({
      park: makePark(),
      total: 1,
      available_metrics: available,
      anomalies,
      items: [point('TV', 2024)],
    })

  it('says nothing about quality when there are no anomalies', async () => {
    renderPage()
    await screen.findByTestId('chart')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Data notes' })).not.toBeInTheDocument()
  })

  it('shows that quality is under review while an anomaly is unresolved', async () => {
    withAnomalies([makeAnomaly({ year: 2018 }), makeAnomaly({ year: 2019 })])
    renderPage()
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Data quality is under review: 2 flagged years have not been checked yet.',
    )
    expect(screen.getByRole('list', { name: 'Data notes' })).toHaveTextContent('under review')
  })

  it('uses the singular for one unresolved year', async () => {
    withAnomalies([makeAnomaly()])
    renderPage()
    expect(await screen.findByRole('status')).toHaveTextContent('1 flagged year has not been')
  })

  it('shows the reason for resolved years but nothing for years marked correct', async () => {
    withAnomalies([
      makeAnomaly({ year: 2018, resolution: 'data error', reason: 'Counter was replaced' }),
      makeAnomaly({ year: 2019, resolution: 'correct' }),
    ])
    renderPage()
    const notes = await screen.findByRole('list', { name: 'Data notes' })
    expect(notes).toHaveTextContent('Data error — Counter was replaced')
    expect(notes).not.toHaveTextContent('2019')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(await screen.findByTestId('chart')).toHaveAttribute('data-notes', 'TV2018')
  })

  it('only marks the metrics that are on the chart', async () => {
    const user = userEvent.setup()
    withAnomalies([makeAnomaly({ metric: 'TRV', metric_name: 'Recreation Visits' })])
    renderPage()
    await screen.findByTestId('chart')
    expect(screen.getByTestId('chart')).toHaveAttribute('data-notes', '')
    await user.click(screen.getByRole('checkbox', { name: 'Recreation Visits' }))
    await waitFor(() =>
      expect(screen.getByTestId('chart')).toHaveAttribute('data-notes', 'TRV2018'),
    )
  })
})

it('limits the chart to a time window', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByTestId('chart')
  await user.selectOptions(screen.getByLabelText('Time window'), '1 year')
  expect(screen.getByTestId('chart')).toHaveTextContent('TV | 2024-01')
  expect(screen.getByTestId('chart')).not.toHaveTextContent('2010-01')
})
