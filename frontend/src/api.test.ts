import { api } from './api'

const respond = (body: unknown, ok = true, status = 200) =>
  vi.fn().mockResolvedValue({ ok, status, json: () => Promise.resolve(body) })

afterEach(() => vi.unstubAllGlobals())

it('lists parks with query params, skipping empty ones', async () => {
  const fetchMock = respond({ items: [] })
  vi.stubGlobal('fetch', fetchMock)
  await api.listParks({ q: 'acadia', state: '', limit: 25 })
  expect(fetchMock).toHaveBeenCalledWith('/api/parks?has_metrics=true&q=acadia&limit=25')
})

it('fetches filter options', async () => {
  const fetchMock = respond({ states: [] })
  vi.stubGlobal('fetch', fetchMock)
  await api.filterOptions()
  expect(fetchMock).toHaveBeenCalledWith('/api/parks/filters')
})

it('fetches park metrics with the metric filter', async () => {
  const fetchMock = respond({ items: [] })
  vi.stubGlobal('fetch', fetchMock)
  await api.parkMetrics('AC/AD', 'TV')
  expect(fetchMock).toHaveBeenCalledWith('/api/parks/AC%2FAD/metrics?metric=TV&limit=10000')
})

it('lists anomalies with filters', async () => {
  const fetchMock = respond({ items: [] })
  vi.stubGlobal('fetch', fetchMock)
  await api.listAnomalies({ status: 'open', type: '', limit: 25, offset: 50 })
  expect(fetchMock).toHaveBeenCalledWith('/api/anomalies?status=open&limit=25&offset=50')
})

it('fetches the park summary with filters', async () => {
  const fetchMock = respond({ new_parks: [] })
  vi.stubGlobal('fetch', fetchMock)
  await api.parkSummary({ q: 'zion', designation_name: '' })
  expect(fetchMock).toHaveBeenCalledWith('/api/parks/summary?q=zion')
})

it('saves a resolution with PUT', async () => {
  const fetchMock = respond({ year: 2018 })
  vi.stubGlobal('fetch', fetchMock)
  await api.resolveAnomaly({ unit_code: 'AC/AD', metric: 'TV', year: 2018 }, 'data error', 'x')
  expect(fetchMock).toHaveBeenCalledWith('/api/anomalies/AC%2FAD/TV/2018', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resolution: 'data error', reason: 'x' }),
  })
})

it('throws on a failed response', async () => {
  vi.stubGlobal('fetch', respond({}, false, 404))
  await expect(api.filterOptions()).rejects.toThrow('Request failed: 404')
})
