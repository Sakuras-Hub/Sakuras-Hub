"""Keep every JSON file readable, in one consistent shape.

    python scripts/tools/format_json.py           # rewrite the files that are not formatted yet
    python scripts/tools/format_json.py --check   # change nothing; exit 1 if a file is not formatted

The shape is: two spaces of indentation, one item per line, real UTF-8 characters
(no \\u escapes), and one newline at the end. Every writer in the project uses it,
and tests/test_site_build.py fails if a file drifts.
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SKIP_DIRS = {"node_modules", ".git"}


def json_files():
    found = []
    for path in glob.glob(os.path.join(ROOT, "**", "*.json"), recursive=True):
        rel = os.path.relpath(path, ROOT)
        if any(part in SKIP_DIRS for part in rel.split(os.sep)):
            continue
        found.append(rel)
    return sorted(found)


def formatted(path):
    """Return the canonical text, or None when the file cannot be read as JSON."""
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        print(f"{os.path.relpath(path, ROOT)}: {e}")
        return None
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def main(args):
    check = "--check" in args
    stale = []
    for rel in json_files():
        path = os.path.join(ROOT, rel)
        text = formatted(path)
        if text is None:
            stale.append(rel)
            continue
        with open(path, encoding="utf-8") as f:
            current = f.read()
        if current == text:
            continue
        stale.append(rel)
        if not check:
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                f.write(text)

    if check:
        if stale:
            print("Not formatted (run python3 scripts/tools/format_json.py):")
            for rel in stale:
                print("  " + rel)
            return 1
        print("All JSON files are formatted.")
        return 0

    if stale:
        print(f"Formatted {len(stale)} file(s):")
        for rel in stale:
            print("  " + rel)
    else:
        print("All JSON files were already formatted.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
