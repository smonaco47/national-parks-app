import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../api'
import { filterOptions, makeAnomaly } from '../fixtures'
import { QualityPage } from './QualityPage'

vi.mock('../api')
vi.mock('../components/ReviewPanel', () => ({
  ReviewPanel: ({
    anomaly,
    onSaved,
    onClose,
  }: {
    anomaly: { park_name: string; year: number }
    onSaved: (a: unknown) => void
    onClose: () => void
  }) => (
    <div>
      reviewing {anomaly.park_name} {anomaly.year}
      <button onClick={() => onSaved(makeAnomaly({ year: 2018, resolution: 'data error' }))}>
        save
      </button>
      <button onClick={onClose}>close</button>
    </div>
  ),
}))

const open = makeAnomaly()
const resolved = makeAnomaly({
  unit_code: 'ZION',
  park_name: 'Zion National Park',
  year: 2010,
  type: 'missing',
  change: null,
  resolution: 'park closure',
})

const list = (items = [open, resolved], total = 2) => ({ total, items })
const lastQuery = () => vi.mocked(api.listAnomalies).mock.lastCall?.[0]

const renderPage = () =>
  render(
    <MemoryRouter>
      <QualityPage />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.mocked(api.filterOptions).mockResolvedValue(filterOptions)
  vi.mocked(api.listAnomalies).mockResolvedValue(list())
})

it('lists the anomalies that need review first', async () => {
  renderPage()
  const table = await screen.findByRole('table')
  expect(lastQuery()).toMatchObject({ status: 'open', limit: 25, offset: 0 })
  expect(within(table).getByRole('link', { name: 'Acadia National Park' })).toHaveAttribute(
    'href',
    '/parks/ACAD',
  )
  expect(within(table).getByText('Sharp drop')).toBeInTheDocument()
  expect(within(table).getByText('-50%')).toBeInTheDocument()
  expect(within(table).getByText('-')).toBeInTheDocument() // the missing year has no size
  expect(within(table).getByText('Needs review')).toBeInTheDocument()
  expect(within(table).getByText('Park closure')).toBeInTheDocument()
  expect(within(table).getByText('Missing year')).toBeInTheDocument()
  expect(screen.getByText('Page 1 of 1 (2 flagged)')).toBeInTheDocument()
})

it('shows an error and an empty state', async () => {
  vi.mocked(api.listAnomalies).mockRejectedValueOnce(new Error('boom'))
  const { unmount } = renderPage()
  expect(await screen.findByText(/boom/)).toBeInTheDocument()
  unmount()

  vi.mocked(api.listAnomalies).mockResolvedValue(list([], 0))
  renderPage()
  expect(await screen.findByText('Nothing to show.')).toBeInTheDocument()
})

it('filters by status, type and metric and goes back to the first page', async () => {
  const user = userEvent.setup()
  vi.mocked(api.listAnomalies).mockResolvedValue(list(undefined, 60))
  renderPage()
  await screen.findByRole('table')
  await waitFor(() =>
    expect(screen.getByRole('option', { name: 'Recreation Visits' })).toBeVisible(),
  )

  await user.click(screen.getByRole('button', { name: 'Next' }))
  await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 25 }))

  await user.selectOptions(screen.getByLabelText('Status'), 'resolved')
  await waitFor(() => expect(lastQuery()).toMatchObject({ status: 'resolved', offset: 0 }))
  await user.selectOptions(screen.getByLabelText('Anomaly type'), 'gap')
  await waitFor(() => expect(lastQuery()).toMatchObject({ type: 'gap' }))
  await user.selectOptions(screen.getByLabelText('Park type'), 'National Monument')
  await waitFor(() => expect(lastQuery()).toMatchObject({ designation_name: 'National Monument' }))
  await user.selectOptions(screen.getByLabelText('Metric'), 'TRV')
  await waitFor(() => expect(lastQuery()).toMatchObject({ metric: 'TRV' }))
})

it('searches by park name after a pause and goes back to the first page', async () => {
  const user = userEvent.setup()
  vi.mocked(api.listAnomalies).mockResolvedValue(list(undefined, 60))
  renderPage()
  await screen.findByRole('table')
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 25 }))

  await user.type(screen.getByLabelText('Park name'), 'zion')
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'zion', offset: 0 }))
  // typing does not search on every key, only the finished text
  const searched = vi.mocked(api.listAnomalies).mock.calls.map(([params]) => params.q)
  expect(searched).not.toContain('z')
  expect(searched).not.toContain('zi')

  await user.clear(screen.getByLabelText('Park name'))
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: '' }))
})

it('sorts by the severity of the change and goes back to the first page', async () => {
  const user = userEvent.setup()
  vi.mocked(api.listAnomalies).mockResolvedValue(list(undefined, 60))
  renderPage()
  await screen.findByRole('table')
  expect(lastQuery()).toMatchObject({ sort: 'year' })

  await user.click(screen.getByRole('button', { name: 'Next' }))
  await waitFor(() => expect(lastQuery()).toMatchObject({ offset: 25 }))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'Change %')
  await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'severity', offset: 0 }))
  await user.selectOptions(screen.getByLabelText('Sort by'), 'Newest year')
  await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'year' }))
})

it('pages through the results', async () => {
  const user = userEvent.setup()
  vi.mocked(api.listAnomalies).mockResolvedValue(list(undefined, 60))
  renderPage()
  expect(await screen.findByText('Page 1 of 3 (60 flagged)')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('Page 2 of 3 (60 flagged)')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Previous' }))
  expect(await screen.findByText('Page 1 of 3 (60 flagged)')).toBeInTheDocument()
})

it('opens the review panel for a row and reloads the list after a save', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(
    await screen.findByRole('button', { name: 'Review Acadia National Park Total Visits 2018' }),
  )
  expect(screen.getByText('reviewing Acadia National Park 2018')).toBeInTheDocument()
  expect(within(screen.getByRole('table')).getByText('Needs review').closest('tr')).toHaveClass(
    'flagged',
  )

  const calls = vi.mocked(api.listAnomalies).mock.calls.length
  await user.click(screen.getByRole('button', { name: 'save' }))
  await waitFor(() => expect(vi.mocked(api.listAnomalies).mock.calls.length).toBe(calls + 1))
})

it('closes the side panel with its button or the Escape key', async () => {
  const user = userEvent.setup()
  renderPage()
  const review = await screen.findByRole('button', {
    name: 'Review Acadia National Park Total Visits 2018',
  })

  await user.click(review)
  await user.click(screen.getByRole('button', { name: 'close' }))
  expect(screen.queryByText(/reviewing/)).not.toBeInTheDocument()

  await user.click(review)
  await user.keyboard('a') // other keys do nothing
  expect(screen.getByText(/reviewing/)).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByText(/reviewing/)).not.toBeInTheDocument()
})

it('lets a resolved anomaly be edited', async () => {
  const user = userEvent.setup()
  renderPage()
  await user.click(
    await screen.findByRole('button', { name: 'Edit Zion National Park Total Visits 2010' }),
  )
  expect(screen.getByText('reviewing Zion National Park 2010')).toBeInTheDocument()
})
