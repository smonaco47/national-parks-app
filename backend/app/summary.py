"""Which parks are new, active, stale or have never reported (see specs/004_park_summary.md).

A park "reports" in a year when it has any non-zero value that year, since zeros are not stored. The
latest year is the newest year in the data, not the calendar year. Nothing is stored: the summary is
worked out from the metrics table on each request.
"""

from typing import NamedTuple

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import DISPLAY_NAME, Metric, MetricMetadata, Park


class Entry(NamedTuple):
    park: Park
    last_year: int | None  # newest year with data, None if the park never reported
    metrics: list[tuple[str, str]]  # (code, description)


class Summary(NamedTuple):
    latest_year: int | None
    new_parks: list[Entry]  # first reported in the latest year
    new_metrics: list[Entry]  # reporting before, with metrics first reported in the latest year
    active: list[Entry]  # reporting in the latest year, and not new
    stale: list[Entry]  # reported before, nothing in the latest year
    unreported: list[Entry]  # no data at all


def summarize(
    session: Session, q: str | None = None, designation_name: str | None = None
) -> Summary:
    stmt = select(Park).order_by(DISPLAY_NAME)
    if q:
        stmt = stmt.where(DISPLAY_NAME.ilike(f"%{q}%"))
    if designation_name:
        stmt = stmt.where(Park.designation_name == designation_name)
    parks = session.scalars(stmt).all()

    names = {m.metric: m.description for m in session.scalars(select(MetricMetadata))}
    # per park: [(metric, first year, last year)] over the years it has data
    spans: dict[str, list[tuple[str, int, int]]] = {}
    rows = session.execute(
        select(Metric.unit_code, Metric.metric, func.min(Metric.year), func.max(Metric.year))
        .group_by(Metric.unit_code, Metric.metric)
        .order_by(Metric.metric)
    )
    for unit_code, metric, first, last in rows:
        spans.setdefault(unit_code, []).append((metric, first, last))
    latest = session.scalar(select(func.max(Metric.year)))

    def named(metrics: list[str]) -> list[tuple[str, str]]:
        return [(m, names.get(m, m)) for m in metrics]

    result = Summary(latest, [], [], [], [], [])
    for park in parks:
        span = spans.get(park.unit_code)
        if span is None:
            result.unreported.append(Entry(park, None, []))
            continue
        first_year = min(first for _, first, _ in span)
        last_year = max(last for _, _, last in span)
        reported = named([m for m, _, last in span if last == last_year])
        if first_year == latest:
            result.new_parks.append(Entry(park, last_year, reported))
        elif last_year < latest:
            result.stale.append(Entry(park, last_year, reported))
        else:
            result.active.append(Entry(park, last_year, reported))
            added = named([m for m, first, _ in span if first == latest])
            if added:
                result.new_metrics.append(Entry(park, last_year, added))
    result.stale.sort(key=lambda entry: -entry.last_year)  # stable, so names stay in order
    return result
