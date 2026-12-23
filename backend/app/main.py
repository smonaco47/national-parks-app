from datetime import datetime
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import config, quality, summary
from app.database import DISPLAY_NAME, Anomaly, Metric, MetricMetadata, Park, get_session

app = FastAPI(title="National Parks API")
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_methods=["GET", "PUT"])

DEFAULT_METRIC = "TV"  # total visits
SessionDep = Annotated[Session, Depends(get_session)]


class ParkOut(BaseModel):
    model_config = {"from_attributes": True}

    unit_code: str
    unit_name: str | None
    full_name: str | None
    designation_code: str | None
    designation_name: str | None
    lifecycle: str | None
    region: str | None
    region_name: str | None
    states: list[str]
    west: float | None
    east: float | None
    north: float | None
    south: float | None
    center_lat: float | None
    center_lon: float | None

    @field_validator("states", mode="before")
    @classmethod
    def split_states(cls, value: str | list[str] | None) -> list[str]:
        if isinstance(value, str):
            return value.split(";")
        return value or []


class ParkWithValue(ParkOut):
    value: int | None  # sum of the requested metric for the requested year, None if unreported


class ParkList(BaseModel):
    total: int
    metric: str
    year: int
    items: list[ParkWithValue]


class MetricInfo(BaseModel):
    metric: str
    description: str


class FilterOptions(BaseModel):
    states: list[str]
    designation_names: list[str]
    region_names: list[str]
    metrics: list[MetricInfo]


class MetricOut(BaseModel):
    metric: str
    description: str | None
    year: int
    month: int
    value: int


Resolution = Literal[
    "data computation change", "park closure", "weather/disaster", "data error", "correct"
]


class AnomalyOut(BaseModel):
    unit_code: str
    park_name: str
    metric: str
    metric_name: str
    year: int
    type: Literal["drop", "spike", "gap", "missing"]
    change: float | None  # spikes and drops: fraction against the 3-year average, 0.5 = +50%
    resolution: Resolution | None  # None means not reviewed yet
    reason: str | None
    date_created: datetime
    date_updated: datetime


class AnomalyList(BaseModel):
    total: int
    items: list[AnomalyOut]


class ResolutionIn(BaseModel):
    resolution: Resolution
    reason: str | None = None


class ParkStatus(BaseModel):
    unit_code: str
    park_name: str
    designation_name: str | None
    last_year: int | None  # newest year with data, None if the park never reported
    metrics: list[MetricInfo]  # what the section is about: reported, or new, or last reported


class ParkSummary(BaseModel):
    latest_year: int | None
    new_parks: list[ParkStatus]
    new_metrics: list[ParkStatus]
    active: list[ParkStatus]
    stale: list[ParkStatus]
    unreported: list[ParkStatus]


class MetricList(BaseModel):
    park: ParkOut
    total: int
    available_metrics: list[MetricInfo]  # every metric this park has data for, ignoring filters
    anomalies: list[AnomalyOut]  # every anomaly for this park, ignoring filters
    items: list[MetricOut]


def _park_out(park: Park) -> ParkOut:
    return ParkOut.model_validate(park)


def _anomaly_stmt():
    return (
        select(Anomaly, DISPLAY_NAME, func.coalesce(MetricMetadata.description, Anomaly.metric))
        .join(Park, Park.unit_code == Anomaly.unit_code)
        .join(MetricMetadata, MetricMetadata.metric == Anomaly.metric, isouter=True)
    )


def _anomaly_out(anomaly: Anomaly, park_name: str, metric_name: str) -> AnomalyOut:
    return AnomalyOut(
        **{c: getattr(anomaly, c) for c in AnomalyOut.model_fields if hasattr(anomaly, c)},
        park_name=park_name,
        metric_name=metric_name,
    )


@app.get("/parks", response_model=ParkList)
def list_parks(
    session: SessionDep,
    q: str | None = Query(None, description="Contains-match on full name, else name, else code"),
    state: str | None = Query(None, description="Two-letter state code"),
    designation: str | None = Query(None, description="Designation code, e.g. NP"),
    designation_name: str | None = None,
    region_name: str | None = None,
    has_metrics: bool | None = Query(None, description="Only parks that have (or lack) metrics"),
    metric: str = Query(DEFAULT_METRIC, description="Metric reported in `value`"),
    year: int = Query(config.DEFAULT_YEAR, description="Year `value` is summed over"),
    sort: Literal["name", "value_asc", "value_desc"] = "name",
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> ParkList:
    metric = metric.upper()
    value_sq = (
        select(Metric.unit_code, func.sum(Metric.value).label("value"))
        .where(Metric.metric == metric, Metric.year == year)
        .group_by(Metric.unit_code)
        .subquery()
    )
    display_name = DISPLAY_NAME
    stmt = select(Park, value_sq.c.value).outerjoin(
        value_sq, value_sq.c.unit_code == Park.unit_code
    )
    if q:
        stmt = stmt.where(display_name.ilike(f"%{q}%"))
    if state:
        # states is ';'-separated, so match whole codes only
        stmt = stmt.where((";" + Park.states + ";").like(f"%;{state.upper()};%"))
    if designation:
        stmt = stmt.where(Park.designation_code == designation.upper())
    if designation_name:
        stmt = stmt.where(Park.designation_name == designation_name)
    if region_name:
        stmt = stmt.where(Park.region_name == region_name)
    if has_metrics is not None:
        has_rows = Park.unit_code.in_(select(Metric.unit_code).distinct())
        stmt = stmt.where(has_rows if has_metrics else ~has_rows)
    total = session.scalar(select(func.count()).select_from(stmt.subquery()))
    order = [display_name]
    if sort != "name":
        direction = value_sq.c.value.asc() if sort == "value_asc" else value_sq.c.value.desc()
        order = [value_sq.c.value.is_(None), direction, display_name]  # missing values last
    rows = session.execute(stmt.order_by(*order).limit(limit).offset(offset))
    items = [ParkWithValue(**_park_out(p).model_dump(), value=value) for p, value in rows]
    return ParkList(total=total, metric=metric, year=year, items=items)


@app.get("/parks/filters", response_model=FilterOptions)
def filter_options(session: SessionDep) -> FilterOptions:
    """Distinct filter values (for parks that have metrics) and the available metrics."""
    parks = select(Park).where(Park.unit_code.in_(select(Metric.unit_code).distinct())).subquery()
    states = {
        s for (value,) in session.execute(select(parks.c.states)) if value for s in value.split(";")
    }

    def distinct(column) -> list[str]:
        rows = session.scalars(
            select(column).where(column.is_not(None)).distinct().order_by(column)
        )
        return list(rows)

    metrics = session.execute(select(MetricMetadata).order_by(MetricMetadata.metric))
    return FilterOptions(
        states=sorted(states),
        designation_names=distinct(parks.c.designation_name),
        region_names=distinct(parks.c.region_name),
        metrics=[MetricInfo(metric=m.metric, description=m.description) for (m,) in metrics],
    )


@app.get("/parks/summary", response_model=ParkSummary)
def park_summary(
    session: SessionDep,
    q: str | None = Query(None, description="Contains-match on full name, else name, else code"),
    designation_name: str | None = Query(None, description="Park type, e.g. National Park"),
) -> ParkSummary:
    """Parks grouped as new, active, stale (no data in the latest year) or never reported."""
    found = summary.summarize(session, q, designation_name)

    def section(entries: list[summary.Entry]) -> list[ParkStatus]:
        return [
            ParkStatus(
                unit_code=e.park.unit_code,
                park_name=e.park.full_name or e.park.unit_name or e.park.unit_code,
                designation_name=e.park.designation_name,
                last_year=e.last_year,
                metrics=[MetricInfo(metric=m, description=d) for m, d in e.metrics],
            )
            for e in entries
        ]

    return ParkSummary(
        latest_year=found.latest_year,
        new_parks=section(found.new_parks),
        new_metrics=section(found.new_metrics),
        active=section(found.active),
        stale=section(found.stale),
        unreported=section(found.unreported),
    )


@app.get("/parks/{unit_code}/metrics", response_model=MetricList)
def park_metrics(
    unit_code: str,
    session: SessionDep,
    metric: str | None = Query(None, description="Metric code, e.g. TRV"),
    year: int | None = None,
    limit: int = Query(1000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
) -> MetricList:
    park = session.get(Park, unit_code.upper())
    if park is None:
        raise HTTPException(status_code=404, detail="Park not found")
    stmt = (
        select(Metric, MetricMetadata.description)
        .join(MetricMetadata, MetricMetadata.metric == Metric.metric, isouter=True)
        .where(Metric.unit_code == park.unit_code)
    )
    if metric:
        stmt = stmt.where(Metric.metric == metric.upper())
    if year is not None:
        stmt = stmt.where(Metric.year == year)
    total = session.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = session.execute(
        stmt.order_by(Metric.year, Metric.month, Metric.metric).limit(limit).offset(offset)
    )
    items = [
        MetricOut(metric=m.metric, description=desc, year=m.year, month=m.month, value=m.value)
        for m, desc in rows
    ]
    available = session.execute(
        select(Metric.metric, func.coalesce(MetricMetadata.description, Metric.metric))
        .join(MetricMetadata, MetricMetadata.metric == Metric.metric, isouter=True)
        .where(Metric.unit_code == park.unit_code)
        .distinct()
        .order_by(Metric.metric)
    )
    anomalies = session.execute(
        _anomaly_stmt()
        .where(Anomaly.unit_code == park.unit_code)
        .order_by(Anomaly.year, Anomaly.metric)
    )
    return MetricList(
        park=_park_out(park),
        total=total,
        available_metrics=[MetricInfo(metric=m, description=d) for m, d in available],
        anomalies=[_anomaly_out(a, pn, mn) for a, pn, mn in anomalies],
        items=items,
    )


@app.get("/anomalies", response_model=AnomalyList)
def list_anomalies(
    session: SessionDep,
    status: Literal["open", "resolved", "all"] = "all",
    type: Literal["drop", "spike", "gap", "missing"] | None = None,
    unit_code: str | None = None,
    metric: str | None = None,
    designation_name: str | None = Query(None, description="Park type, e.g. National Park"),
    q: str | None = Query(None, description="Contains-match on full name, else name, else code"),
    sort: Literal["year", "severity"] = Query(
        "year", description="`severity` puts the biggest spikes and drops first, then the rest"
    ),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
) -> AnomalyList:
    """Anomalies, newest year first by default. `open` means not reviewed yet."""
    stmt = _anomaly_stmt()
    if status != "all":
        stmt = stmt.where(
            Anomaly.resolution.is_(None) if status == "open" else Anomaly.resolution.is_not(None)
        )
    if type:
        stmt = stmt.where(Anomaly.type == type)
    if unit_code:
        stmt = stmt.where(Anomaly.unit_code == unit_code.upper())
    if metric:
        stmt = stmt.where(Anomaly.metric == metric.upper())
    if designation_name:
        stmt = stmt.where(Park.designation_name == designation_name)
    if q:
        stmt = stmt.where(DISPLAY_NAME.ilike(f"%{q}%"))
    total = session.scalar(select(func.count()).select_from(stmt.subquery()))
    order = [Anomaly.year.desc(), DISPLAY_NAME, Anomaly.metric]
    if sort == "severity":
        # gaps and missing years have no size, so they come after every spike and drop
        order = [Anomaly.change.is_(None), func.abs(Anomaly.change).desc(), *order]
    rows = session.execute(stmt.order_by(*order).limit(limit).offset(offset))
    return AnomalyList(total=total, items=[_anomaly_out(a, pn, mn) for a, pn, mn in rows])


@app.put("/anomalies/{unit_code}/{metric}/{year}", response_model=AnomalyOut)
def resolve_anomaly(
    unit_code: str, metric: str, year: int, body: ResolutionIn, session: SessionDep
) -> AnomalyOut:
    """Set or change the resolution of an anomaly."""
    key = (unit_code.upper(), year, metric.upper())
    anomaly = session.get(Anomaly, key)
    if anomaly is None:
        raise HTTPException(status_code=404, detail="Anomaly not found")
    anomaly.resolution = body.resolution
    anomaly.reason = (body.reason or "").strip() or None
    anomaly.date_updated = quality.now()
    session.commit()
    row = session.execute(
        _anomaly_stmt().where(
            Anomaly.unit_code == key[0], Anomaly.year == year, Anomaly.metric == key[2]
        )
    ).one()
    return _anomaly_out(*row)
