import type { Anomaly, AnomalyType, MetricInfo, Park, Resolution } from './types'

/** Human-readable metric name, e.g. "Total Visits" (falls back to the code). */
export const metricName = (info: MetricInfo) => info.description || info.metric

export const parkName = (park: Park) => park.full_name ?? park.unit_name ?? park.unit_code

export const formatNumber = (value: number | null | undefined) =>
  value === null || value === undefined ? '-' : value.toLocaleString('en-US')

export const tooltipFormatter = (value: unknown) => formatNumber(Number(value))

const TYPE_LABELS: Record<AnomalyType, string> = {
  drop: 'Sharp drop',
  spike: 'Sharp spike',
  gap: 'Gap in months',
  missing: 'Missing year',
}

export const typeLabel = (type: AnomalyType) => TYPE_LABELS[type]

/** NPS report on how a park counts visitors and when its procedures changed. */
export const countProcedureUrl = (unitCode: string) =>
  'https://irma.nps.gov/Stats/SSRSReports/Park%20Specific%20Reports/' +
  `Park%20Visitor%20Use%20and%20Count%20Procedure%20Changes?Park=${encodeURIComponent(unitCode)}`

/** "data error" -> "Data error" */
export const resolutionLabel = (resolution: Resolution) =>
  resolution.charAt(0).toUpperCase() + resolution.slice(1)

/** 0.5 -> "+50%", -0.412 -> "-41%", null (gaps and missing years) -> "-" */
export const formatChange = (change: number | null) =>
  change === null
    ? '-'
    : `${change > 0 ? '+' : ''}${Math.round(change * 100).toLocaleString('en-US')}%`

export const statusLabel = (anomaly: Anomaly) =>
  anomaly.resolution ? resolutionLabel(anomaly.resolution) : 'Needs review'

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
