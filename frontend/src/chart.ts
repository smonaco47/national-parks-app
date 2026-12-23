import type { MetricPoint } from './types'

export interface TimeWindow {
  label: string
  years: number | null // null = all data
}

export const WINDOWS: TimeWindow[] = [
  { label: '1 year', years: 1 },
  { label: '5 years', years: 5 },
  { label: '10 years', years: 10 },
  { label: '25 years', years: 25 },
  { label: 'All', years: null },
]

export type ChartRow = { date: string } & Record<string, number | string>

const monthIndex = (p: { year: number; month: number }) => p.year * 12 + p.month - 1

/** Merge per-metric monthly series into rows keyed by month, limited to the trailing window. */
export function buildChartData(
  series: Record<string, MetricPoint[]>,
  years: number | null,
): ChartRow[] {
  const points = Object.values(series).flat()
  if (points.length === 0) return []
  const latest = Math.max(...points.map(monthIndex))
  const earliest = years === null ? -Infinity : latest - years * 12 + 1

  const rows = new Map<number, ChartRow>()
  for (const point of points) {
    const index = monthIndex(point)
    if (index < earliest) continue
    const date = `${point.year}-${String(point.month).padStart(2, '0')}`
    const row = rows.get(index) ?? { date }
    row[point.metric] = point.value
    rows.set(index, row)
  }
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => row)
}

/** First and last chart dates inside `year`, or null if the chart has no data that year. */
export function yearSpan(data: ChartRow[], year: number): [string, string] | null {
  const dates = data.map((row) => row.date).filter((date) => date.startsWith(`${year}-`))
  return dates.length ? [dates[0], dates[dates.length - 1]] : null
}

export interface RawYear {
  year: number
  months: (number | null)[] // 12 entries, null where nothing was reported
  total: number
}

/** One row per year from `from` to `to`, with the 12 monthly values and their sum. */
export function rawDataRows(points: MetricPoint[], from: number, to: number): RawYear[] {
  const rows: RawYear[] = []
  for (let year = from; year <= to; year++) {
    const months: (number | null)[] = Array(12).fill(null)
    for (const point of points) {
      if (point.year === year) months[point.month - 1] = point.value
    }
    rows.push({ year, months, total: months.reduce<number>((sum, v) => sum + (v ?? 0), 0) })
  }
  return rows
}

export const SERIES_COLORS = ['#166534', '#d97706', '#2563eb', '#dc2626', '#9333ea', '#0891b2']

/** Blue (low) to red (high) on a log scale; non-positive values map to the low end. */
export function heatColor(value: number, min: number, max: number): string {
  const log = (v: number) => Math.log10(Math.max(v, 1))
  const span = log(max) - log(min)
  const t = span > 0 ? (log(value) - log(min)) / span : 0
  return `hsl(${Math.round((1 - Math.min(Math.max(t, 0), 1)) * 240)}, 80%, 48%)`
}
