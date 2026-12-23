import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { buildChartData, WINDOWS } from '../chart'
import { DataNotes } from '../components/DataNotes'
import { DetailMap } from '../components/DetailMap'
import { MetricChart } from '../components/MetricChart'
import { Status } from '../components/Status'
import { countProcedureUrl, metricName, parkName } from '../format'
import { useAsync } from '../hooks'
import type { Anomaly, MetricInfo, MetricPoint, Park } from '../types'

export const DEFAULT_METRIC = 'TV'

const FIELDS: [string, (p: Park) => string | number | null][] = [
  ['Unit code', (p) => p.unit_code],
  ['Name', (p) => p.unit_name],
  ['Full name', (p) => p.full_name],
  ['Designation', (p) => p.designation_name],
  ['Designation code', (p) => p.designation_code],
  ['Lifecycle', (p) => p.lifecycle],
  ['Region', (p) => p.region_name],
  ['Region code', (p) => p.region],
  ['States', (p) => p.states.join(', ')],
  ['Center latitude', (p) => p.center_lat],
  ['Center longitude', (p) => p.center_lon],
  ['West', (p) => p.west],
  ['East', (p) => p.east],
  ['North', (p) => p.north],
  ['South', (p) => p.south],
]

interface ChartProps {
  unitCode: string
  available: MetricInfo[] // only metrics this park has data for
  anomalies: Anomaly[] // flagged years for every metric of this park
}

function Chart({ unitCode, available, anomalies }: ChartProps) {
  const [selected, setSelected] = useState<string[]>(() => {
    const first = available.find((m) => m.metric === DEFAULT_METRIC) ?? available[0]
    return first ? [first.metric] : []
  })
  const [windowIndex, setWindowIndex] = useState(WINDOWS.length - 1)
  const series = useAsync(
    async () => {
      const results = await Promise.all(selected.map((m) => api.parkMetrics(unitCode, m)))
      return Object.fromEntries(selected.map((m, i) => [m, results[i].items])) as Record<
        string,
        MetricPoint[]
      >
    },
    `${unitCode}:${selected.join(',')}`,
  )

  const toggle = (metric: string) =>
    setSelected((current) =>
      current.includes(metric) ? current.filter((m) => m !== metric) : [...current, metric],
    )
  const chosen = available.filter((info) => selected.includes(info.metric))
  const underReview = anomalies.filter((a) => a.resolution === null)
  // Years marked "correct" are real data, so they get no indicator.
  const notes = anomalies.filter((a) => selected.includes(a.metric) && a.resolution !== 'correct')

  if (available.length === 0) return <p className="muted">No metrics are reported for this park.</p>

  return (
    <>
      {underReview.length > 0 && (
        <p className="review-banner" role="status">
          Data quality is under review: {underReview.length} flagged{' '}
          {underReview.length === 1 ? 'year has' : 'years have'} not been checked yet.
        </p>
      )}
      <div className="chart-controls">
        <label>
          Time window
          <select value={windowIndex} onChange={(e) => setWindowIndex(Number(e.target.value))}>
            {WINDOWS.map((w, i) => (
              <option key={w.label} value={i}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Metrics</legend>
          {available.map((info) => (
            <label key={info.metric} className="check">
              <input
                type="checkbox"
                checked={selected.includes(info.metric)}
                onChange={() => toggle(info.metric)}
              />
              {metricName(info)}
            </label>
          ))}
        </fieldset>
      </div>
      <Status loading={series.loading} error={series.error} />
      {series.data && (
        <MetricChart
          data={buildChartData(series.data, WINDOWS[windowIndex].years)}
          metrics={chosen}
          notes={notes}
        />
      )}
      <DataNotes notes={notes} />
    </>
  )
}

export function ParkDetailPage() {
  const { unitCode = '' } = useParams()
  const result = useAsync(() => api.parkMetrics(unitCode, DEFAULT_METRIC), unitCode)
  const { park, available_metrics: available, anomalies } = result.data ?? {}

  return (
    <section>
      <p>
        <Link to="/">← All parks</Link>
      </p>
      <Status loading={result.loading} error={result.error} />
      {park && available && anomalies && (
        <>
          <h1>{parkName(park)}</h1>
          <div className="detail-grid">
            <table className="info">
              <tbody>
                {FIELDS.map(([label, read]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{read(park) ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <DetailMap park={park} />
          </div>
          <h2>Metrics over time</h2>
          <p>
            <a href={countProcedureUrl(park.unit_code)} target="_blank" rel="noreferrer">
              NPS visitor use and count procedure changes for this park
            </a>
          </p>
          <Chart
            key={park.unit_code}
            unitCode={park.unit_code}
            available={available}
            anomalies={anomalies}
          />
        </>
      )}
    </section>
  )
}
