# National Parks backend

FastAPI + SQLite service for the NPS visitor use statistics in `../data`. The UI will live in a sibling directory.

## Run locally

Requires Python 3.12+ and [Poetry](https://python-poetry.org/).

```bash
cd backend
poetry install
poetry run python -m app.cli load      # load ../data (incremental, safe to re-run)
poetry run uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs

Settings (environment variables): `DATABASE_URL` (default `sqlite:///./parks.db`), `DATA_DIR` (default `../data`), `CORS_ORIGINS` (comma-separated, default `*`).

## Data CLI

```bash
poetry run python -m app.cli load [--data-dir PATH]   # units.csv + metadata XML + Main_Data.csv
poetry run python -m app.cli clear [--yes]            # delete all rows, including anomaly resolutions
```

- `load` also detects data-quality anomalies (see below). `clear` deletes them and their resolutions.

- Loads are upserts on (unit, year, month, metric), so re-running adds new rows and updates changed ones.
- Zero values are skipped (zero means the metric was not reported). A value that later changes to zero is not removed.
- Units in `Main_Data.csv` but not in `units.csv` still get a park row, with empty name fields.
- `Main_State_Data.csv` and `data_by_year/` are not loaded.

## API

| Endpoint | Description |
|---|---|
| `GET /parks` | List parks. Filters: `q` (name or code), `state`, `designation`; `limit`, `offset` |
| `GET /parks/summary` | Parks grouped as `new_parks`, `new_metrics`, `active`, `stale` (last reported before the latest year, newest first) and `unreported` (no data), plus `latest_year`. Filters: `q` (park name contains), `designation_name` (park type) |
| `GET /parks/{unit_code}/metrics` | Metrics for a park. Filters: `metric` (e.g. `TRV`), `year`; `limit`, `offset`. Each row includes the metric's `description`. 404 if the park is unknown. Also returns `available_metrics` and the park's `anomalies` |
| `GET /anomalies` | Flagged park/metric/years. Filters: `status` (`open`, `resolved`, `all`), `type`, `unit_code`, `metric`, `designation_name` (park type), `q` (park name contains); `sort` (`year` newest first, or `severity` for the biggest `change` first, with gaps and missing years last); `limit`, `offset` |
| `PUT /anomalies/{unit_code}/{metric}/{year}` | Set or change the resolution: `{"resolution": "...", "reason": "..."}`. 404 if the anomaly does not exist |

## Data quality

`load` flags years that look wrong, using yearly sums: a spike or drop of 75% or more against the previous three reported years, a month missing between months that are reported and that the neighbouring years do report (a gap; a month the neighbours also lack is a seasonal closure), or a whole year with no data. Series under 25,000 a year are ignored and a year is flagged once. A reload never removes a resolved anomaly. Resolutions are `data computation change`, `park closure`, `weather/disaster`, `data error` or `correct`; the notes are optional. See `../specs/003_quality.md`. There is no authentication on `PUT`.

## Lint and test

```bash
poetry run ruff check .
poetry run ruff format --check .
poetry run pytest          # fails below 100% coverage
```

## Docker

From the repo root:

```bash
docker compose up --build
docker compose exec backend python -m app.cli load
```

`./data` is mounted read-only at `/data`, and the database is kept in the `db` volume. Run `docker compose exec backend python -m app.cli clear --yes` to empty it.
