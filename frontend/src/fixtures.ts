import type { Anomaly, FilterOptions, ParkStatus, ParkWithValue } from './types'

export const makePark = (overrides: Partial<ParkWithValue> = {}): ParkWithValue => ({
  unit_code: 'ACAD',
  unit_name: 'Acadia',
  full_name: 'Acadia National Park',
  designation_code: 'NP',
  designation_name: 'National Park',
  lifecycle: 'Active',
  region: 'NER',
  region_name: 'Northeast Region',
  states: ['ME'],
  west: -68.6,
  east: -68.0,
  north: 44.4,
  south: 44.0,
  center_lat: 44.2,
  center_lon: -68.3,
  value: 1234567,
  ...overrides,
})

export const makeAnomaly = (overrides: Partial<Anomaly> = {}): Anomaly => ({
  unit_code: 'ACAD',
  park_name: 'Acadia National Park',
  metric: 'TV',
  metric_name: 'Total Visits',
  year: 2018,
  type: 'drop',
  change: -0.5,
  resolution: null,
  reason: null,
  date_created: '2025-01-01T00:00:00',
  date_updated: '2025-01-01T00:00:00',
  ...overrides,
})

export const makeStatus = (overrides: Partial<ParkStatus> = {}): ParkStatus => ({
  unit_code: 'ACAD',
  park_name: 'Acadia National Park',
  designation_name: 'National Park',
  last_year: 2024,
  metrics: [{ metric: 'TV', description: 'Total Visits' }],
  ...overrides,
})

export const filterOptions: FilterOptions = {
  states: ['ME', 'CA'],
  designation_names: ['National Park', 'National Monument'],
  region_names: ['Northeast Region'],
  metrics: [
    { metric: 'TV', description: 'Total Visits' },
    { metric: 'TRV', description: 'Recreation Visits' },
  ],
}
