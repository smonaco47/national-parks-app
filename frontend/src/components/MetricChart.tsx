import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { SERIES_COLORS, yearSpan, type ChartRow } from '../chart'
import { metricName, tooltipFormatter } from '../format'
import type { Anomaly, MetricInfo } from '../types'

interface Props {
  data: ChartRow[]
  metrics: MetricInfo[] // the metrics to draw, in order
  notes: Anomaly[] // flagged years to shade: amber while under review, red once explained
}

/** One line per metric, each with its own y axis (alternating sides) so scales don't clash. */
export function MetricChart({ data, metrics, notes }: Props) {
  if (data.length === 0) return <p className="muted">No data for this selection.</p>
  return (
    <div className="chart" data-testid="metric-chart">
      <ResponsiveContainer width="100%" height={420}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="date" minTickGap={40} />
          {metrics.map((m, i) => (
            <YAxis
              key={m.metric}
              yAxisId={m.metric}
              orientation={i % 2 === 0 ? 'left' : 'right'}
              stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
              tickFormatter={(v: number) => v.toLocaleString('en-US', { notation: 'compact' })}
              width={80}
              label={{
                value: metricName(m),
                angle: i % 2 === 0 ? -90 : 90,
                position: i % 2 === 0 ? 'insideLeft' : 'insideRight',
                fill: SERIES_COLORS[i % SERIES_COLORS.length],
              }}
            />
          ))}
          {notes.map((note) => {
            const span = yearSpan(data, note.year)
            if (!span) return null
            return (
              <ReferenceArea
                key={`${note.metric}:${note.year}`}
                yAxisId={note.metric}
                x1={span[0]}
                x2={span[1]}
                fill={note.resolution ? '#dc2626' : '#d97706'}
                fillOpacity={0.15}
                stroke="none"
                ifOverflow="visible"
              />
            )
          })}
          <Tooltip formatter={tooltipFormatter} />
          <Legend />
          {metrics.map((m, i) => (
            <Line
              key={m.metric}
              yAxisId={m.metric}
              dataKey={m.metric}
              name={metricName(m)}
              stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
              dot={false}
              strokeWidth={2}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
