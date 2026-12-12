"""Keep dated, compressed copies of the data that the whole site depends on.

    python scripts/tools/backup_data.py            # writes data/backups/info-YYYY-MM-DD.json.gz, keeps the newest 8

If a bad automatic update ever damages data/info.json, copy the newest good backup back
(gunzip it to data/info.json). Backups are not part of the website (see .vercelignore).
"""
import datetime
import glob
import gzip
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "info.json")
OUT = os.path.join(ROOT, "data", "backups")
KEEP = 8


def main(today=None):
    today = today or datetime.date.today().isoformat()
    with open(SRC, "rb") as f:
        raw = f.read()
    sites = json.loads(raw)                       # refuse to back up a file that is already broken
    if not isinstance(sites, list) or len(sites) < 100:
        print("info.json looks damaged or too small; not making a backup", file=sys.stderr)
        return 1
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, f"info-{today}.json.gz")
    tmp = dest + ".tmp"
    with gzip.open(tmp, "wb", compresslevel=9) as g:
        g.write(raw)
    shutil.move(tmp, dest)
    old = sorted(glob.glob(os.path.join(OUT, "info-*.json.gz")))
    for p in old[:-KEEP]:
        os.remove(p)
    print(f"Backed up {len(sites)} sites to {os.path.relpath(dest, ROOT)} ({len(old[-KEEP:])} kept)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
