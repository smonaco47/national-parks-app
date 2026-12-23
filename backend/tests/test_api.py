def codes(body):
    return [p["unit_code"] for p in body["items"]]


def test_list_parks(client):
    body = client.get("/parks").json()
    assert body["total"] == 4
    assert codes(body) == ["AAAA", "BBBB", "CCCC", "ZZZZ"]
    alpha = body["items"][0]
    assert alpha["states"] == ["CA", "NV"]
    assert alpha["center_lat"] == 35.0
    assert body["items"][2]["states"] == []


def test_search_by_name_and_code(client):
    assert codes(client.get("/parks", params={"q": "gamma"}).json()) == ["CCCC"]
    assert codes(client.get("/parks", params={"q": "zzz"}).json()) == ["ZZZZ"]  # falls back to code
    assert codes(client.get("/parks", params={"q": "bbb"}).json()) == []  # full name wins over code
    assert codes(client.get("/parks", params={"q": "nomatch"}).json()) == []


def test_filter_by_state_and_designation(client):
    assert codes(client.get("/parks", params={"state": "nv"}).json()) == ["AAAA"]
    assert codes(client.get("/parks", params={"state": "N"}).json()) == []
    assert codes(client.get("/parks", params={"designation": "nm"}).json()) == ["BBBB"]


def test_pagination(client):
    body = client.get("/parks", params={"limit": 2, "offset": 1}).json()
    assert body["total"] == 4
    assert codes(body) == ["BBBB", "CCCC"]


def test_park_metrics_with_inlined_metadata(client):
    body = client.get("/parks/aaaa/metrics").json()
    assert body["park"]["unit_code"] == "AAAA"
    assert body["total"] == 3
    first = body["items"][0]
    assert first == {
        "metric": "TRV",
        "description": "Recreation Visits",
        "year": 2020,
        "month": 1,
        "value": 100,
    }


def test_metric_filters(client):
    body = client.get("/parks/AAAA/metrics", params={"metric": "trv", "year": 2020}).json()
    assert [(i["year"], i["month"]) for i in body["items"]] == [(2020, 1), (2020, 2)]
    assert client.get("/parks/AAAA/metrics", params={"metric": "TNRV"}).json()["total"] == 0


def test_metric_without_metadata_has_null_description(client):
    # ZZZZ's TRV is described, so remove the description to hit the outer join
    from app.database import MetricMetadata, session_scope

    with session_scope() as s:
        s.delete(s.get(MetricMetadata, "TRV"))
        s.commit()
    item = client.get("/parks/ZZZZ/metrics").json()["items"][0]
    assert item["description"] is None


def test_metrics_pagination(client):
    body = client.get("/parks/AAAA/metrics", params={"limit": 1, "offset": 2}).json()
    assert body["total"] == 3
    assert [i["year"] for i in body["items"]] == [2021]


def test_unknown_park_404(client):
    response = client.get("/parks/NOPE/metrics")
    assert response.status_code == 404


def test_cors_header(client):
    response = client.get("/parks", headers={"Origin": "http://localhost:5173"})
    assert response.headers["access-control-allow-origin"] == "*"


def test_search_falls_back_to_unit_name(client):
    from app.database import Park, session_scope

    with session_scope() as s:
        s.get(Park, "CCCC").full_name = None
        s.commit()
    assert codes(client.get("/parks", params={"q": "gam"}).json()) == ["CCCC"]


def values(body):
    return {p["unit_code"]: p["value"] for p in body["items"]}


def test_park_value_defaults_to_total_visits_for_default_year(client):
    body = client.get("/parks").json()
    assert (body["metric"], body["year"]) == ("TV", 2024)
    assert set(values(body).values()) == {None}


def test_park_value_sums_metric_for_year(client):
    body = client.get("/parks", params={"metric": "trv", "year": 2020}).json()
    assert values(body) == {"AAAA": 300, "BBBB": -5, "CCCC": None, "ZZZZ": 7}


def test_sort_by_value_puts_missing_last(client):
    params = {"metric": "TRV", "year": 2020}
    asc = client.get("/parks", params={**params, "sort": "value_asc"}).json()
    assert codes(asc) == ["BBBB", "ZZZZ", "AAAA", "CCCC"]
    desc = client.get("/parks", params={**params, "sort": "value_desc"}).json()
    assert codes(desc) == ["AAAA", "ZZZZ", "BBBB", "CCCC"]


def test_filter_by_designation_and_region_name(client):
    by_designation = client.get("/parks", params={"designation_name": "National Park"}).json()
    assert codes(by_designation) == ["AAAA"]
    assert codes(client.get("/parks", params={"region_name": "Southeast"}).json()) == ["CCCC"]


def test_has_metrics_filter(client):
    assert codes(client.get("/parks", params={"has_metrics": True}).json()) == [
        "AAAA",
        "BBBB",
        "ZZZZ",
    ]
    assert codes(client.get("/parks", params={"has_metrics": False}).json()) == ["CCCC"]


def test_filter_options(client):
    body = client.get("/parks/filters").json()
    assert body["states"] == ["CA", "NV", "TX"]
    assert body["designation_names"] == ["National Monument", "National Park"]
    assert body["region_names"] == ["Pacific West"]
    assert body["metrics"] == [
        {"metric": "TNRV", "description": "Non-Recreation Visits"},
        {"metric": "TRV", "description": "Recreation Visits"},
    ]


def test_available_metrics_lists_only_metrics_with_data(client):
    body = client.get("/parks/AAAA/metrics").json()
    assert body["available_metrics"] == [{"metric": "TRV", "description": "Recreation Visits"}]
    # the list ignores the metric filter
    filtered = client.get("/parks/AAAA/metrics", params={"metric": "TNRV"}).json()
    assert filtered["items"] == []
    assert filtered["available_metrics"] == body["available_metrics"]


def test_available_metrics_empty_for_park_without_data(client):
    assert client.get("/parks/CCCC/metrics").json()["available_metrics"] == []


def test_available_metrics_falls_back_to_code_without_description(client):
    from app.database import MetricMetadata, session_scope

    with session_scope() as s:
        s.delete(s.get(MetricMetadata, "TRV"))
        s.commit()
    body = client.get("/parks/AAAA/metrics").json()
    assert body["available_metrics"] == [{"metric": "TRV", "description": "TRV"}]
