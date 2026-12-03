"""Check data/products.json for mistakes, in plain language.

    python scripts/tools/check_products.py                 # check the rules
    python scripts/tools/check_products.py --check-links   # also open every download / info link

ERROR   = the page would ignore or refuse this. Fix it.
WARNING = it works, but check it (for example text that will be cut short).
Exit code 1 when there are errors, so GitHub shows a red cross.

The same rules are applied by the Products page itself (it skips bad entries instead of breaking).
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

FILE = os.environ.get("PRODUCTS_JSON", "data/products.json")
PLATFORMS = ["windows", "linux", "android", "mac"]
STATUSES = {"", "new", "beta", "soon"}
LIMITS = {"name": 80, "icon": 8, "version": 20, "desc": 700, "action": 30, "note": 80, "href": 500, "more": 500,
          "tag": 30, "h": 80, "item": 500, "eta": 40, "platform": 20}
MAX = {"tags": 8, "sections": 12, "items": 30, "upcoming_platforms": 6}
UA = "Mozilla/5.0 (compatible; SakurasHub-products-check/1.0)"


class Report:
    def __init__(self):
        self.errors, self.warnings = [], []

    def error(self, where, msg):
        self.errors.append(f"ERROR   {where}: {msg}")

    def warn(self, where, msg):
        self.warnings.append(f"WARNING {where}: {msg}")


def text_field(rep, where, obj, key, limit=None, label=None):
    v = obj.get(key)
    if v is None or v == "":
        return ""
    if key == "version" and isinstance(v, (int, float)) and not isinstance(v, bool):
        v = str(v)
    if not isinstance(v, str):
        rep.error(where, f"'{key}' must be text, not {type(v).__name__}")
        return ""
    limit = limit or LIMITS.get(key)
    if limit and len(v.strip()) > limit:
        rep.warn(where, f"'{key}' is {len(v.strip())} characters; the page cuts it at {limit}")
    return v.strip()


def link_ok(rep, where, key, value):
    if not value:
        return
    if re.match(r"^https://", value, re.I):
        return
    if re.match(r"^http://", value, re.I):
        rep.warn(where, f"'{key}' uses http://, not https:// ({value})")
        return
    if re.match(r"^(#|\.{0,2}/)", value):
        return
    rep.error(where, f"'{key}' is not a web address the page will accept: {value[:60]!r} (it must start with https://)")


def check_app(rep, where, a):
    if not isinstance(a, dict):
        rep.error(where, "this entry must be an object ({ ... }), the page skips it")
        return None
    name = text_field(rep, where, a, "name")
    if not name:
        rep.error(where, "needs a 'name'. Without one the page skips it")
        return None
    where = f"{where} '{name}'"
    for k in ("icon", "version", "desc", "action", "note"):
        text_field(rep, where, a, k)
    status = a.get("status", "")
    if status not in STATUSES:
        rep.error(where, f"'status' must be new, beta, soon or empty, not {status!r}")
    tags = a.get("tags", [])
    if not isinstance(tags, list):
        rep.error(where, "'tags' must be a list like [\"Tor\", \"Privacy\"]")
    else:
        if len(tags) > MAX["tags"]:
            rep.warn(where, f"{len(tags)} tags; the page shows the first {MAX['tags']}")
        for t in tags:
            if not isinstance(t, str):
                rep.error(where, f"every tag must be text, found {t!r}")
            elif len(t.strip()) > LIMITS["tag"]:
                rep.warn(where, f"tag {t[:20]!r} is longer than {LIMITS['tag']} characters")
    href = text_field(rep, where, a, "href")
    more = text_field(rep, where, a, "more")
    link_ok(rep, where, "href", href)
    link_ok(rep, where, "more", more)
    if "direct" in a and not isinstance(a["direct"], bool):
        rep.error(where, "'direct' must be true or false (no quotes)")
    if a.get("direct") is True and not href:
        rep.warn(where, "'direct' is true but there is no 'href' (download link)")
    if not href:
        rep.warn(where, "no 'href' yet, so the button will say \"Coming soon\"")
    feats = a.get("features", [])
    if not isinstance(feats, list):
        rep.error(where, "'features' must be a list of { \"h\": heading, \"items\": [lines] }")
    else:
        if len(feats) > MAX["sections"]:
            rep.warn(where, f"{len(feats)} feature sections; the page shows the first {MAX['sections']}")
        for i, sec in enumerate(feats, 1):
            w = f"{where} feature section #{i}"
            if not isinstance(sec, dict):
                rep.error(w, "must be { \"h\": heading, \"items\": [lines] }")
                continue
            h = text_field(rep, w, sec, "h")
            items = sec.get("items", [])
            if not h:
                rep.error(w, "needs a heading in 'h'. The page skips the section")
            if not isinstance(items, list) or not items:
                rep.error(w, "'items' must be a list with at least one line")
                continue
            if len(items) > MAX["items"]:
                rep.warn(w, f"{len(items)} lines; the page shows the first {MAX['items']}")
            for it in items:
                if not isinstance(it, str) or not it.strip():
                    rep.error(w, f"every line must be text, found {it!r}")
                elif len(it.strip()) > LIMITS["item"]:
                    rep.warn(w, f"a line is {len(it.strip())} characters; the page cuts it at {LIMITS['item']}")
    return name


def check_upcoming(rep, where, u):
    if not isinstance(u, dict):
        rep.error(where, "this entry must be an object ({ ... }), the page skips it")
        return None
    name = text_field(rep, where, u, "name")
    if not name:
        rep.error(where, "needs a 'name'. Without one the page skips it")
        return None
    where = f"{where} '{name}'"
    for k in ("icon", "desc", "eta"):
        text_field(rep, where, u, k)
    if u.get("status", "soon") not in STATUSES:
        rep.error(where, f"'status' must be new, beta or soon, not {u.get('status')!r}")
    plats = u.get("platforms", [])
    if not isinstance(plats, list) or not all(isinstance(x, str) for x in plats):
        rep.error(where, "'platforms' must be a list of text like [\"Android\", \"Windows\"]")
    elif len(plats) > MAX["upcoming_platforms"]:
        rep.warn(where, f"{len(plats)} platforms; the page shows the first {MAX['upcoming_platforms']}")
    return name


def check(data):
    rep = Report()
    names = []
    if not isinstance(data, dict):
        rep.error("file", "the top level must be an object { ... } with 'apps' and 'upcoming'")
        return rep, names
    apps = data.get("apps")
    if not isinstance(apps, dict):
        rep.error("file", "needs an 'apps' section: { \"windows\": [ ... ], \"linux\": [ ... ] ... }. Without it the page shows an error")
        apps = {}
    for key in apps:
        if key not in PLATFORMS:
            rep.error("apps", f"'{key}' is not a platform the page knows ({', '.join(PLATFORMS)}). Its apps are ignored")
    for plat in PLATFORMS:
        lst = apps.get(plat, [])
        if not isinstance(lst, list):
            rep.error(f"apps › {plat}", "must be a list [ ... ]")
            continue
        seen = set()
        for i, a in enumerate(lst, 1):
            n = check_app(rep, f"apps › {plat} › #{i}", a)
            if n:
                if n.lower() in seen:
                    rep.warn(f"apps › {plat}", f"'{n}' is listed twice")
                seen.add(n.lower())
                names.append((plat, n, a))
    up = data.get("upcoming", [])
    if not isinstance(up, list):
        rep.error("upcoming", "must be a list [ ... ]")
        up = []
    for i, u in enumerate(up, 1):
        check_upcoming(rep, f"upcoming › #{i}", u)
    return rep, names


def link_works(url, timeout=25):
    """Open the address like a browser would (follow redirects, ask for 1 byte only)."""
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": "bytes=0-0", "Accept": "*/*"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return True, f"HTTP {r.status}"
    except urllib.error.HTTPError as e:
        return (e.code in (401, 403, 429)), f"HTTP {e.code}"      # guarded but present
    except Exception as e:
        return False, type(getattr(e, "reason", e)).__name__


def main():
    try:
        with open(FILE, encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        print(f"ERROR   {FILE} was not found.")
        return 1
    except json.JSONDecodeError as e:
        print(f"ERROR   {FILE} is not valid JSON: {e.msg} at line {e.lineno}, column {e.colno}.")
        print("        Usual causes: a missing comma between items, an extra comma after the last item, or a missing quote.")
        return 1

    rep, apps = check(data)

    if "--check-links" in sys.argv:
        for plat, name, a in apps:
            for key in ("href", "more"):
                url = (a.get(key) or "").strip()
                if re.match(r"^https?://", url, re.I):
                    ok, why = link_works(url)
                    if not ok:
                        rep.error(f"apps › {plat} › '{name}' › {key}", f"the link does not work right now ({why}): {url}")

    for line in rep.errors + rep.warnings:
        print(line)
    n_apps = len(apps)
    n_up = len(data.get("upcoming", [])) if isinstance(data, dict) and isinstance(data.get("upcoming"), list) else 0
    print(f"\n{FILE}: {n_apps} app(s), {n_up} roadmap item(s), {len(rep.errors)} error(s), {len(rep.warnings)} warning(s).")
    return 1 if rep.errors else 0


if __name__ == "__main__":
    sys.exit(main())
