#!/usr/bin/env python3
"""Turns the dashboard's four JSON exports into one CSV for psql \\copy.

The CSV has three columns: project_code, src, row (the record as JSON text). All mapping from those records
to tables happens in load.sql, so the mapping stays reviewable as SQL.

Usage: stage_csv.py <dir with kih.json, kih-zasoby.json, senior.json, senior-zasoby.json> <out.csv>

The input files hold real programme assessments and are never committed; keep them outside the repository
(CLAUDE.md).
"""
import csv
import json
import sys
from pathlib import Path

FILES = [
    ("kih", "items", "kih.json"),
    ("kih", "resources", "kih-zasoby.json"),
    ("senior", "items", "senior.json"),
    ("senior", "resources", "senior-zasoby.json"),
]


def main(src_dir: str, out_path: str) -> int:
    src = Path(src_dir)
    counts = {}
    with open(out_path, "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, quoting=csv.QUOTE_ALL, lineterminator="\n")
        for project_code, kind, name in FILES:
            path = src / name
            if not path.exists():
                print(f"missing: {path}", file=sys.stderr)
                return 1
            doc = json.loads(path.read_text(encoding="utf-8"))
            rows = doc["rows"] if isinstance(doc, dict) else doc
            for row in rows:
                w.writerow([project_code, kind, json.dumps(row, ensure_ascii=False)])
            counts[f"{project_code}/{kind}"] = len(rows)
    for k, v in counts.items():
        print(f"{k}: {v} rows", file=sys.stderr)
    print(f"total: {sum(counts.values())} rows -> {out_path}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
