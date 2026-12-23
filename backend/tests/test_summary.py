import pytest
from fastapi.testclient import TestClient

from app.database import Park
from app.main import app
from tests.test_quality import add


@pytest.fixture
def summary_client(loaded):
    """The latest year is 2021 (AAAA). BBBB and ZZZZ are stale and CCCC has no data."""
    loaded.add(Park(unit_code="NEWP", unit_name="Newpark", designation_name="National Park"))
    loaded.add(Park(unit_code="RETP", unit_name="Returning", designation_name="National Park"))
    loaded.add(Park(unit_code="STAL", unit_name="Stale", designation_name="National Park"))
    loaded.commit()
    add(loaded, "NEWP", "TRV", 2021, 10)
    add(loaded, "NEWP", "XYZ", 2021, 10)  # not in the metadata
    add(loaded, "AAAA", "TNRV", 2021, 10)  # AAAA reported TRV before, TNRV is new
    add(loaded, "RETP", "TRV", 2019, 10)
    add(loaded, "RETP", "TRV", 2021, 10)  # came back after a year off
    add(loaded, "STAL", "TRV", 2019, 10)
    add(loaded, "STAL", "TNRV", 2018, 10)
    return TestClient(app)


def summary(client, **params):
    return client.get("/parks/summary", params=params).json()


def codes(entries):
    return [e["unit_code"] for e in entries]


def test_summary_groups_parks(summary_client):
    body = summary(summary_client)
    assert body["latest_year"] == 2021
    assert codes(body["new_parks"]) == ["NEWP"]
    assert codes(body["new_metrics"]) == ["AAAA"]
    assert codes(body["active"]) == ["AAAA", "RETP"]
    assert codes(body["unreported"]) == ["CCCC"]
    sections = ["new_parks", "active", "stale", "unreported"]
    placed = [code for name in sections for code in codes(body[name])]
    assert sorted(placed) == sorted(set(placed))  # every park is in one section only


def test_new_park_lists_the_metrics_it_started_with(summary_client):
    (park,) = summary(summary_client)["new_parks"]
    assert park["park_name"] == "Newpark"
    assert park["designation_name"] == "National Park"
    assert park["last_year"] == 2021
    assert [(m["metric"], m["description"]) for m in park["metrics"]] == [
        ("TRV", "Recreation Visits"),
        ("XYZ", "XYZ"),  # no description, so the code is shown
    ]


def test_new_metric_for_a_park_that_reported_before(summary_client):
    (park,) = summary(summary_client)["new_metrics"]
    assert park["park_name"] == "Alpha National Park"
    assert [m["metric"] for m in park["metrics"]] == ["TNRV"]  # not TRV, reported since 2020


def test_a_park_that_came_back_is_not_new(summary_client):
    body = summary(summary_client)
    assert "RETP" not in codes(body["new_parks"]) + codes(body["new_metrics"])
    (returning,) = [p for p in body["active"] if p["unit_code"] == "RETP"]
    assert [m["metric"] for m in returning["metrics"]] == ["TRV"]


def test_stale_parks_show_when_they_last_reported_newest_first(summary_client):
    stale = summary(summary_client)["stale"]
    assert [(p["unit_code"], p["last_year"]) for p in stale] == [
        ("BBBB", 2020),
        ("ZZZZ", 2020),  # same year, so by name
        ("STAL", 2019),
    ]
    assert stale[2]["metrics"] == [{"metric": "TRV", "description": "Recreation Visits"}]
    # only what it reported in its last year, not TNRV from 2018


def test_unreported_parks_have_a_name_and_type_only(summary_client):
    (park,) = summary(summary_client)["unreported"]
    assert park["park_name"] == "Gamma Historic Site"
    assert park["designation_name"] == "Historic Site"
    assert park["last_year"] is None
    assert park["metrics"] == []


def test_summary_filters_by_name_and_type(summary_client):
    body = summary(summary_client, q="alpha")
    assert codes(body["active"]) == ["AAAA"]
    assert body["stale"] == body["unreported"] == body["new_parks"] == []
    assert body["latest_year"] == 2021  # the year does not depend on the filter

    body = summary(summary_client, designation_name="National Park")
    assert codes(body["active"]) == ["AAAA", "RETP"]
    assert codes(body["stale"]) == ["STAL"]


def test_summary_without_any_data(session):
    session.add(Park(unit_code="AAAA", unit_name="Alpha"))
    session.commit()
    body = summary(TestClient(app))
    assert body["latest_year"] is None
    assert codes(body["unreported"]) == ["AAAA"]
    assert body["active"] == body["stale"] == body["new_parks"] == body["new_metrics"] == []
