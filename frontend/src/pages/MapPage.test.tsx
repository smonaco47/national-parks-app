import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { api } from '../api'
import { filterOptions, makePark } from '../fixtures'
import { MapPage } from './MapPage'

vi.mock('../api')
vi.mock('../components/HeatMap', () => ({
  HeatMap: ({ parks }: { parks: unknown[] }) => (
    <div data-testid="heatmap">{parks.length} markers</div>
  ),
}))

const lastQuery = () => vi.mocked(api.listParks).mock.lastCall?.[0]

beforeEach(() => {
  vi.mocked(api.filterOptions).mockResolvedValue(filterOptions)
  vi.mocked(api.listParks).mockResolvedValue({
    total: 1,
    metric: 'TV',
    year: 2024,
    items: [makePark()],
  })
})

it('loads all parks for the heat map', async () => {
  render(<MapPage />)
  expect(await screen.findByTestId('heatmap')).toHaveTextContent('1 markers')
  expect(lastQuery()).toMatchObject({ metric: 'TV', limit: 1000 })
  expect(await screen.findByText(/Total Visits summed for 2024/)).toBeInTheDocument()
})

it('reloads when the designation or metric changes', async () => {
  const user = userEvent.setup()
  render(<MapPage />)
  await screen.findByTestId('heatmap')
  await waitFor(() =>
    expect(screen.getByRole('option', { name: 'National Monument' })).toBeInTheDocument(),
  )
  await user.selectOptions(screen.getByLabelText('Designation'), 'National Monument')
  await waitFor(() => expect(lastQuery()).toMatchObject({ designation_name: 'National Monument' }))
  await user.selectOptions(screen.getByLabelText('Metric'), 'TRV')
  await waitFor(() => expect(lastQuery()).toMatchObject({ metric: 'TRV' }))
})
