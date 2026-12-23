from click.testing import CliRunner
from sqlalchemy import func, select

from app import config
from app.cli import cli
from app.database import Metric, session_scope


def metric_count():
    with session_scope() as s:
        return s.scalar(select(func.count()).select_from(Metric))


def test_load_and_clear(db, data_dir):
    runner = CliRunner()
    result = runner.invoke(cli, ["load", "--data-dir", str(data_dir)])
    assert result.exit_code == 0, result.output
    assert "metrics_loaded: 5" in result.output
    assert metric_count() == 5

    result = runner.invoke(cli, ["clear", "--yes"])
    assert result.exit_code == 0
    assert "cleared" in result.output
    assert metric_count() == 0


def test_load_uses_configured_data_dir(db, data_dir, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", data_dir)
    result = CliRunner().invoke(cli, ["load"])
    assert result.exit_code == 0, result.output
    assert metric_count() == 5


def test_clear_prompts_and_can_abort(db, data_dir):
    runner = CliRunner()
    runner.invoke(cli, ["load", "--data-dir", str(data_dir)])

    result = runner.invoke(cli, ["clear"], input="n\n")
    assert result.exit_code != 0
    assert metric_count() == 5

    result = runner.invoke(cli, ["clear"], input="y\n")
    assert result.exit_code == 0
    assert metric_count() == 0
