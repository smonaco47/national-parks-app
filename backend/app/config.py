import os
from pathlib import Path

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./parks.db")
DATA_DIR = Path(os.environ.get("DATA_DIR", "../data"))
CORS_ORIGINS = [o for o in os.environ.get("CORS_ORIGINS", "*").split(",") if o]
DEFAULT_YEAR = int(os.environ.get("DEFAULT_YEAR", "2024"))
