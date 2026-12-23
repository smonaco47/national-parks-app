import {
  countProcedureUrl,
  formatChange,
  formatNumber,
  metricName,
  parkName,
  resolutionLabel,
  statusLabel,
  tooltipFormatter,
  typeLabel,
} from './format'
import { makeAnomaly, makePark } from './fixtures'

describe('parkName', () => {
  it('falls back from full name to name to unit code', () => {
    expect(parkName(makePark())).toBe('Acadia National Park')
    expect(parkName(makePark({ full_name: null }))).toBe('Acadia')
    expect(parkName(makePark({ full_name: null, unit_name: null }))).toBe('ACAD')
  })
})

it('formats chart tooltip values', () => {
  expect(tooltipFormatter(1500)).toBe('1,500')
  expect(tooltipFormatter('2500')).toBe('2,500')
})

describe('formatNumber', () => {
  it('formats numbers and shows - for missing values', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(null)).toBe('-')
    expect(formatNumber(undefined)).toBe('-')
  })
})

it('links to the NPS count procedure report for a park', () => {
  expect(countProcedureUrl('GATE')).toBe(
    'https://irma.nps.gov/Stats/SSRSReports/Park%20Specific%20Reports/Park%20Visitor%20Use%20and%20Count%20Procedure%20Changes?Park=GATE',
  )
  expect(countProcedureUrl('A/B')).toMatch(/Park=A%2FB$/)
})

it('formats the size of a change', () => {
  expect(formatChange(0.5)).toBe('+50%')
  expect(formatChange(-0.412)).toBe('-41%')
  expect(formatChange(6.1311)).toBe('+613%')
  expect(formatChange(12.5)).toBe('+1,250%')
  expect(formatChange(null)).toBe('-')
})

it('labels anomaly types, resolutions and statuses', () => {
  expect(typeLabel('missing')).toBe('Missing year')
  expect(resolutionLabel('weather/disaster')).toBe('Weather/disaster')
  expect(statusLabel(makeAnomaly())).toBe('Needs review')
  expect(statusLabel(makeAnomaly({ resolution: 'park closure' }))).toBe('Park closure')
})

it('names metrics by description, falling back to the code', () => {
  expect(metricName({ metric: 'TV', description: 'Total Visits' })).toBe('Total Visits')
  expect(metricName({ metric: 'TV', description: '' })).toBe('TV')
})
