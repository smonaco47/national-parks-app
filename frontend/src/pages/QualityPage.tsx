import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { ReviewPanel } from '../components/ReviewPanel'
import { Status } from '../components/Status'
import { formatChange, metricName, statusLabel, typeLabel } from '../format'
import { useAsync } from '../hooks'
import type { Anomaly, AnomalySort, AnomalyStatus, AnomalyType } from '../types'

const PAGE_SIZE = 25
const TYPES: AnomalyType[] = ['drop', 'spike', 'gap', 'missing']
const STATUSES: [AnomalyStatus, string][] = [
  ['open', 'Needs review'],
  ['resolved', 'Resolved'],
  ['all', 'All'],
]

const SORTS: [AnomalySort, string][] = [
  ['year', 'Newest year'],
  ['severity', 'Change %'],
]

const sameAnomaly = (a: Anomaly, b: Anomaly) =>
  a.unit_code === b.unit_code && a.metric === b.metric && a.year === b.year

export function QualityPage() {
  const [status, setStatus] = useState<AnomalyStatus>('open')
  const [type, setType] = useState('')
  const [metric, setMetric] = useState('')
  const [parkType, setParkType] = useState('')
  const [draft, setDraft] = useState('') // what is typed in the park name box
  const [q, setQ] = useState('') // the park name actually searched, set after a short pause
  const [sort, setSort] = useState<AnomalySort>('year')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Anomaly>()
  const [saves, setSaves] = useState(0) // bumped after each save to reload the list

  const options = useAsync(() => api.filterOptions(), 'options')
  const list = useAsync(
    () =>
      api.listAnomalies({
        status,
        type,
        metric,
        designation_name: parkType,
        q,
        sort,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
    `${status}:${type}:${metric}:${parkType}:${q}:${sort}:${page}:${saves}`,
  )

  useEffect(() => {
    if (draft === q) return
    const timer = setTimeout(() => {
      setQ(draft)
      setPage(0)
    }, 300)
    return () => clearTimeout(timer)
  }, [draft, q])

  // Changing a filter goes back to the first page.
  const filter = (apply: () => void) => {
    apply()
    setPage(0)
  }
  const saved = (anomaly: Anomaly) => {
    setSelected(anomaly)
    setSaves((n) => n + 1)
  }

  // Escape closes the side panel.
  const isOpen = selected !== undefined
  useEffect(() => {
    if (!isOpen) return
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setSelected(undefined)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [isOpen])

  const total = list.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section>
      <h1>Data quality</h1>
      <p className="muted">
        Years where a metric changed sharply, has a gap, or disappeared. Review each one and record
        why; the reason is shown on the park&apos;s chart.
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
          Status
          <select
            value={status}
            onChange={(e) => filter(() => setStatus(e.target.value as AnomalyStatus))}
          >
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Park type
          <select value={parkType} onChange={(e) => filter(() => setParkType(e.target.value))}>
            <option value="">All</option>
            {options.data?.designation_names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Anomaly type
          <select value={type} onChange={(e) => filter(() => setType(e.target.value))}>
            <option value="">All</option>
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {typeLabel(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Metric
          <select value={metric} onChange={(e) => filter(() => setMetric(e.target.value))}>
            <option value="">All</option>
            {options.data?.metrics.map((m) => (
              <option key={m.metric} value={m.metric}>
                {metricName(m)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Sort by
          <select
            value={sort}
            onChange={(e) => filter(() => setSort(e.target.value as AnomalySort))}
          >
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Status loading={list.loading} error={list.error} />
      {list.data &&
        (list.data.items.length === 0 ? (
          <p className="muted">Nothing to show.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Park</th>
                  <th>Metric</th>
                  <th>Type</th>
                  <th className="num">Change</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((a) => (
                  <tr
                    key={`${a.unit_code}:${a.metric}:${a.year}`}
                    className={selected && sameAnomaly(a, selected) ? 'flagged' : undefined}
                  >
                    <td>{a.year}</td>
                    <td>
                      <Link to={`/parks/${a.unit_code}`}>{a.park_name}</Link>
                    </td>
                    <td>{a.metric_name}</td>
                    <td>{typeLabel(a.type)}</td>
                    <td className="num">{formatChange(a.change)}</td>
                    <td>{statusLabel(a)}</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => setSelected(a)}
                        aria-label={`${a.resolution ? 'Edit' : 'Review'} ${a.park_name} ${a.metric_name} ${a.year}`}
                      >
                        {a.resolution ? 'Edit' : 'Review'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      <div className="pager">
        <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span>
          Page {page + 1} of {pages} ({total.toLocaleString('en-US')} flagged)
        </span>
        <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>

      {selected && (
        <ReviewPanel anomaly={selected} onSaved={saved} onClose={() => setSelected(undefined)} />
      )}
    </section>
  )
}
