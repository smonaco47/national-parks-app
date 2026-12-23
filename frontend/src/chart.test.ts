import { buildChartData, heatColor, rawDataRows, yearSpan } from './chart'
import type { MetricPoint } from './types'

const point = (metric: string, year: number, month: number, value: number): MetricPoint => ({
  metric,
  description: null,
  year,
  month,
  value,
})

describe('buildChartData', () => {
  const series = {
    TV: [point('TV', 2020, 1, 1), point('TV', 2023, 12, 2), point('TV', 2024, 1, 3)],
    TRV: [point('TRV', 2024, 1, 9)],
  }

  it('returns nothing without data', () => {
    expect(buildChartData({}, null)).toEqual([])
  })

  it('merges metrics by month and sorts by date', () => {
    expect(buildChartData(series, null)).toEqual([
      { date: '2020-01', TV: 1 },
      { date: '2023-12', TV: 2 },
      { date: '2024-01', TV: 3, TRV: 9 },
    ])
  })

  it('limits to the trailing window ending at the latest month', () => {
    expect(buildChartData(series, 1).map((r) => r.date)).toEqual(['2023-12', '2024-01'])
    expect(buildChartData(series, 5).map((r) => r.date)).toHaveLength(3)
  })
})

describe('yearSpan', () => {
  const rows = [{ date: '2023-12' }, { date: '2024-01' }, { date: '2024-02' }]

  it('returns the first and last chart dates in the year', () => {
    expect(yearSpan(rows, 2024)).toEqual(['2024-01', '2024-02'])
  })

  it('returns null when the year is not on the chart', () => {
    expect(yearSpan(rows, 2020)).toBeNull()
  })
})

describe('rawDataRows', () => {
  it('lays out 12 months per year, with null for unreported months', () => {
    const rows = rawDataRows([point('TV', 2020, 1, 5), point('TV', 2020, 12, 7)], 2019, 2020)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({ year: 2019, months: Array(12).fill(null), total: 0 })
    expect(rows[1].months[0]).toBe(5)
    expect(rows[1].months[11]).toBe(7)
    expect(rows[1].months[5]).toBeNull()
    expect(rows[1].total).toBe(12)
  })
})

describe('heatColor', () => {
  it('goes from blue (low) to red (high)', () => {
    expect(heatColor(1, 1, 1000)).toBe('hsl(240, 80%, 48%)')
    expect(heatColor(1000, 1, 1000)).toBe('hsl(0, 80%, 48%)')
  })

  it('handles a flat range and non-positive values', () => {
    expect(heatColor(5, 5, 5)).toBe('hsl(240, 80%, 48%)')
    expect(heatColor(-3, 1, 1000)).toBe('hsl(240, 80%, 48%)')
  })
})
