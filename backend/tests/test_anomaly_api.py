import pytest
from fastapi.testclient import TestClient

from app import config, quality
from app.main import app
from tests.test_quality import add, add_years


@pytest.fixture
def anomaly_client(loaded):
    """CCCC has a spike in TRV and AAAA a drop in TV, both in 2023."""
    add_years(loaded, "CCCC", "TRV", {2020: 200, 2021: 200, 2022: 200, 2023: 400})
    add_years(loaded, "AAAA", "TV", {2020: 400, 2021: 400, 2022: 400, 2023: 100})
    quality.refresh_anomalies(loaded)
    return TestClient(app)


def test_list_anomalies(anomaly_client):
    body = anomaly_client.get("/anomalies").json()
    assert body["total"] == 2
    first, second = body["items"]
    assert (first["unit_code"], first["park_name"], first["metric_name"]) == (
        "AAAA",
        "Alpha National Park",
        "TV",  # no description, so the code is shown
    )
    assert (first["type"], first["year"], first["resolution"], first["reason"]) == (
        "drop",
        2023,
        None,
        None,
    )
    assert (second["unit_code"], second["metric_name"], second["type"]) == (
        "CCCC",
        "Recreation Visits",
        "spike",
    )


def test_filter_anomalies(anomaly_client):
    def codes(**params):
        items = anomaly_client.get("/anomalies", params=params).json()["items"]
        return [i["unit_code"] for i in items]

    assert codes(status="open") == ["AAAA", "CCCC"]
    assert codes(status="resolved") == []
    assert codes(type="spike") == ["CCCC"]
    assert codes(unit_code="aaaa") == ["AAAA"]
    assert codes(metric="trv") == ["CCCC"]
    assert codes(limit=1, offset=1) == ["CCCC"]
    assert anomaly_client.get("/anomalies", params={"limit": 1}).json()["total"] == 2


def test_anomalies_report_the_size_of_the_change(anomaly_client):
    items = anomaly_client.get("/anomalies").json()["items"]
    assert [(i["unit_code"], i["change"]) for i in items] == [("AAAA", -0.75), ("CCCC", 1.0)]


def test_filter_anomalies_by_park_type(anomaly_client):
    def codes(**params):
        items = anomaly_client.get("/anomalies", params=params).json()["items"]
        return [i["unit_code"] for i in items]

    assert codes(designation_name="National Park") == ["AAAA"]
    assert codes(designation_name="Historic Site") == ["CCCC"]
    assert codes(designation_name="National Monument") == []
    assert (
        anomaly_client.get("/anomalies", params={"designation_name": "Historic Site"}).json()[
            "total"
        ]
        == 1
    )


def test_filter_anomalies_by_park_name(anomaly_client):
    def codes(q):
        items = anomaly_client.get("/anomalies", params={"q": q}).json()["items"]
        return [i["unit_code"] for i in items]

    assert codes("alpha") == ["AAAA"]  # case-insensitive, part of the full name
    assert codes("Historic Site") == ["CCCC"]
    assert codes("o") == ["AAAA", "CCCC"]  # Alpha National Park, Gamma Historic Site
    assert codes("zzz") == []
    assert anomaly_client.get("/anomalies", params={"q": "alpha"}).json()["total"] == 1


def test_sort_anomalies_by_severity(anomaly_client, loaded):
    # BBBB gets a gap in 2023, which has no size, so it sorts after every spike and drop
    add(loaded, "BBBB", "TRV", 2022, 200)
    add(loaded, "BBBB", "TRV", 2023, 200, skip=(6,))
    quality.refresh_anomalies(loaded)

    def codes(**params):
        items = anomaly_client.get("/anomalies", params=params).json()["items"]
        return [i["unit_code"] for i in items]

    assert codes() == ["AAAA", "BBBB", "CCCC"]  # newest year, then park name
    assert codes(sort="severity") == ["CCCC", "AAAA", "BBBB"]  # +100%, -75%, then the gap
    assert codes(sort="severity", limit=1, offset=1) == ["AAAA"]


def test_resolve_and_edit_an_anomaly(anomaly_client):
    url = "/anomalies/cccc/trv/2023"
    response = anomaly_client.put(
        url, json={"resolution": "data error", "reason": "  New counter "}
    )
    assert response.status_code == 200
    body = response.json()
    assert (body["resolution"], body["reason"]) == ("data error", "New counter")
    assert body["date_updated"] >= body["date_created"]

    def codes(status):
        items = anomaly_client.get("/anomalies", params={"status": status}).json()["items"]
        return [i["unit_code"] for i in items]

    assert codes("open") == ["AAAA"]
    assert codes("resolved") == ["CCCC"]

    body = anomaly_client.put(url, json={"resolution": "correct"}).json()
    assert (body["resolution"], body["reason"]) == ("correct", None)


def test_resolve_rejects_unknown_anomalies_and_categories(anomaly_client):
    assert (
        anomaly_client.put("/anomalies/AAAA/TV/1999", json={"resolution": "correct"}).status_code
        == 404
    )
    assert (
        anomaly_client.put("/anomalies/AAAA/TV/2023", json={"resolution": "nope"}).status_code
        == 422
    )


def test_park_metrics_include_the_park_anomalies(anomaly_client):
    anomalies = anomaly_client.get("/parks/AAAA/metrics").json()["anomalies"]
    assert [(a["metric"], a["year"], a["type"]) for a in anomalies] == [("TV", 2023, "drop")]
    assert anomaly_client.get("/parks/BBBB/metrics").json()["anomalies"] == []


def test_resolutions_can_be_written_cross_origin(anomaly_client):
    response = anomaly_client.options(
        "/anomalies/AAAA/TV/2023",
        headers={
            "Origin": config.CORS_ORIGINS[0],
            "Access-Control-Request-Method": "PUT",
        },
    )
    assert response.status_code == 200
    assert "PUT" in response.headers["access-control-allow-methods"]
