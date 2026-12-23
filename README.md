# National Parks Statistic Explorer

Explore National Park Service visitor statistics (1979–2024): search and filter parks, see a park's details and metric history on a chart, and view all parks on a heat map.

For full transparency, this app was written using AI based on human-provided specs.

## Layout

| Path | What it is |
|---|---|
| `data/` | Source CSVs (downloaded, not in git), metadata XML and unit lookup. See [data/README.md.txt](data/README.md.txt) |
| `backend/` | FastAPI + SQLite API and a CLI to load the data. See [backend/README.md](backend/README.md) |
| `frontend/` | React + TypeScript UI. See [frontend/README.md](frontend/README.md) |
| `specs/` | The specs the backend and frontend were built from |
| `docker-compose.yml` | Runs both services |

## Quick start

First download `Main_Data.csv` into `data/`. It is 70 MB, so it is not in the repository. See [data/README.md.txt](data/README.md.txt#getting-the-data).

With Docker:

```bash
docker compose up --build
docker compose exec backend python -m app.cli load
```

Then open http://localhost:8080 (API docs at http://localhost:8000/docs).

Without Docker you need Python 3.12+, [Poetry](https://python-poetry.org/) and Node 20+:

```bash
cd backend && poetry install
poetry run python -m app.cli load
poetry run uvicorn app.main:app --reload
```

```bash
cd frontend && npm install
npm run dev     # http://localhost:5173
```

## Checks

| | Backend (`backend/`) | Frontend (`frontend/`) |
|---|---|---|
| Lint | `poetry run ruff check .` | `npm run lint` |
| Test | `poetry run pytest` | `npm test` |

Both enforce 100% test coverage.

## Data and license

Visitor data comes from the [NPS Visitor Use Statistics Data Package, 2024](https://catalog.data.gov/dataset/nps-visitor-use-statistics-data-package-2024) (public domain, CC0). The code is released under the [MIT License](LICENSE).
