import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../api'
import { filterOptions, makeStatus } from '../fixtures'
import type { ParkSummary } from '../types'
import { SummaryPage } from './SummaryPage'

vi.mock('../api')

const summary: ParkSummary = {
  latest_year: 2024,
  new_parks: [
    makeStatus({
      unit_code: 'NEWP',
      park_name: 'New Park',
      metrics: [
        { metric: 'TV', description: 'Total Visits' },
        { metric: 'XYZ', description: '' },
      ],
    }),
  ],
  new_metrics: [
    makeStatus({ metrics: [{ metric: 'TNRV', description: 'Non-Recreation Visits' }] }),
  ],
  active: [
    makeStatus(),
    makeStatus({ unit_code: 'ZION', park_name: 'Zion', designation_name: null }),
  ],
  stale: [
    makeStatus({
      unit_code: 'OLD',
      park_name: 'Old Park',
      last_year: 2019,
      metrics: [{ metric: 'TRV', description: 'Recreation Visits' }],
    }),
  ],
  unreported: [
    makeStatus({ unit_code: 'NONE', park_name: 'No Data Park', last_year: null, metrics: [] }),
  ],
}

const lastQuery = () => vi.mocked(api.parkSummary).mock.lastCall?.[0]

const renderPage = () =>
  render(
    <MemoryRouter>
      <SummaryPage />
    </MemoryRouter>,
  )

const section = (heading: string) =>
  screen.getByRole('heading', { name: heading }).closest('section')!

beforeEach(() => {
  vi.mocked(api.filterOptions).mockResolvedValue(filterOptions)
  vi.mocked(api.parkSummary).mockResolvedValue(summary)
})

it('shows the parks in their sections with counts', async () => {
  renderPage()
  expect(await screen.findByRole('heading', { name: 'New parks (1)' })).toBeInTheDocument()
  expect(screen.getByText(/the latest year in the data/)).toHaveTextContent('as of 2024')

  const newParks = within(section('New parks (1)'))
  expect(newParks.getByRole('link', { name: 'New Park' })).toHaveAttribute('href', '/parks/NEWP')
  expect(newParks.getByText('Total Visits, XYZ')).toBeInTheDocument() // no description: the code

  const newMetrics = within(section('New metrics (1)'))
  expect(newMetrics.getByText('Non-Recreation Visits')).toBeInTheDocument()

  const stale = within(section('Stale parks (1)'))
  expect(stale.getByText('2019')).toBeInTheDocument()
  expect(stale.getByText('Recreation Visits')).toBeInTheDocument()

  const never = within(section('Never reported (1)'))
  expect(never.getByRole('link', { name: 'No Data Park' })).toBeInTheDocument()
  expect(never.queryByText('Last reported')).not.toBeInTheDocument()
})

it('lists the active parks with how many metrics each reports', async () => {
  renderPage()
  await screen.findByRole('heading', { name: 'Active parks (2)' })
  const active = within(
    screen.getByRole('heading', { name: 'Active parks (2)' }).closest('details')!,
  )
  expect(active.getByRole('link', { name: 'Acadia National Park' })).toBeInTheDocument()
  expect(active.getByText('-')).toBeInTheDocument() // no park type
  expect(active.getAllByText('1')).toHaveLength(2)
})

it('says so when a section is empty or there is no data', async () => {
  vi.mocked(api.parkSummary).mockResolvedValue({
    latest_year: null,
    new_parks: [],
    new_metrics: [],
    active: [],
    stale: [],
    unreported: [],
  })
  renderPage()
  expect(await screen.findByRole('heading', { name: 'New parks (0)' })).toBeInTheDocument()
  expect(screen.getAllByText('None.')).toHaveLength(5)
  expect(screen.queryByText(/the latest year in the data/)).not.toBeInTheDocument()
})

it('shows an error', async () => {
  vi.mocked(api.parkSummary).mockRejectedValue(new Error('boom'))
  renderPage()
  expect(await screen.findByText(/boom/)).toBeInTheDocument()
})

it('filters by park type and, after a pause, by park name', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByRole('heading', { name: 'New parks (1)' })
  expect(lastQuery()).toMatchObject({ q: '', designation_name: '' })
  await waitFor(() =>
    expect(screen.getByRole('option', { name: 'National Monument' })).toBeInTheDocument(),
  )

  await user.selectOptions(screen.getByLabelText('Park type'), 'National Monument')
  await waitFor(() => expect(lastQuery()).toMatchObject({ designation_name: 'National Monument' }))

  await user.type(screen.getByLabelText('Park name'), 'zion')
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'zion' }))
  const searched = vi.mocked(api.parkSummary).mock.calls.map(([params]) => params.q)
  expect(searched).not.toContain('z') // typing does not search on every key
})
