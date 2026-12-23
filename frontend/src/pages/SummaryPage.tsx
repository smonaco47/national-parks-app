import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Status } from '../components/Status'
import { metricName } from '../format'
import { useAsync, useDebounced } from '../hooks'
import type { ParkStatus } from '../types'

type Columns = 'metrics' | 'last' | 'count' | 'none'

interface SectionProps {
  title: string
  note: string
  rows: ParkStatus[]
  columns: Columns
  metricsLabel?: string
  collapsed?: boolean
}

function Section({
  title,
  note,
  rows,
  columns,
  metricsLabel = 'Metrics',
  collapsed,
}: SectionProps) {
  const table =
    rows.length === 0 ? (
      <p className="muted">None.</p>
    ) : (
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Park</th>
              <th>Type</th>
              {columns === 'last' && <th>Last reported</th>}
              {columns === 'count' && <th className="num">Metrics reported</th>}
              {(columns === 'metrics' || columns === 'last') && <th>{metricsLabel}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.unit_code}>
                <td>
                  <Link to={`/parks/${p.unit_code}`}>{p.park_name}</Link>
                </td>
                <td>{p.designation_name ?? '-'}</td>
                {columns === 'last' && <td>{p.last_year}</td>}
                {columns === 'count' && <td className="num">{p.metrics.length}</td>}
                {(columns === 'metrics' || columns === 'last') && (
                  <td>{p.metrics.map(metricName).join(', ')}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  const heading = `${title} (${rows.length})`
  return collapsed ? (
    <details>
      <summary>
        <h2>{heading}</h2>
      </summary>
      <p className="muted">{note}</p>
      {table}
    </details>
  ) : (
    <section>
      <h2>{heading}</h2>
      <p className="muted">{note}</p>
      {table}
    </section>
  )
}

export function SummaryPage() {
  const [draft, setDraft] = useState('')
  const [parkType, setParkType] = useState('')
  const q = useDebounced(draft)

  const options = useAsync(() => api.filterOptions(), 'options')
  const summary = useAsync(
    () => api.parkSummary({ q, designation_name: parkType }),
    `${q}:${parkType}`,
  )
  const data = summary.data

  return (
    <section>
      <h1>Park summary</h1>
      <p className="muted">
        Which parks are reporting, which are new and which have stopped
        {data?.latest_year ? `, as of ${data.latest_year}, the latest year in the data` : ''}. A
        park is reporting in a year when it has any non-zero value that year.
      </p>
      <div className="filters">
        <label>
          Park name
          <input
            type="search"
            placeholder="Search parks…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <label>
          Park type
          <select value={parkType} onChange={(e) => setParkType(e.target.value)}>
            <option value="">All</option>
            {options.data?.designation_names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Status loading={summary.loading} error={summary.error} />
      {data && (
        <>
          <Section
            title="New parks"
            note="Reporting for the first time in the latest year."
            rows={data.new_parks}
            columns="metrics"
            metricsLabel="Metrics started"
          />
          <Section
            title="New metrics"
            note="Parks that reported before and have a metric they have never reported until now."
            rows={data.new_metrics}
            columns="metrics"
            metricsLabel="New metrics"
          />
          <Section
            title="Stale parks"
            note="Reported before, with no data at all in the latest year. Newest first. This may mean data to go and get."
            rows={data.stale}
            columns="last"
            metricsLabel="Metrics last reported"
          />
          <Section
            title="Never reported"
            note="Parks with no data."
            rows={data.unreported}
            columns="none"
          />
          <Section
            title="Active parks"
            note="Everything else: reporting in the latest year and not new. A park can also be listed under new metrics."
            rows={data.active}
            columns="count"
            collapsed
          />
        </>
      )}
    </section>
  )
}
