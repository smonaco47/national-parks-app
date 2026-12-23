import type {
  Anomaly,
  AnomalyList,
  FilterOptions,
  MetricList,
  ParkList,
  ParkSummary,
  Resolution,
} from './types'

const BASE = import.meta.env.VITE_API_BASE ?? '/api'

type Params = Record<string, string | number | boolean | undefined>

async function request<T>(path: string, init?: RequestInit, params: Params = {}): Promise<T> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.size ? `?${query}` : ''
  const response = await (init ? fetch(`${BASE}${path}${qs}`, init) : fetch(`${BASE}${path}${qs}`))
  if (!response.ok) throw new Error(`Request failed: ${response.status}`)
  return response.json() as Promise<T>
}

const get = <T>(path: string, params: Params = {}) => request<T>(path, undefined, params)

export const api = {
  listParks: (params: Params) => get<ParkList>('/parks', { has_metrics: true, ...params }),
  filterOptions: () => get<FilterOptions>('/parks/filters'),
  parkSummary: (params: Params) => get<ParkSummary>('/parks/summary', params),
  parkMetrics: (unitCode: string, metric?: string) =>
    get<MetricList>(`/parks/${encodeURIComponent(unitCode)}/metrics`, { metric, limit: 10000 }),
  listAnomalies: (params: Params) => get<AnomalyList>('/anomalies', params),
  resolveAnomaly: (
    anomaly: Pick<Anomaly, 'unit_code' | 'metric' | 'year'>,
    resolution: Resolution,
    reason: string,
  ) =>
    request<Anomaly>(
      `/anomalies/${encodeURIComponent(anomaly.unit_code)}/${encodeURIComponent(anomaly.metric)}/${anomaly.year}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolution, reason }),
      },
    ),
}
