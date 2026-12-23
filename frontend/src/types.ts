export interface Park {
  unit_code: string
  unit_name: string | null
  full_name: string | null
  designation_code: string | null
  designation_name: string | null
  lifecycle: string | null
  region: string | null
  region_name: string | null
  states: string[]
  west: number | null
  east: number | null
  north: number | null
  south: number | null
  center_lat: number | null
  center_lon: number | null
}

export interface ParkWithValue extends Park {
  value: number | null
}

export interface ParkList {
  total: number
  metric: string
  year: number
  items: ParkWithValue[]
}

export interface MetricInfo {
  metric: string
  description: string
}

export interface FilterOptions {
  states: string[]
  designation_names: string[]
  region_names: string[]
  metrics: MetricInfo[]
}

export interface MetricPoint {
  metric: string
  description: string | null
  year: number
  month: number
  value: number
}

export type AnomalyType = 'drop' | 'spike' | 'gap' | 'missing'

export const RESOLUTIONS = [
  'data computation change',
  'park closure',
  'weather/disaster',
  'data error',
  'correct',
] as const

export type Resolution = (typeof RESOLUTIONS)[number]

export interface Anomaly {
  unit_code: string
  park_name: string
  metric: string
  metric_name: string
  year: number
  type: AnomalyType
  change: number | null // spikes and drops: fraction vs the 3-year average, 0.5 = +50%
  resolution: Resolution | null // null = not reviewed yet
  reason: string | null
  date_created: string
  date_updated: string
}

export interface AnomalyList {
  total: number
  items: Anomaly[]
}

export type AnomalyStatus = 'open' | 'resolved' | 'all'

export type AnomalySort = 'year' | 'severity'

export interface MetricList {
  park: Park
  total: number
  available_metrics: MetricInfo[]
  anomalies: Anomaly[]
  items: MetricPoint[]
}

export interface ParkStatus {
  unit_code: string
  park_name: string
  designation_name: string | null
  last_year: number | null // null = the park never reported
  metrics: MetricInfo[]
}

export interface ParkSummary {
  latest_year: number | null
  new_parks: ParkStatus[]
  new_metrics: ParkStatus[]
  active: ParkStatus[]
  stale: ParkStatus[]
  unreported: ParkStatus[]
}

export type Sort = 'name' | 'value_asc' | 'value_desc'
