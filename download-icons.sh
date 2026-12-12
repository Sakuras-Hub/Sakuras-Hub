#!/usr/bin/env bash
# Download every site icon and pack it into the website. Safe to stop and re-run.
#   ./download-icons.sh             fetch what is missing (and retry past failures)
#   ./download-icons.sh --refresh   start over and fetch everything again
set -e
cd "$(dirname "$0")"
python3 -m pip install --quiet --upgrade pillow
python3 scripts/tools/build_favicons.py --retry-failed "$@"
python3 scripts/tools/build-sections.py
echo "Done. Commit the assets/favicons and sections folders."
