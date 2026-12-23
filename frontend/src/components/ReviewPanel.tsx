import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { rawDataRows } from '../chart'
import { countProcedureUrl, formatNumber, MONTHS, resolutionLabel, typeLabel } from '../format'
import { useAsync } from '../hooks'
import { RESOLUTIONS, type Anomaly, type Resolution } from '../types'
import { Status } from './Status'

const YEARS_BEFORE = 3
const YEARS_AFTER = 1

interface FormProps {
  anomaly: Anomaly
  onSaved: (saved: Anomaly) => void
}

function ResolutionForm({ anomaly, onSaved }: FormProps) {
  const [resolution, setResolution] = useState<Resolution | ''>(anomaly.resolution ?? '')
  const [reason, setReason] = useState(anomaly.reason ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<Error>()

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!resolution) return
    setSaving(true)
    setError(undefined)
    try {
      onSaved(await api.resolveAnomaly(anomaly, resolution, reason))
    } catch (e) {
      setError(e as Error)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="resolution-form" onSubmit={save}>
      <label>
        Resolution
        <select value={resolution} onChange={(e) => setResolution(e.target.value as Resolution)}>
          <option value="" disabled>
            Choose a reason…
          </option>
          {RESOLUTIONS.map((r) => (
            <option key={r} value={r}>
              {r === 'correct' ? 'Correct (true data)' : resolutionLabel(r)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Notes (shown to users on the chart)
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </label>
      <Status loading={false} error={error} />
      <button type="submit" disabled={!resolution || saving}>
        {anomaly.resolution ? 'Update resolution' : 'Save resolution'}
      </button>
    </form>
  )
}

interface Props {
  anomaly: Anomaly
  onSaved: (saved: Anomaly) => void
  onClose: () => void
}

/** Side panel with the raw monthly data around a flagged year, and the form to resolve or edit it. */
export function ReviewPanel({ anomaly, onSaved, onClose }: Props) {
  const key = `${anomaly.unit_code}:${anomaly.metric}`
  const raw = useAsync(() => api.parkMetrics(anomaly.unit_code, anomaly.metric), key)
  const rows = rawDataRows(
    raw.data?.items ?? [],
    anomaly.year - YEARS_BEFORE,
    anomaly.year + YEARS_AFTER,
  )

  return (
    <aside className="side-panel" aria-label="Review">
      <div className="side-panel-header">
        <h2>
          {anomaly.park_name}: {anomaly.metric_name}, {anomaly.year}
        </h2>
        <button type="button" onClick={onClose} aria-label="Close review">
          ✕
        </button>
      </div>
      <p className="muted">{typeLabel(anomaly.type)}</p>
      <p>
        <a href={countProcedureUrl(anomaly.unit_code)} target="_blank" rel="noreferrer">
          NPS visitor use and count procedure changes for this park
        </a>
      </p>
      <Status loading={raw.loading} error={raw.error} />
      {raw.data && (
        <div className="table-wrap">
          <table className="raw-data">
            <thead>
              <tr>
                <th>Year</th>
                {MONTHS.map((m) => (
                  <th key={m} className="num">
                    {m}
                  </th>
                ))}
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.year} className={row.year === anomaly.year ? 'flagged' : undefined}>
                  <th scope="row">{row.year}</th>
                  {row.months.map((value, i) => (
                    <td key={MONTHS[i]} className="num">
                      {formatNumber(value)}
                    </td>
                  ))}
                  <td className="num">{formatNumber(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ResolutionForm
        key={`${key}:${anomaly.year}:${anomaly.date_updated}`}
        anomaly={anomaly}
        onSaved={onSaved}
      />
    </aside>
  )
}
