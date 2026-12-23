# National Parks frontend

React + TypeScript (Vite) UI for the National Parks Statistic Explorer. Pages:

- `/` park list: search by name, filter by state / designation / region, sort by total visits (2024), paginated
- `/parks/:code` park details, location map, and a multi-metric chart with independent y axes and time windows
- `/map` all parks as markers, coloured as a heat map by the chosen designation and metric

Charts use Recharts and maps use Leaflet with OpenStreetMap tiles (needs internet access).

## Run locally

Requires Node 20+ and the backend running on port 8000 (see `../backend/README.md`).

```bash
cd frontend
npm install
npm run dev     # http://localhost:5173, proxies /api to http://localhost:8000
```

Set `API_PROXY_TARGET` to proxy to a different backend.

## Lint and test

```bash
npm run lint    # eslint + prettier --check
npm run format  # prettier --write
npm test        # vitest with coverage
npm run build   # type check + production build
```

## Docker

From the repo root, `docker compose up --build` serves the UI at http://localhost:8080. nginx proxies `/api` to the backend.
