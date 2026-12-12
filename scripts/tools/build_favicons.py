"""Download every listed site's favicon ONCE and pack them into the website itself.

    python scripts/tools/build_favicons.py                 # fetch icons for sites that have none yet
    python scripts/tools/build_favicons.py --limit 500     # at most 500 new sites this run
    python scripts/tools/build_favicons.py --budget 1500   # stop fetching after 1500 seconds
    python scripts/tools/build_favicons.py --retry-failed  # also retry sites that failed before
    python scripts/tools/build_favicons.py --refresh       # re-download everything

Why: visitors never contact a listed site (or any icon service) to show its icon. The icons are
shrunk to 32x32, identical ones are stored once, and everything is packed into a few small
sprite sheets that the Directory page reads from your own domain, so it loads fast and
nothing is sent about the sites people browse.

Output (all inside assets/favicons/):
    map.json        which sprite tile belongs to which site
    s0.webp, s1...  the sprite sheets (PER tiles each, COLS tiles per row)

Sites that have no usable icon get a coloured letter tile drawn by the page, so every
entry still has an icon. Failed sites are retried after RETRY_DAYS days.

Safety: the sites in the list are untrusted. This script only talks http(s), refuses addresses
that point inside a private network, caps every download, and never runs anything it fetched.
"""
import argparse
import datetime
import hashlib
import io
import ipaddress
import json
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import quote, urljoin, urlparse

from PIL import Image, ImageFile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
INFO_JSON = os.path.join(ROOT, "data", "info.json")
OUT_DIR = os.path.join(ROOT, "assets", "favicons")
MAP_PATH = os.path.join(OUT_DIR, "map.json")

TILE = 32            # stored size in pixels (shown at 20-30px, so it stays sharp on 2x screens)
COLS = 20            # tiles per sprite row
PER = 400            # tiles per sprite sheet (COLS x 20 rows)
ROWS = PER // COLS
RETRY_DAYS = 10
MAX_HTML = 300_000   # bytes of a home page we are willing to read
MAX_ICON = 600_000   # bytes of one icon file
TIMEOUT = 8
UA = "Mozilla/5.0 (compatible; SakurasHubIconBot/1.0; +https://github.com/Sakuras-Hub/Sakuras-Hub)"

Image.MAX_IMAGE_PIXELS = 16_000_000   # refuse decompression bombs
ImageFile.LOAD_TRUNCATED_IMAGES = False

ALLOW_PRIVATE = False  # tests only


# ----------------------------------------------------------------- safe fetching
def _public_host(host):
    """True when every address the name points at is a normal public address."""
    if ALLOW_PRIVATE:
        return True
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global:
            return False
    return bool(infos)


class _SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        p = urlparse(newurl)
        if p.scheme not in ("http", "https") or not p.hostname or not _public_host(p.hostname):
            raise urllib.error.URLError("redirect to a blocked address")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = urllib.request.build_opener(_SafeRedirect())


def fetch(url, limit):
    """GET url and return (final_url, bytes) or None. Never reads more than `limit` bytes."""
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname or not _public_host(p.hostname):
        return None
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    try:
        with _OPENER.open(req, timeout=TIMEOUT) as r:
            data = r.read(limit + 1)
            if len(data) > limit:
                return None
            return r.geturl(), data
    except Exception:
        return None


# ----------------------------------------------------------------- finding the icon
_LINK = re.compile(r"<link\b[^>]*>", re.I)
_ATTR = re.compile(r'([a-zA-Z\-:]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))')


def icon_candidates(page_url, html):
    """Icon URLs named in the page, best first."""
    found = []
    for tag in _LINK.findall(html):
        attrs = {m.group(1).lower(): (m.group(2) or m.group(3) or m.group(4) or "") for m in _ATTR.finditer(tag)}
        rel = attrs.get("rel", "").lower()
        href = attrs.get("href", "").strip()
        if "icon" not in rel or not href or href.startswith("data:"):
            continue
        sizes = attrs.get("sizes", "").lower()
        n = 0
        m = re.match(r"(\d+)x\d+", sizes)
        if m:
            n = int(m.group(1))
        # prefer about 32-180px raster icons; svg cannot be read here, so it goes last
        score = 0
        if href.lower().split("?")[0].endswith(".svg"):
            score = -5
        elif n == 0:
            score = 1
        elif 32 <= n <= 192:
            score = 3
        else:
            score = 2
        if "apple-touch" in rel:
            score += 1
        found.append((score, urljoin(page_url, href)))
    found.sort(key=lambda t: -t[0])
    out = []
    for _, u in found:
        if u not in out and not u.lower().split("?")[0].endswith(".svg"):
            out.append(u)
    return out


def to_tile(data):
    """Turn raw image bytes into a 32x32 RGBA tile, or None when unusable/blank."""
    try:
        im = Image.open(io.BytesIO(data))
        if im.format == "ICO":
            sizes = sorted(im.ico.sizes())
            big = [s for s in sizes if s[0] >= TILE]
            im.size = big[0] if big else sizes[-1]
        im.load()
        im = im.convert("RGBA")
    except Exception:
        return None
    w, h = im.size
    if w < 8 or h < 8:
        return None
    scale = min(TILE / w, TILE / h)
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    im = im.resize((nw, nh), Image.LANCZOS)
    tile = Image.new("RGBA", (TILE, TILE), (0, 0, 0, 0))
    tile.paste(im, ((TILE - nw) // 2, (TILE - nh) // 2))
    px = list(tile.getdata())
    solid = [p for p in px if p[3] > 24]
    if len(solid) < 20:                      # basically empty
        return None
    if len(set(p[:3] for p in solid)) < 2 and len(solid) > TILE * TILE * 0.9:
        # one flat colour all over: a placeholder, not a logo
        return None
    return tile


def fetch_tile(origin):
    """Best icon tile for a site origin like https://example.com, or None."""
    cands = []
    page = fetch(origin + "/", MAX_HTML)
    if page:
        final, body = page
        cands += icon_candidates(final, body.decode("utf-8", "ignore"))
    cands.append(origin + "/favicon.ico")
    seen = set()
    tried = 0
    for u in cands:
        if u in seen:
            continue
        seen.add(u)
        got = fetch(u, MAX_ICON)
        tried += 1
        if got:
            t = to_tile(got[1])
            if t:
                return t
        if tried >= 4:
            break
    return None


# ----------------------------------------------------------------- fallbacks
# When a site hides behind bot protection, serves only an SVG, or is slow, its own pages give nothing.
# THIS SCRIPT (never a visitor) then asks public icon services once, and the answer is packed into
# the website like any other icon. Visitors still contact nobody.
SERVICES = [
    lambda h: "https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&size=64&url=" + quote("https://" + h, safe=""),
    lambda h: "https://icons.duckduckgo.com/ip3/" + h + ".ico",
    lambda h: "https://www.google.com/s2/favicons?domain=" + h + "&sz=64",
]
USE_SERVICES = True
# A tile that the SERVICES hand out for this many different sites is their generic "no icon" picture
PLACEHOLDER_MIN_SITES = 6


def fetch_via_services(host):
    for make in SERVICES:
        got = fetch(make(host), MAX_ICON)
        if got:
            t = to_tile(got[1])
            if t:
                return t
    return None


def fetch_any(host):
    """(tile, how) for a host: its own pages first (https, then www, then plain http), then the services."""
    tries = ["https://" + host]
    if not host.startswith("www."):
        tries.append("https://www." + host)
    tries.append("http://" + host)
    for origin in tries:
        t = fetch_tile(origin)
        if t:
            return t, "site"
    if USE_SERVICES:
        t = fetch_via_services(host)
        if t:
            return t, "service"
    return None, ""


def drop_service_placeholders(results, via):
    """Remove tiles that came from the services for many unrelated sites: those are their stock globe."""
    counts = {}
    for h, t in results.items():
        if t is not None and via.get(h) == "service":
            counts.setdefault(hashlib.sha1(t.tobytes()).hexdigest(), []).append(h)
    dropped = 0
    for hosts in counts.values():
        if len(hosts) >= PLACEHOLDER_MIN_SITES:
            for h in hosts:
                results[h] = None
                dropped += 1
    return dropped


# ----------------------------------------------------------------- the packed files
def norm_host(url):
    try:
        h = (urlparse(url).hostname or "").lower().strip(".")
    except ValueError:
        return ""
    return h[4:] if h.startswith("www.") else h


def load_state():
    """Return (map dict, list of existing tiles by slot)."""
    state = {"v": 1, "t": TILE, "c": COLS, "per": PER, "n": 0, "h": {}, "f": {}}
    tiles = []
    if os.path.exists(MAP_PATH):
        with open(MAP_PATH, encoding="utf-8") as f:
            state.update(json.load(f))
        for s in range(state["n"] and (state["n"] - 1) // PER + 1):
            p = os.path.join(OUT_DIR, f"s{s}.webp")
            if not os.path.exists(p):
                raise SystemExit(f"{p} is missing but map.json refers to it. Run with --refresh.")
            sheet = Image.open(p).convert("RGBA")
            for i in range(PER):
                if s * PER + i >= state["n"]:
                    break
                x, y = (i % COLS) * TILE, (i // COLS) * TILE
                tiles.append(sheet.crop((x, y, x + TILE, y + TILE)))
    return state, tiles


def write_state(state, tiles):
    os.makedirs(OUT_DIR, exist_ok=True)
    shards = (len(tiles) + PER - 1) // PER
    for s in range(shards):
        sheet = Image.new("RGBA", (COLS * TILE, ROWS * TILE), (0, 0, 0, 0))
        for i in range(PER):
            k = s * PER + i
            if k >= len(tiles):
                break
            sheet.paste(tiles[k], ((i % COLS) * TILE, (i // COLS) * TILE))
        sheet.save(os.path.join(OUT_DIR, f"s{s}.webp"), "WEBP", quality=88, method=6)
    # remove sheets that are no longer needed
    for name in os.listdir(OUT_DIR):
        m = re.fullmatch(r"s(\d+)\.webp", name)
        if m and int(m.group(1)) >= shards:
            os.remove(os.path.join(OUT_DIR, name))
    # a short fingerprint per sheet: the page asks for s3.webp?v=<fingerprint>, so a changed
    # sheet is always re-downloaded and an unchanged one stays cached
    state["sv"] = []
    for s in range(shards):
        with open(os.path.join(OUT_DIR, f"s{s}.webp"), "rb") as f:
            state["sv"].append(hashlib.sha1(f.read()).hexdigest()[:8])
    state["n"] = len(tiles)
    state["h"] = dict(sorted(state["h"].items()))
    state["f"] = dict(sorted(state["f"].items()))
    with open(MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(state, f, separators=(",", ":"), ensure_ascii=False)
        f.write("\n")


def add_tiles(state, tiles, results):
    """results: {host: tile or None}. Identical tiles share one slot."""
    by_hash = {hashlib.sha1(t.tobytes()).hexdigest(): i for i, t in enumerate(tiles)}
    today = datetime.date.today().isoformat()
    added = failed = 0
    for host, tile in results.items():
        if tile is None:
            state["f"][host] = today
            failed += 1
            continue
        k = hashlib.sha1(tile.tobytes()).hexdigest()
        if k not in by_hash:
            by_hash[k] = len(tiles)
            tiles.append(tile)
        state["h"][host] = by_hash[k]
        state["f"].pop(host, None)
        added += 1
    return added, failed


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="max new sites to try this run (0 = all)")
    ap.add_argument("--budget", type=int, default=0, help="stop starting new downloads after this many seconds")
    ap.add_argument("--workers", type=int, default=48)
    ap.add_argument("--retry-failed", action="store_true")
    ap.add_argument("--refresh", action="store_true")
    ap.add_argument("--no-services", action="store_true", help="only use the sites themselves, never an icon service")
    a = ap.parse_args(argv)
    global USE_SERVICES
    USE_SERVICES = not a.no_services

    with open(INFO_JSON, encoding="utf-8") as f:
        sites = json.load(f)
    hosts = []
    seen = set()
    for s in sites:                       # best-ranked first
        h = norm_host(s.get("url", ""))
        if h and h not in seen:
            seen.add(h)
            hosts.append(h)

    if a.refresh:
        for name in (os.listdir(OUT_DIR) if os.path.isdir(OUT_DIR) else []):
            os.remove(os.path.join(OUT_DIR, name))
    state, tiles = load_state()

    cutoff = (datetime.date.today() - datetime.timedelta(days=RETRY_DAYS)).isoformat()
    todo = []
    for h in hosts:
        if h in state["h"]:
            continue
        if h in state["f"] and not a.retry_failed and state["f"][h] > cutoff:
            continue
        todo.append(h)
    # drop sites that left the list so the files do not grow forever
    for h in [h for h in state["h"] if h not in seen]:
        del state["h"][h]
    for h in [h for h in state["f"] if h not in seen]:
        del state["f"][h]
    if a.limit:
        todo = todo[: a.limit]
    print(f"{len(hosts)} sites listed, {len(state['h'])} have icons, {len(todo)} to try now")

    results = {}
    via = {}
    start = time.time()
    done = 0
    if todo:
        with ThreadPoolExecutor(max_workers=a.workers) as ex:
            futs = {}
            it = iter(todo)

            def submit_next():
                if a.budget and time.time() - start > a.budget:
                    return False
                h = next(it, None)
                if h is None:
                    return False
                futs[ex.submit(fetch_any, h)] = h
                return True

            for _ in range(a.workers * 2):
                if not submit_next():
                    break
            while futs:
                for fu in as_completed(list(futs)):
                    h = futs.pop(fu)
                    try:
                        results[h], via[h] = fu.result()
                    except Exception:
                        results[h], via[h] = None, ""
                    done += 1
                    if done % 200 == 0:
                        ok = sum(1 for v in results.values() if v is not None)
                        print(f"  {done}/{len(todo)} tried, {ok} icons found")
                    submit_next()
                    break
    dropped = drop_service_placeholders(results, via)
    if dropped:
        print(f"  ignored {dropped} stock 'no icon' pictures from the icon services")
    from_site = sum(1 for h, t in results.items() if t is not None and via.get(h) == "site")
    from_svc = sum(1 for h, t in results.items() if t is not None and via.get(h) == "service")
    print(f"  {from_site} icons came from the sites themselves, {from_svc} from the icon services")
    added, failed = add_tiles(state, tiles, results)
    write_state(state, tiles)
    covered = len(state["h"])
    print(f"Added {added} icons, {failed} sites had none. {covered}/{len(hosts)} sites covered "
          f"({len(tiles)} unique tiles in {(len(tiles) + PER - 1) // PER} sprite sheet(s)).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
