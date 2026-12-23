import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Status } from '../components/Status'
import { formatNumber, parkName } from '../format'
import { useAsync } from '../hooks'
import type { Sort } from '../types'

export const PAGE_SIZE = 25

interface SelectProps {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}

function FilterSelect({ label, value, options, onChange }: SelectProps) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ParkListPage() {
  const [params, setParams] = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const page = Math.max(Number(get('page')) || 1, 1)
  const sort = (get('sort') || 'name') as Sort

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    // Any change other than paging goes back to the first page.
    if (!('page' in changes)) next.delete('page')
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  // Search box keeps a local draft and updates the URL after a short pause.
  const [draft, setDraft] = useState(get('q'))
  const urlQuery = get('q')
  useEffect(() => {
    if (draft === urlQuery) return
    const timer = setTimeout(() => update({ q: draft }), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  const options = useAsync(() => api.filterOptions(), 'filters')
  const query = {
    q: urlQuery,
    state: get('state'),
    designation_name: get('designation_name'),
    region_name: get('region_name'),
    sort,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  }
  const parks = useAsync(() => api.listParks(query), JSON.stringify(query))

  const total = parks.data?.total ?? 0
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1)
  const nextSort: Sort = sort === 'value_desc' ? 'value_asc' : 'value_desc'
  const sortMark = sort === 'value_desc' ? ' ▼' : sort === 'value_asc' ? ' ▲' : ''

  return (
    <section>
      <h1>Parks</h1>
      <div className="filters">
        <label>
          Search
          <input
            type="search"
            placeholder="Park name…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <FilterSelect
          label="State"
          value={get('state')}
          options={options.data?.states ?? []}
          onChange={(state) => update({ state })}
        />
        <FilterSelect
          label="Designation"
          value={get('designation_name')}
          options={options.data?.designation_names ?? []}
          onChange={(designation_name) => update({ designation_name })}
        />
        <FilterSelect
          label="Region"
          value={get('region_name')}
          options={options.data?.region_names ?? []}
          onChange={(region_name) => update({ region_name })}
        />
      </div>

      <Status loading={parks.loading} error={parks.error} />
      {parks.data && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Park</th>
                  <th>Designation</th>
                  <th>Region</th>
                  <th>States</th>
                  <th className="num">
                    <button className="link" onClick={() => update({ sort: nextSort })}>
                      Total visits ({parks.data.year}){sortMark}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {parks.data.items.map((park) => (
                  <tr key={park.unit_code}>
                    <td>
                      <Link to={`/parks/${park.unit_code}`}>{parkName(park)}</Link>
                    </td>
                    <td>{park.designation_name ?? '-'}</td>
                    <td>{park.region_name ?? '-'}</td>
                    <td>{park.states.join(', ') || '-'}</td>
                    <td className="num">{formatNumber(park.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parks.data.items.length === 0 && <p className="muted">No parks match your search.</p>}
          <nav className="pager" aria-label="Pagination">
            <button disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>
              Previous
            </button>
            <span>
              Page {page} of {pages} ({total} parks)
            </span>
            <button disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>
              Next
            </button>
          </nav>
        </>
      )}
    </section>
  )
}
