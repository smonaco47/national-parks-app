from sqlalchemy import delete, select

from app import quality
from app.database import Anomaly, Metric


def add(session, unit, metric, year, per_month, skip=()):
    """Add a year of monthly rows. `per_month` is in hundreds, so 200 is 240,000 a year."""
    session.add_all(
        Metric(unit_code=unit, year=year, month=m, metric=metric, value=per_month * 100)
        for m in range(1, 13)
        if m not in skip
    )
    session.commit()


def add_years(session, unit, metric, per_month_by_year):
    for year, per_month in per_month_by_year.items():
        add(session, unit, metric, year, per_month)


def kinds(session):
    """The detected anomaly types, without the size of the change."""
    return {key: found.type for key, found in quality.detect(session).items()}


def test_spikes_and_drops_record_the_size_of_the_change(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 400})
    add_years(session, "BBBB", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 50})
    add(session, "CCCC", "TRV", 2018, 200, skip=(5,))
    add_years(session, "CCCC", "TRV", {2017: 200})  # the neighbour that does report May
    detected = quality.detect(session)
    assert detected[("AAAA", 2018, "TRV")] == ("spike", 1.0)  # +100%
    assert detected[("BBBB", 2018, "TRV")] == ("drop", -0.75)  # -75%
    assert detected[("CCCC", 2018, "TRV")] == ("gap", None)


def test_spike_and_drop_need_a_75_percent_change(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 400})  # +100%
    add_years(session, "BBBB", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 40})  # -80%
    add_years(session, "CCCC", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 340})  # +70%
    add_years(session, "DDDD", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 100})  # -50%
    add_years(session, "EEEE", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 50})  # -75%, exactly
    assert kinds(session) == {
        ("AAAA", 2018, "TRV"): "spike",
        ("BBBB", 2018, "TRV"): "drop",
        ("EEEE", 2018, "TRV"): "drop",
    }


def test_a_drop_is_compared_with_the_three_previous_reported_years(session):
    # 2016 is not reported, so 2018 is compared with 2013-2015, not with 2015-2017.
    add_years(session, "AAAA", "TRV", {2013: 400, 2014: 400, 2015: 400, 2017: 400, 2018: 50})
    assert kinds(session) == {
        ("AAAA", 2016, "TRV"): "missing",
        ("AAAA", 2018, "TRV"): "drop",
    }


def test_no_spike_when_any_of_the_three_previous_years_has_no_data(session):
    # Without the missing year, 2017 and 2018 would be spikes against 200.
    add_years(session, "AAAA", "TRV", {2013: 200, 2014: 200, 2015: 200, 2017: 400, 2018: 400})
    assert kinds(session) == {("AAAA", 2016, "TRV"): "missing"}
    # the same jump with all three previous years reported is a spike
    add_years(session, "BBBB", "TRV", {2014: 200, 2015: 200, 2016: 200, 2017: 400})
    assert kinds(session)[("BBBB", 2017, "TRV")] == "spike"


def test_needs_three_years_of_history(session):
    add_years(session, "AAAA", "TRV", {2016: 200, 2017: 200, 2018: 800})
    assert kinds(session) == {}


def test_small_values_are_ignored(session):
    # 12,000 a year against 48,000 is a huge change, but 12,000 is under the 25,000 floor.
    add_years(session, "AAAA", "TRV", {2015: 10, 2016: 10, 2017: 10, 2018: 20})
    assert kinds(session) == {}


def test_change_is_flagged_when_only_one_side_is_large(session):
    add_years(session, "AAAA", "TRV", {2015: 10, 2016: 10, 2017: 10, 2018: 200})
    add_years(session, "BBBB", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 10})
    assert kinds(session) == {
        ("AAAA", 2018, "TRV"): "spike",
        ("BBBB", 2018, "TRV"): "drop",
    }


def test_negative_baseline_is_skipped(session):
    add_years(session, "AAAA", "TRV", {2015: -100, 2016: -100, 2017: -100, 2018: 200})
    assert kinds(session) == {}


def test_gap_flags_the_year_with_the_missing_month(session):
    add_years(session, "AAAA", "TRV", {2015: 200})
    add(session, "AAAA", "TRV", 2016, 200, skip=(6,))
    add_years(session, "AAAA", "TRV", {2017: 200})
    assert kinds(session) == {("AAAA", 2016, "TRV"): "gap"}


def test_gap_across_december_and_january_flags_both_years(session):
    add(session, "AAAA", "TRV", 2015, 200, skip=(12,))
    add(session, "AAAA", "TRV", 2016, 200, skip=(1,))
    assert kinds(session) == {
        ("AAAA", 2015, "TRV"): "gap",
        ("AAAA", 2016, "TRV"): "gap",
    }


def test_a_seasonal_closure_is_not_a_gap(session):
    # Like Acadia's overnight stays: only May to October, year after year. 2014 had all twelve
    # months, so the winter months are "between" reported months, but 2015-2017 repeat the pattern.
    winter = (1, 2, 3, 4, 11, 12)
    add(session, "AAAA", "TRV", 2014, 200)
    for year in (2015, 2016, 2017):
        add(session, "AAAA", "TRV", year, 200, skip=winter)
    assert kinds(session) == {}


def test_a_month_missing_in_a_neighbouring_year_too_is_not_a_gap(session):
    add(session, "AAAA", "TRV", 2015, 200)
    add(session, "AAAA", "TRV", 2016, 200, skip=(6,))
    add(session, "AAAA", "TRV", 2017, 200, skip=(6,))
    add(session, "AAAA", "TRV", 2018, 200)
    # June 2016 is missing but so is June 2017, and the other way round
    assert kinds(session) == {}


def test_a_month_that_both_neighbours_report_is_a_gap(session):
    for year in (2015, 2017):
        add(session, "AAAA", "TRV", year, 200, skip=(1, 2, 3, 4, 11, 12))
    add(session, "AAAA", "TRV", 2016, 200, skip=(1, 2, 3, 4, 7, 11, 12))  # July is missing
    assert kinds(session) == {("AAAA", 2016, "TRV"): "gap"}


def test_a_late_start_or_early_stop_is_not_a_gap(session):
    add(session, "AAAA", "TRV", 2015, 200, skip=(1, 2, 3))
    add(session, "AAAA", "TRV", 2016, 200, skip=(10, 11, 12))
    assert kinds(session) == {}


def test_gap_in_a_small_year_is_ignored(session):
    add(session, "AAAA", "TRV", 2015, 10, skip=(6,))
    assert kinds(session) == {}


def test_missing_year_is_flagged_once_at_the_start_of_the_run(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2020: 200})
    add_years(session, "AAAA", "TNRV", {2015: 200, 2016: 200})
    add_years(session, "BBBB", "TRV", {2015: 10, 2020: 10})
    add_years(session, "CCCC", "TRV", {2010: 200, 2020: 200})
    assert kinds(session) == {
        ("AAAA", 2017, "TRV"): "missing",
        ("AAAA", 2017, "TNRV"): "missing",
        ("CCCC", 2011, "TRV"): "missing",
    }


def test_a_year_is_only_flagged_for_one_reason(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2017: 200})
    add(session, "AAAA", "TRV", 2018, 100, skip=(5,))  # also a big drop
    assert kinds(session) == {("AAAA", 2018, "TRV"): "gap"}


def test_refresh_creates_anomalies_once(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 400})
    assert quality.refresh_anomalies(session) == {"anomalies_created": 1, "anomalies_removed": 0}
    anomaly = session.get(Anomaly, ("AAAA", 2018, "TRV"))
    assert (anomaly.type, anomaly.change) == ("spike", 1.0)
    assert (anomaly.resolution, anomaly.reason) == (None, None)
    assert anomaly.date_created == anomaly.date_updated
    assert quality.refresh_anomalies(session) == {"anomalies_created": 0, "anomalies_removed": 0}


def test_refresh_keeps_resolved_anomalies_and_drops_stale_open_ones(session):
    for unit in ("AAAA", "BBBB"):
        add_years(session, unit, "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 400})
    quality.refresh_anomalies(session)
    session.get(Anomaly, ("AAAA", 2018, "TRV")).resolution = "data error"
    session.commit()

    session.execute(delete(Metric))
    session.commit()
    assert quality.refresh_anomalies(session)["anomalies_removed"] == 1
    assert session.scalars(select(Anomaly.unit_code)).all() == ["AAAA"]


def test_refresh_updates_the_type_of_open_anomalies_only(session):
    for unit in ("AAAA", "BBBB"):
        add_years(session, unit, "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 400})
    quality.refresh_anomalies(session)
    session.get(Anomaly, ("BBBB", 2018, "TRV")).resolution = "correct"
    session.execute(delete(Metric).where(Metric.year == 2018))
    for unit in ("AAAA", "BBBB"):
        add(session, unit, "TRV", 2018, 40)

    result = quality.refresh_anomalies(session)
    assert result == {"anomalies_created": 0, "anomalies_removed": 0}
    assert session.get(Anomaly, ("AAAA", 2018, "TRV")).type == "drop"
    assert session.get(Anomaly, ("BBBB", 2018, "TRV")).type == "spike"


def test_refresh_updates_the_change_when_the_type_stays_the_same(session):
    add_years(session, "AAAA", "TRV", {2015: 200, 2016: 200, 2017: 200, 2018: 800})
    quality.refresh_anomalies(session)
    session.execute(delete(Metric).where(Metric.year == 2018))
    add(session, "AAAA", "TRV", 2018, 500)  # still a spike, but +150% instead of +300%

    assert quality.refresh_anomalies(session) == {"anomalies_created": 0, "anomalies_removed": 0}
    anomaly = session.get(Anomaly, ("AAAA", 2018, "TRV"))
    assert (anomaly.type, anomaly.change) == ("spike", 1.5)
