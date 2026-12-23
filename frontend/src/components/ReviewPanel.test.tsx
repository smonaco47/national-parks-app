import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '../api'
import { makeAnomaly, makePark } from '../fixtures'
import type { MetricPoint } from '../types'
import { ReviewPanel } from './ReviewPanel'

vi.mock('../api')

const point = (year: number, month: number, value: number): MetricPoint => ({
  metric: 'TV',
  description: null,
  year,
  month,
  value,
})

beforeEach(() => {
  vi.mocked(api.parkMetrics).mockResolvedValue({
    park: makePark(),
    total: 3,
    available_metrics: [],
    anomalies: [],
    items: [point(2017, 1, 100), point(2018, 1, 40), point(2018, 12, 60)],
  })
})

it('shows the raw monthly data around the flagged year', async () => {
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={vi.fn()} />)
  expect(
    screen.getByRole('heading', { name: 'Acadia National Park: Total Visits, 2018' }),
  ).toBeInTheDocument()
  expect(api.parkMetrics).toHaveBeenCalledWith('ACAD', 'TV')

  const flagged = (await screen.findByRole('rowheader', { name: '2018' })).closest('tr')!
  expect(flagged).toHaveClass('flagged')
  expect(within(flagged).getByText('40')).toBeInTheDocument()
  expect(within(flagged).getByText('60')).toBeInTheDocument()
  expect(within(flagged).getAllByText('100')).toHaveLength(1) // the total of 40 + 60
  // 3 years before through 1 year after
  expect(screen.getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
    '2015',
    '2016',
    '2017',
    '2018',
    '2019',
  ])
})

it('links to the NPS count procedure changes for the park', () => {
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={vi.fn()} />)
  expect(screen.getByRole('link', { name: /count procedure changes/ })).toHaveAttribute(
    'href',
    expect.stringMatching(/Count%20Procedure%20Changes\?Park=ACAD$/),
  )
})

it('closes from the close button', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={onClose} />)
  await user.click(screen.getByRole('button', { name: 'Close review' }))
  expect(onClose).toHaveBeenCalled()
})

it('shows an error when the raw data cannot be loaded', async () => {
  vi.mocked(api.parkMetrics).mockRejectedValue(new Error('boom'))
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={vi.fn()} />)
  expect(await screen.findByText(/boom/)).toBeInTheDocument()
})

it('saves a resolution with its reason', async () => {
  const user = userEvent.setup()
  const onSaved = vi.fn()
  const saved = makeAnomaly({ resolution: 'data error', reason: 'Counter replaced' })
  vi.mocked(api.resolveAnomaly).mockResolvedValue(saved)
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={onSaved} onClose={vi.fn()} />)

  const save = screen.getByRole('button', { name: 'Save resolution' })
  expect(save).toBeDisabled() // nothing chosen yet
  await user.selectOptions(screen.getByLabelText('Resolution'), 'data error')
  await user.type(screen.getByLabelText(/Notes/), 'Counter replaced')
  await user.click(save)

  expect(api.resolveAnomaly).toHaveBeenCalledWith(
    expect.objectContaining({ unit_code: 'ACAD', metric: 'TV', year: 2018 }),
    'data error',
    'Counter replaced',
  )
  expect(onSaved).toHaveBeenCalledWith(saved)
})

it('can mark the data as correct', async () => {
  const user = userEvent.setup()
  vi.mocked(api.resolveAnomaly).mockResolvedValue(makeAnomaly({ resolution: 'correct' }))
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={vi.fn()} />)
  await user.selectOptions(screen.getByLabelText('Resolution'), 'correct')
  await user.click(screen.getByRole('button', { name: 'Save resolution' }))
  expect(api.resolveAnomaly).toHaveBeenCalledWith(expect.anything(), 'correct', '')
})

it('shows the current resolution so it can be edited', () => {
  render(
    <ReviewPanel
      anomaly={makeAnomaly({ resolution: 'park closure', reason: 'Closed for repairs' })}
      onSaved={vi.fn()}
      onClose={vi.fn()}
    />,
  )
  expect(screen.getByLabelText('Resolution')).toHaveValue('park closure')
  expect(screen.getByLabelText(/Notes/)).toHaveValue('Closed for repairs')
  expect(screen.getByRole('button', { name: 'Update resolution' })).toBeEnabled()
})

it('shows an error when saving fails and lets the user try again', async () => {
  const user = userEvent.setup()
  vi.mocked(api.resolveAnomaly).mockRejectedValueOnce(new Error('Request failed: 500'))
  const onSaved = vi.fn()
  render(
    <ReviewPanel
      anomaly={makeAnomaly({ resolution: 'data error' })}
      onSaved={onSaved}
      onClose={vi.fn()}
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Update resolution' }))
  expect(await screen.findByText(/Request failed: 500/)).toBeInTheDocument()
  expect(onSaved).not.toHaveBeenCalled()

  vi.mocked(api.resolveAnomaly).mockResolvedValue(makeAnomaly({ resolution: 'data error' }))
  await user.click(screen.getByRole('button', { name: 'Update resolution' }))
  expect(onSaved).toHaveBeenCalled()
  expect(screen.queryByText(/Request failed/)).not.toBeInTheDocument()
})

it('ignores a submit when no resolution is chosen', async () => {
  const user = userEvent.setup()
  render(<ReviewPanel anomaly={makeAnomaly()} onSaved={vi.fn()} onClose={vi.fn()} />)
  await user.type(screen.getByLabelText(/Notes/), '{Enter}')
  // Enter in a textarea only adds a newline, so submit the form directly.
  screen.getByRole('button', { name: 'Save resolution' }).closest('form')!.requestSubmit()
  expect(api.resolveAnomaly).not.toHaveBeenCalled()
})
