import { useState } from 'react'
import { api } from '../api'
import { HeatMap } from '../components/HeatMap'
import { Status } from '../components/Status'
import { metricName } from '../format'
import { useAsync } from '../hooks'

export function MapPage() {
  const [designation, setDesignation] = useState('')
  const [metric, setMetric] = useState('TV')
  const options = useAsync(() => api.filterOptions(), 'filters')
  const query = { designation_name: designation, metric, limit: 1000 }
  const parks = useAsync(() => api.listParks(query), JSON.stringify(query))

  const info = options.data?.metrics.find((m) => m.metric === metric)
  const metricLabel = info ? metricName(info) : metric

  return (
    <section>
      <h1>Map</h1>
      <div className="filters">
        <label>
          Designation
          <select value={designation} onChange={(e) => setDesignation(e.target.value)}>
            <option value="">All</option>
            {options.data?.designation_names.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label>
          Metric
          <select value={metric} onChange={(e) => setMetric(e.target.value)}>
            {(options.data?.metrics ?? [{ metric: 'TV', description: 'Total Visits' }]).map((m) => (
              <option key={m.metric} value={m.metric}>
                {metricName(m)}
              </option>
            ))}
          </select>
        </label>
        <div className="legend" aria-label="Color scale">
          <span>Low</span>
          <span className="legend-bar" />
          <span>High</span>
          <span className="legend-none">No data</span>
        </div>
      </div>
      <Status loading={parks.loading} error={parks.error} />
      {parks.data && (
        <>
          <p className="muted">
            {parks.data.items.length} parks, {metricLabel} summed for {parks.data.year}.
          </p>
          <HeatMap parks={parks.data.items} />
        </>
      )}
    </section>
  )
}
