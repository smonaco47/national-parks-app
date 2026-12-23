"""Find suspicious years in the metrics and keep the `anomalies` table in sync.

Detection works on yearly sums (monthly values swing with the weather). A year is flagged
for at most one reason, in this order of precedence:

1. missing: the metric was reported before but has no data at all this year (only the first
   year of a run is flagged)
2. gap: a month has no data between months that do, and the neighbouring years (the year
   before and after, where they have data) both report that month. A month the neighbours are
   also missing is a seasonal closure
3. spike / drop: the yearly sum is 75% or more above / below the average of the previous
   three reported years. A spike is skipped if any of the three calendar years before it
   has no data

Series with yearly sums under 25,000 are ignored.
"""

from collections import defaultdict
from datetime import UTC, datetime
from statistics import mean
from typing import NamedTuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import Anomaly, Metric

THRESHOLD = 0.75
MIN_VALUE = 25_000  # ignore series whose yearly sums are below this
BASELINE_YEARS = 3

Months = dict[int, int]  # month -> value
Key = tuple[str, int, str]  # unit_code, year, metric


class Detection(NamedTuple):
    type: str  # drop, spike, gap or missing
    change: float | None  # spikes and drops only: (sum - average) / average, so 0.5 is +50%


def now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def _missing_years(
    years: dict[int, Months], sums: dict[int, int], latest: int
) -> dict[int, Detection]:
    return {
        year: Detection("missing", None)
        for year in range(min(years) + 1, latest + 1)
        if year not in years and year - 1 in years and sums[year - 1] >= MIN_VALUE
    }


def _gap_years(years: dict[int, Months], sums: dict[int, int]) -> dict[int, Detection]:
    present = {year * 12 + month - 1 for year, months in years.items() for month in months}
    found = {}
    for index in range(min(present), max(present)):
        year, month = divmod(index, 12)
        # Years with no data at all are "missing", not gaps.
        if index in present or year not in years or sums[year] < MIN_VALUE:
            continue
        # A month that a neighbouring year is also missing is a closure (a park with only May to
        # October overnight stays), not a gap. A gap is a month that both neighbours report.
        neighbours = [years[y] for y in (year - 1, year + 1) if y in years]
        if neighbours and all(month + 1 in months for months in neighbours):
            found[year] = Detection("gap", None)
    return found


def _change_years(sums: dict[int, int]) -> dict[int, Detection]:
    found = {}
    reported = sorted(sums)
    for i in range(BASELINE_YEARS, len(reported)):
        year = reported[i]
        average = mean(sums[y] for y in reported[i - BASELINE_YEARS : i])
        if max(sums[year], average) < MIN_VALUE or average <= 0:
            continue
        change = (sums[year] - average) / average
        # A year after a year with no data would look like a spike just because of the gap.
        if change > 0 and any(y not in sums for y in range(year - BASELINE_YEARS, year)):
            continue
        if abs(change) >= THRESHOLD:
            found[year] = Detection("spike" if change > 0 else "drop", change)
    return found


def detect(session: Session) -> dict[Key, Detection]:
    """Return {(unit_code, year, metric): Detection} for every anomaly in the metrics table."""
    series: dict[tuple[str, str], dict[int, Months]] = defaultdict(lambda: defaultdict(dict))
    latest = 0
    rows = session.execute(
        select(Metric.unit_code, Metric.metric, Metric.year, Metric.month, Metric.value)
    )
    for unit_code, metric, year, month, value in rows:
        series[unit_code, metric][year][month] = value
        latest = max(latest, year)

    found: dict[Key, Detection] = {}
    for (unit_code, metric), years in series.items():
        sums = {year: sum(months.values()) for year, months in years.items()}
        # The right-hand side wins on a clash, so a year is only flagged once.
        flagged = (
            _change_years(sums) | _gap_years(years, sums) | _missing_years(years, sums, latest)
        )
        for year, detection in flagged.items():
            found[unit_code, year, metric] = detection
    return found


def refresh_anomalies(session: Session) -> dict[str, int]:
    """Add newly detected anomalies and drop unresolved ones that are no longer detected.

    Resolved anomalies are never removed, so a reload cannot lose someone's review.
    """
    detected = detect(session)
    stamp = now()
    created = removed = 0
    for anomaly in session.scalars(select(Anomaly)):
        found = detected.pop((anomaly.unit_code, anomaly.year, anomaly.metric), None)
        if anomaly.resolution is not None:
            continue
        if found is None:
            session.delete(anomaly)
            removed += 1
        elif found != (anomaly.type, anomaly.change):
            anomaly.type, anomaly.change = found
            anomaly.date_updated = stamp
    for (unit_code, year, metric), found in detected.items():
        session.add(
            Anomaly(
                unit_code=unit_code,
                year=year,
                metric=metric,
                type=found.type,
                change=found.change,
                date_created=stamp,
                date_updated=stamp,
            )
        )
        created += 1
    session.commit()
    return {"anomalies_created": created, "anomalies_removed": removed}
