from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime

from sqlalchemy import Engine, create_engine, func
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app import config


class Base(DeclarativeBase):
    pass


class Park(Base):
    __tablename__ = "park_description"

    unit_code: Mapped[str] = mapped_column(primary_key=True)
    unit_name: Mapped[str | None]
    full_name: Mapped[str | None]
    designation_code: Mapped[str | None]
    designation_name: Mapped[str | None]
    lifecycle: Mapped[str | None]
    region: Mapped[str | None]
    region_name: Mapped[str | None]
    states: Mapped[str | None]  # ';'-separated state codes
    west: Mapped[float | None]
    east: Mapped[float | None]
    north: Mapped[float | None]
    south: Mapped[float | None]
    center_lat: Mapped[float | None]
    center_lon: Mapped[float | None]


DISPLAY_NAME = func.coalesce(Park.full_name, Park.unit_name, Park.unit_code)


class Metric(Base):
    __tablename__ = "metrics"

    unit_code: Mapped[str] = mapped_column(primary_key=True)
    year: Mapped[int] = mapped_column(primary_key=True)
    month: Mapped[int] = mapped_column(primary_key=True)
    metric: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[int]


class MetricMetadata(Base):
    __tablename__ = "metric_metadata"

    metric: Mapped[str] = mapped_column(primary_key=True)
    description: Mapped[str]


class Anomaly(Base):
    """A flagged park/metric/year. `resolution` is null until someone has reviewed it."""

    __tablename__ = "anomalies"

    unit_code: Mapped[str] = mapped_column(primary_key=True)
    year: Mapped[int] = mapped_column(primary_key=True)
    metric: Mapped[str] = mapped_column(primary_key=True)
    type: Mapped[str]  # drop, spike, gap or missing
    change: Mapped[float | None]  # spikes and drops: yearly sum vs the 3-year average, 0.5 = +50%
    date_created: Mapped[datetime]
    date_updated: Mapped[datetime]
    resolution: Mapped[str | None]
    reason: Mapped[str | None]


_engine: Engine | None = None
_sessionmaker: sessionmaker[Session] | None = None


def get_engine() -> Engine:
    """Return the shared engine, creating it and the tables on first use."""
    global _engine, _sessionmaker
    if _engine is None:
        _engine = create_engine(config.DATABASE_URL)
        _sessionmaker = sessionmaker(_engine)
        Base.metadata.create_all(_engine)
    return _engine


def get_session() -> Iterator[Session]:
    """Yield a session (FastAPI dependency)."""
    get_engine()
    with _sessionmaker() as session:
        yield session


session_scope = contextmanager(get_session)


def reset_engine() -> None:
    """Dispose the cached engine so the next call re-reads config (used by tests)."""
    global _engine, _sessionmaker
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _sessionmaker = None
