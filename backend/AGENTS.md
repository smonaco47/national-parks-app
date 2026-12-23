# Backend

FastAPI + SQLAlchemy (SQLite) API for NPS visitor statistics, plus a click CLI that loads `../data`. Managed with Poetry (Python 3.12+).

## Commands

Run from `backend/`:

```bash
poetry install
poetry run ruff check . && poetry run ruff format --check .
poetry run pytest                          # fails below 100% coverage
poetry run python -m app.cli load          # incremental load from ../data
poetry run python -m app.cli clear --yes   # delete all rows
poetry run uvicorn app.main:app --reload
```

## Layout

- `app/config.py`: env settings (`DATABASE_URL`, `DATA_DIR`, `CORS_ORIGINS`, `DEFAULT_YEAR`)
- `app/database.py`: models (`Park`, `Metric`, `MetricMetadata`, `Anomaly`), lazy engine, `get_session` / `session_scope`
- `app/loader.py`: upsert loaders for `units.csv`, the metadata XML and `Main_Data.csv`; `load_all` ends by refreshing anomalies
- `app/quality.py`: anomaly detection (`detect`) and syncing the `anomalies` table (`refresh_anomalies`)
- `app/summary.py`: `summarize` groups parks as new, active, stale or never reported (computed per request, nothing stored)
- `app/cli.py`: `load` and `clear` commands
- `app/main.py`: API routes (`GET /parks`, `GET /parks/filters`, `GET /parks/summary`, `GET /parks/{unit_code}/metrics`, `GET /anomalies`, `PUT /anomalies/{unit_code}/{metric}/{year}`)
- `tests/`: pytest; `conftest.py` builds small CSV/XML fixtures and a temp database per test

## Conventions and gotchas

- Loads are upserts (idempotent). Zero values are skipped because zero means "not reported". Negative values are kept.
- Units that appear in `Main_Data.csv` but not in `units.csv` still get a park row, with null name fields.
- `_upsert_parks` only overwrites the columns present in each row, so reloading `units.csv` does not wipe bounding boxes.
- Metric descriptions are inlined in the metrics response. Do not add a separate endpoint for them (see `../specs/001_backend.md`).
- `GET /parks` returns `value`: the requested metric summed over the requested year (defaults `TV`, 2024). Missing values sort last.
- Anomalies (see `../specs/003_quality.md`) are detected on yearly sums when `load` runs: spike/drop (75% vs the previous three reported years), gap, missing year; series under 25,000 a year are ignored; one flag per year. `refresh_anomalies` never removes resolved rows, but `clear` deletes the whole table, resolutions included. Tune with `THRESHOLD` / `MIN_VALUE` in `quality.py`. Spikes and drops store `change` (0.5 = +50%), which `GET /anomalies?sort=severity` orders by. `create_all` does not alter an existing table, so a new `anomalies` column needs the table dropped (or `clear` and `load`).
- `GET /parks/{unit_code}/metrics` also returns that park's `anomalies`, which the chart uses for its "under review" banner and notes. CORS allows `PUT`; there is no authentication yet.
- `GET /parks/summary` (see `../specs/004_park_summary.md`): "latest year" is the newest year in the data. A park is new if its first year is the latest, stale if its last year is earlier, never reported if it has no rows, otherwise active. A park with a metric first reported in the latest year is also listed under `new_metrics`. A metric that returns after a gap is not new.
- Keep 100% coverage and a clean `ruff check` / `ruff format`. Add tests with any behaviour change.
- Tests monkeypatch `app.config.DATABASE_URL` and call `reset_engine()`. Do not touch a real database in tests.
- Do not commit `*.db` files.
