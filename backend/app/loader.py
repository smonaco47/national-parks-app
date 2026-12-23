"""Incremental loaders for the files in /data. All loads are upserts."""

import csv
import xml.etree.ElementTree as ET
from collections.abc import Iterable, Iterator
from itertools import islice
from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from app import quality
from app.database import Anomaly, Metric, MetricMetadata, Park

BATCH_SIZE = 20_000
LINK_PREFIX = "NPS Content Unit Link:"

UNIT_COLUMNS = {
    "UnitName": "unit_name",
    "FullName": "full_name",
    "UnitDesignationCode": "designation_code",
    "UnitDesignationName": "designation_name",
    "UnitLifecycle": "lifecycle",
    "Region": "region",
    "RegionName": "region_name",
    "StateCodes": "states",
}


def _batches(rows: Iterable[dict], size: int = BATCH_SIZE) -> Iterator[list[dict]]:
    it = iter(rows)
    while batch := list(islice(it, size)):
        yield batch


def _upsert_parks(session: Session, rows: list[dict]) -> None:
    """Upsert park rows, overwriting only the columns present in each row.

    Rows with only a unit_code just make sure the park exists.
    """
    groups: dict[tuple[str, ...], list[dict]] = {}
    for row in rows:
        groups.setdefault(tuple(sorted(row)), []).append(row)
    for keys, group in groups.items():
        stmt = insert(Park)
        cols = [k for k in keys if k != "unit_code"]
        if cols:
            stmt = stmt.on_conflict_do_update(
                index_elements=["unit_code"], set_={c: stmt.excluded[c] for c in cols}
            )
        else:
            stmt = stmt.on_conflict_do_nothing()
        session.execute(stmt, group)


def load_units(session: Session, path: Path) -> int:
    with open(path, newline="", encoding="utf-8") as f:
        rows = [
            {"unit_code": r["UnitCode"]}
            | {dst: r[src] or None for src, dst in UNIT_COLUMNS.items()}
            for r in csv.DictReader(f)
        ]
    _upsert_parks(session, rows)
    session.commit()
    return len(rows)


def parse_metadata(path: Path) -> tuple[dict[str, str], dict[str, dict[str, float]]]:
    """Return ({metric code: description}, {unit code: bounding box}) from the EML XML."""
    root = ET.parse(path).getroot()
    descriptions = {
        cd.findtext("code"): cd.findtext("definition") for cd in root.iter("codeDefinition")
    }
    boxes: dict[str, dict[str, float]] = {}
    for gc in root.iter("geographicCoverage"):
        desc = gc.findtext("geographicDescription", "")
        bc = gc.find("boundingCoordinates")
        if not desc.startswith(LINK_PREFIX) or bc is None:
            continue
        boxes[desc.removeprefix(LINK_PREFIX).strip()] = {
            side: float(bc.findtext(f"{side}BoundingCoordinate"))
            for side in ("west", "east", "north", "south")
        }
    return descriptions, boxes


def load_metadata(session: Session, path: Path) -> tuple[int, int]:
    """Load metric descriptions and park bounding boxes. Returns (descriptions, boxes)."""
    descriptions, boxes = parse_metadata(path)
    for code, description in descriptions.items():
        stmt = insert(MetricMetadata).values(metric=code, description=description)
        session.execute(
            stmt.on_conflict_do_update(
                index_elements=["metric"], set_={"description": stmt.excluded.description}
            )
        )
    _upsert_parks(
        session,
        [
            {
                "unit_code": code,
                **box,
                "center_lat": (box["north"] + box["south"]) / 2,
                "center_lon": (box["west"] + box["east"]) / 2,
            }
            for code, box in boxes.items()
        ],
    )
    session.commit()
    return len(descriptions), len(boxes)


def load_metrics(session: Session, path: Path) -> tuple[int, int]:
    """Upsert non-zero metrics. Returns (rows loaded, zero rows skipped)."""
    loaded = skipped = 0

    def rows() -> Iterator[dict]:
        nonlocal skipped
        with open(path, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                value = int(r["Value"])
                if value == 0:  # zero means the metric was not reported
                    skipped += 1
                    continue
                yield {
                    "unit_code": r["UnitCode"],
                    "year": int(r["Year"]),
                    "month": int(r["Month"]),
                    "metric": r["Statistic"],
                    "value": value,
                }

    for batch in _batches(rows()):
        # Every unit gets a park row, even if it is missing from units.csv.
        _upsert_parks(session, [{"unit_code": c} for c in {r["unit_code"] for r in batch}])
        stmt = insert(Metric)
        session.execute(
            stmt.on_conflict_do_update(
                index_elements=["unit_code", "year", "month", "metric"],
                set_={"value": stmt.excluded.value},
            ),
            batch,
        )
        loaded += len(batch)
    session.commit()
    return loaded, skipped


def load_all(session: Session, data_dir: Path) -> dict[str, int]:
    units = load_units(session, data_dir / "units.csv")
    descriptions, boxes = load_metadata(session, data_dir / "NPS_VUStats_Data_2024_metadata.xml")
    loaded, skipped = load_metrics(session, data_dir / "Main_Data.csv")
    return {
        "units": units,
        "metric_descriptions": descriptions,
        "bounding_boxes": boxes,
        "metrics_loaded": loaded,
        "zeros_skipped": skipped,
        **quality.refresh_anomalies(session),
    }


def clear_all(session: Session) -> None:
    """Delete everything, including anomaly resolutions."""
    for model in (Anomaly, Metric, MetricMetadata, Park):
        session.execute(delete(model))
    session.commit()
