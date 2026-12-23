import { resolutionLabel, typeLabel } from '../format'
import type { Anomaly } from '../types'

interface Props {
  notes: Anomaly[]
}

/** What reviewers found for the flagged years on the chart (or that they are still under review). */
export function DataNotes({ notes }: Props) {
  if (notes.length === 0) return null
  return (
    <ul className="data-notes" aria-label="Data notes">
      {notes.map((note) => (
        <li key={`${note.metric}:${note.year}`} className={note.resolution ? 'resolved' : 'open'}>
          <strong>
            {note.year} · {note.metric_name}
          </strong>{' '}
          ({typeLabel(note.type).toLowerCase()}):{' '}
          {note.resolution ? (
            <>
              {resolutionLabel(note.resolution)}
              {note.reason && ` — ${note.reason}`}
            </>
          ) : (
            'under review'
          )}
        </li>
      ))}
    </ul>
  )
}
