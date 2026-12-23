from pathlib import Path

import click

from app import config, loader
from app.database import session_scope


@click.group()
def cli() -> None:
    """Utilities for loading and clearing the parks database."""


@cli.command()
@click.option(
    "--data-dir",
    type=click.Path(exists=True, file_okay=False, path_type=Path),
    default=lambda: config.DATA_DIR,
    help="Directory with Main_Data.csv, units.csv and the metadata XML.",
)
def load(data_dir: Path) -> None:
    """Incrementally load the data files (upsert; zero values are skipped)."""
    with session_scope() as session:
        result = loader.load_all(session, data_dir)
    for key, value in result.items():
        click.echo(f"{key}: {value}")


@cli.command()
@click.option("--yes", is_flag=True, help="Do not ask for confirmation.")
def clear(yes: bool) -> None:
    """Delete all data from the database, including anomaly resolutions."""
    if not yes:
        click.confirm("Delete all data, including anomaly resolutions?", abort=True)
    with session_scope() as session:
        loader.clear_all(session)
    click.echo("Database cleared.")


if __name__ == "__main__":  # pragma: no cover
    cli()
