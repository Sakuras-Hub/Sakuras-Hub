"""Build the Guides tab of the Directory from the files in the guides/ folder.

Each guide is ONE small file in guides/ (see guides/README.md). Run from the repo root:

    python scripts/tools/build-guides.py          rebuild directory.html from guides/
    python scripts/tools/build-guides.py --check  only report if directory.html is out of date

It rewrites only the part of directory.html between the two  @gen:guides  comments,
so it is safe to run as often as you like.
"""
import html
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GUIDES = os.path.join(ROOT, "guides")
PAGE = os.path.join(ROOT, "directory.html")
BEGIN = "<!-- @gen:guides  generated from the files in guides/ (see guides/README.md); do not edit here -->"
END = "<!-- @/gen:guides -->"
KEYS = ("title", "icon", "section")


def fail(msg):
    sys.exit("build-guides: " + msg)


def read_guide(name):
    path = os.path.join(GUIDES, name)
    with open(path, encoding="utf-8") as f:
        text = f.read().replace("\r\n", "\n")
    head, sep, body = text.partition("\n---\n")
    if not sep:
        fail(f"{name}: needs a line with just --- between the settings and the text")
    meta = {}
    for line in head.split("\n"):
        if not line.strip():
            continue
        key, colon, val = line.partition(":")
        key = key.strip().lower()
        if not colon or key not in KEYS:
            fail(f"{name}: unknown setting line {line!r}. Allowed: title, icon, section")
        meta[key] = val.strip()
    for k in KEYS:
        if not meta.get(k):
            fail(f"{name}: missing '{k}:' at the top")
    body = body.strip("\n")
    if not body.strip():
        fail(f"{name}: the guide text is empty")
    return {"file": name, "title": meta["title"], "icon": meta["icon"], "section": meta["section"], "body": body}


def render(guides):
    order, by = [], {}
    for g in guides:
        if g["section"] not in by:
            by[g["section"]] = []
            order.append(g["section"])
        by[g["section"]].append(g)
    out = []
    for i, sec in enumerate(order):
        out.append(("  " if i == 0 else "\n    ") + f'<div class="helpful-section-hdr">{html.escape(sec, quote=False)}</div>\n    <div class="helpful-grid">\n')
        for g in by[sec]:
            out.append(
                '      <div class="helpful-entry">\n'
                '        <div class="helpful-entry-head">\n'
                f'          <div class="helpful-entry-icon">{g["icon"]}</div>\n'
                '          <div class="helpful-entry-meta">\n'
                f'            <div class="helpful-entry-title">{html.escape(g["title"], quote=False)}</div>\n'
                '          </div>\n'
                '        </div>\n'
                f'        <div class="helpful-entry-body">{g["body"]}</div>\n'
                '      </div>\n\n'
            )
        out.append("    </div>\n")
    return "".join(out)


def main():
    check = "--check" in sys.argv
    if not os.path.isdir(GUIDES):
        fail("the guides/ folder is missing")
    names = sorted(n for n in os.listdir(GUIDES) if n.endswith(".html") and not n.startswith("_"))
    if not names:
        fail("guides/ has no guide files")
    guides = [read_guide(n) for n in names]
    seen = {}
    for g in guides:
        if g["title"].lower() in seen:
            print(f"warning: {g['file']} and {seen[g['title'].lower()]} have the same title")
        seen[g["title"].lower()] = g["file"]
    with open(PAGE, encoding="utf-8") as f:
        page = f.read()
    new_inner = render(guides)
    if BEGIN in page:
        a = page.index(BEGIN) + len(BEGIN)
        b = page.index(END)
        new_page = page[:a] + "\n" + new_inner + page[b:]
    else:
        fail("directory.html has no @gen:guides markers yet")
    if new_page == page:
        print(f"Guides already up to date ({len(guides)} guides).")
        return 0
    if check:
        print("directory.html is out of date: run python scripts/tools/build-guides.py")
        return 1
    with open(PAGE, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_page)
    print(f"Rebuilt the Guides tab from {len(guides)} guide files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
