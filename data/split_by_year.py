"""Split Main_Data.csv into one CSV per year under data_by_year/<year>.csv."""
import csv
from pathlib import Path

DATA_DIR = Path(__file__).parent
SRC = DATA_DIR / "Main_Data.csv"
OUT_DIR = DATA_DIR / "data_by_year"


def main():
    OUT_DIR.mkdir(exist_ok=True)
    files = {}
    writers = {}
    try:
        with open(SRC, newline="", encoding="utf-8") as f:
            reader = csv.reader(f)
            header = next(reader)
            year_idx = header.index("Year")
            for row in reader:
                year = row[year_idx]
                if year not in writers:
                    files[year] = open(OUT_DIR / f"{year}.csv", "w", newline="", encoding="utf-8")
                    writers[year] = csv.writer(files[year], quoting=csv.QUOTE_NONNUMERIC)
                    writers[year].writerow(header)
                writers[year].writerow(
                    [v if i == 0 or header[i] == "Statistic" else int(v) for i, v in enumerate(row)]
                )
    finally:
        for fh in files.values():
            fh.close()
    print(f"Wrote {len(files)} files to {OUT_DIR}")


if __name__ == "__main__":
    main()
