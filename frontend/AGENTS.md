# Frontend

React 19 + TypeScript UI built with Vite. Recharts for charts, Leaflet (react-leaflet) for maps, React Router for pages, Vitest + Testing Library for tests.

## Commands

Run from `frontend/` (Node 20+):

```bash
npm install
npm run dev       # http://localhost:5173, proxies /api to http://localhost:8000
npm run lint      # eslint + prettier --check
npm run format    # prettier --write
npm test          # vitest with a 100% coverage threshold
npm run build     # tsc type check + production build
```

## Layout

- `src/api.ts`: fetch client (all calls go through `/api`, which the dev server and nginx proxy to the backend)
- `src/hooks.ts`: `useAsync(load, key)`, which reloads when `key` changes and derives `loading`
- `src/chart.ts`: pure helpers: `buildChartData` (time windows) and `heatColor`
- `src/pages/`: `ParkListPage` (search, filters, sort, paging in the URL), `ParkDetailPage`, `MapPage`, `QualityPage` (the "Data Quality" tab on the right of the header), `SummaryPage` (the "Park Summary" tab next to it: new, stale, never reported and active parks)
- `src/components/`: `MetricChart`, `DetailMap`, `HeatMap`, `Status`, `ReviewPanel` (side panel on the Data Quality page with the raw data and resolution form; closes with its button or Escape), `DataNotes` (reasons under the chart)
- `src/fixtures.ts`: shared test data

## Conventions and gotchas

- Types in `src/types.ts` mirror the backend response models. Update both when the API changes.
- Show human-readable names, not codes (`metricName` gives "Total Visits", not `TV`). State codes are the exception.
- Theme: forest green accent (`--accent` in `src/index.css`), with a dark green top bar. Chart series colours start with the same green.
- Flagged years: amber on the chart while under review (no resolution), red once resolved, nothing when resolved as "correct". The detail page shows a banner while any anomaly of the park is unresolved.
- A missing value is shown as "-". Parks missing a full name fall back to name, then unit code (`parkName`).
- Each chart metric gets its own y axis. Keep that when changing `MetricChart`.
- Tests mock `../api` and replace Leaflet and the Recharts container (jsdom has no layout). Keep coverage at 100%.
- Prettier style: no semicolons, single quotes, 100 columns. Run `npm run format` before committing.
- Map tiles come from OpenStreetMap, so the maps need internet access.
- Do not commit `node_modules`, `dist` or `coverage`.
