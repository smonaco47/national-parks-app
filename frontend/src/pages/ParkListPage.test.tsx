import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../api'
import { filterOptions, makePark } from '../fixtures'
import { ParkListPage } from './ParkListPage'

vi.mock('../api')

const zion = makePark({
  unit_code: 'ZION',
  full_name: null,
  unit_name: 'Zion',
  value: null,
  states: [],
  designation_name: null,
  region_name: null,
})

const list = (items = [makePark(), zion], total = 2) => ({
  total,
  metric: 'TV',
  year: 2024,
  items,
})

const renderPage = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ParkListPage />
    </MemoryRouter>,
  )

const lastQuery = () => vi.mocked(api.listParks).mock.lastCall?.[0]

beforeEach(() => {
  vi.mocked(api.filterOptions).mockResolvedValue(filterOptions)
  vi.mocked(api.listParks).mockResolvedValue(list())
})

it('shows parks with visits, using - when there is no data', async () => {
  renderPage()
  expect(await screen.findByRole('link', { name: 'Acadia National Park' })).toHaveAttribute(
    'href',
    '/parks/ACAD',
  )
  expect(screen.getByText('1,234,567')).toBeInTheDocument()
  expect(within(screen.getByRole('table')).getByText('ME')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Zion' })).toBeInTheDocument()
  expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(4)
  expect(screen.getByRole('button', { name: /Total visits \(2024\)/ })).toBeInTheDocument()
})

it('shows an error', async () => {
  vi.mocked(api.listParks).mockRejectedValueOnce(new Error('boom'))
  renderPage()
  expect(await screen.findByText(/boom/)).toBeInTheDocument()
})

it('shows a message when nothing matches', async () => {
  vi.mocked(api.listParks).mockResolvedValue(list([], 0))
  renderPage()
  expect(await screen.findByText('No parks match your search.')).toBeInTheDocument()
})

it('applies filters from the selects and resets paging', async () => {
  const user = userEvent.setup()
  renderPage('/?page=2')
  await screen.findByText('Acadia National Park')
  await waitFor(() => expect(screen.getByRole('option', { name: 'CA' })).toBeInTheDocument())

  await user.selectOptions(screen.getByLabelText('State'), 'CA')
  await user.selectOptions(screen.getByLabelText('Designation'), 'National Park')
  await user.selectOptions(screen.getByLabelText('Region'), 'Northeast Region')
  await waitFor(() =>
    expect(lastQuery()).toMatchObject({
      state: 'CA',
      designation_name: 'National Park',
      region_name: 'Northeast Region',
      offset: 0,
    }),
  )
  await user.selectOptions(screen.getByLabelText('State'), '')
  await waitFor(() => expect(lastQuery()).toMatchObject({ state: '' }))
})

it('searches by name after a pause', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText('Acadia National Park')
  await user.type(screen.getByLabelText('Search'), 'zion')
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'zion' }))
})

it('toggles sorting by visits', async () => {
  const user = userEvent.setup()
  renderPage()
  await screen.findByText('Acadia National Park')
  await user.click(screen.getByRole('button', { name: /Total visits/ }))
  await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'value_desc' }))
  expect(screen.getByRole('button', { name: /▼/ })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Total visits/ }))
  await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'value_asc' }))
  expect(screen.getByRole('button', { name: /▲/ })).toBeInTheDocument()
})

it('paginates', async () => {
  const user = userEvent.setup()
  vi.mocked(api.listParks).mockResolvedValue(list(undefined, 60))
  renderPage()
  expect(await screen.findByText('Page 1 of 3 (60 parks)')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Next' }))
  expect(await screen.findByText('Page 2 of 3 (60 parks)')).toBeInTheDocument()
  expect(lastQuery()).toMatchObject({ offset: 25 })
  await user.click(screen.getByRole('button', { name: 'Previous' }))
  expect(await screen.findByText('Page 1 of 3 (60 parks)')).toBeInTheDocument()
})
