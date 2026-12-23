import pytest
from fastapi.testclient import TestClient

from app import config, database
from app.main import app

UNITS_CSV = """"UnitCode","UnitName","FullName","UnitDesignationCode","UnitDesignationName","UnitLifecycle","Region","RegionName","StateCodes"
"AAAA","Alpha","Alpha National Park","NP","National Park","Active","PW","Pacific West","CA;NV"
"BBBB","Beta","Beta National Monument","NM","National Monument","Active","","","TX"
"CCCC","Gamma","Gamma Historic Site","HS","Historic Site","Active","SE","Southeast",""
"""

METRICS_CSV = """"UnitCode","Year","Month","Statistic","Value"
"AAAA",2020,1,"TRV",100
"AAAA",2020,1,"TNRV",0
"AAAA",2020,2,"TRV",200
"AAAA",2021,1,"TRV",300
"BBBB",2020,1,"TRV",-5
"ZZZZ",2020,1,"TRV",7
"""

METADATA_XML = """<?xml version="1.0" encoding="UTF-8"?>
<eml:eml xmlns:eml="https://eml.ecoinformatics.org/eml-2.2.0">
  <dataset>
    <coverage>
      <geographicCoverage>
        <geographicDescription>NPS Content Unit Link: AAAA</geographicDescription>
        <boundingCoordinates>
          <westBoundingCoordinate>-110.0</westBoundingCoordinate>
          <eastBoundingCoordinate>-100.0</eastBoundingCoordinate>
          <northBoundingCoordinate>40.0</northBoundingCoordinate>
          <southBoundingCoordinate>30.0</southBoundingCoordinate>
        </boundingCoordinates>
      </geographicCoverage>
      <geographicCoverage>
        <geographicDescription>NPS Content Unit Link: ZZZZ</geographicDescription>
        <boundingCoordinates>
          <westBoundingCoordinate>-1</westBoundingCoordinate>
          <eastBoundingCoordinate>1</eastBoundingCoordinate>
          <northBoundingCoordinate>1</northBoundingCoordinate>
          <southBoundingCoordinate>-1</southBoundingCoordinate>
        </boundingCoordinates>
      </geographicCoverage>
      <geographicCoverage>
        <geographicDescription>Something else</geographicDescription>
        <boundingCoordinates>
          <westBoundingCoordinate>0</westBoundingCoordinate>
          <eastBoundingCoordinate>0</eastBoundingCoordinate>
          <northBoundingCoordinate>0</northBoundingCoordinate>
          <southBoundingCoordinate>0</southBoundingCoordinate>
        </boundingCoordinates>
      </geographicCoverage>
      <geographicCoverage>
        <geographicDescription>NPS Content Unit Link: BBBB</geographicDescription>
      </geographicCoverage>
    </coverage>
    <dataTable>
      <attributeList><attribute><attributeName>Statistic</attributeName>
        <codeDefinition><code>TRV</code><definition>Recreation Visits</definition></codeDefinition>
        <codeDefinition><code>TNRV</code><definition>Non-Recreation Visits</definition></codeDefinition>
      </attribute></attributeList>
    </dataTable>
    <dataTable>
      <attributeList><attribute><attributeName>Statistic</attributeName>
        <codeDefinition><code>TRV</code><definition>Recreation Visits</definition></codeDefinition>
      </attribute></attributeList>
    </dataTable>
  </dataset>
</eml:eml>
"""


@pytest.fixture
def data_dir(tmp_path):
    d = tmp_path / "data"
    d.mkdir()
    (d / "units.csv").write_text(UNITS_CSV, encoding="utf-8")
    (d / "Main_Data.csv").write_text(METRICS_CSV, encoding="utf-8")
    (d / "NPS_VUStats_Data_2024_metadata.xml").write_text(METADATA_XML, encoding="utf-8")
    return d


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
    database.reset_engine()
    yield
    database.reset_engine()


@pytest.fixture
def session(db):
    with database.session_scope() as s:
        yield s


@pytest.fixture
def loaded(session, data_dir):
    from app import loader

    loader.load_all(session, data_dir)
    return session


@pytest.fixture
def client(loaded):
    return TestClient(app)
