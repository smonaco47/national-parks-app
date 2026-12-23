from datetime import datetime

from sqlalchemy import func, select

from app import loader
from app.database import Anomaly, Metric, MetricMetadata, Park, get_engine


def count(session, model):
    return session.scalar(select(func.count()).select_from(model))


def test_load_all_counts(session, data_dir):
    result = loader.load_all(session, data_dir)
    assert result == {
        "units": 3,
        "metric_descriptions": 2,
        "bounding_boxes": 2,
        "metrics_loaded": 5,
        "zeros_skipped": 1,
        "anomalies_created": 0,
        "anomalies_removed": 0,
    }


def test_units_and_boxes_merge_into_parks(loaded):
    alpha = loaded.get(Park, "AAAA")
    assert alpha.full_name == "Alpha National Park"
    assert alpha.states == "CA;NV"
    assert (alpha.west, alpha.east, alpha.north, alpha.south) == (-110.0, -100.0, 40.0, 30.0)
    assert (alpha.center_lat, alpha.center_lon) == (35.0, -105.0)
    # empty strings become NULL
    assert loaded.get(Park, "BBBB").region is None
    assert loaded.get(Park, "BBBB").west is None


def test_unit_missing_from_units_csv_still_gets_park_row(loaded):
    zzzz = loaded.get(Park, "ZZZZ")
    assert zzzz.full_name is None
    assert zzzz.center_lat == 0.0  # from its bounding box
    assert count(loaded, Metric) == 5


def test_zeros_dropped_and_negatives_kept(loaded):
    assert loaded.get(Metric, ("AAAA", 2020, 1, "TNRV")) is None
    assert loaded.get(Metric, ("BBBB", 2020, 1, "TRV")).value == -5


def test_metric_metadata_deduplicated(loaded):
    assert count(loaded, MetricMetadata) == 2
    assert loaded.get(MetricMetadata, "TRV").description == "Recreation Visits"


def test_incremental_load_is_idempotent_and_updates(session, data_dir):
    loader.load_all(session, data_dir)
    loader.load_all(session, data_dir)
    assert count(session, Metric) == 5
    assert count(session, Park) == 4

    (data_dir / "Main_Data.csv").write_text(
        '"UnitCode","Year","Month","Statistic","Value"\n'
        '"AAAA",2020,1,"TRV",999\n"AAAA",2022,1,"TRV",1\n',
        encoding="utf-8",
    )
    loader.load_metrics(session, data_dir / "Main_Data.csv")
    session.expire_all()
    assert count(session, Metric) == 6
    assert session.get(Metric, ("AAAA", 2020, 1, "TRV")).value == 999


def test_units_reload_does_not_wipe_boxes(session, data_dir):
    loader.load_all(session, data_dir)
    loader.load_units(session, data_dir / "units.csv")
    session.expire_all()
    assert session.get(Park, "AAAA").west == -110.0


def test_clear_all(loaded):
    now = datetime(2025, 1, 1)
    loaded.add(
        Anomaly(
            unit_code="AAAA",
            year=2020,
            metric="TRV",
            type="drop",
            date_created=now,
            date_updated=now,
            resolution="correct",
        )
    )
    loaded.commit()
    loader.clear_all(loaded)
    for model in (Park, Metric, MetricMetadata, Anomaly):
        assert count(loaded, model) == 0


def test_batching(session, data_dir, monkeypatch):
    monkeypatch.setattr(loader, "BATCH_SIZE", 2)
    result = loader.load_all(session, data_dir)
    assert result["metrics_loaded"] == 5
    assert count(session, Metric) == 5


def test_engine_is_cached(db):
    assert get_engine() is get_engine()
