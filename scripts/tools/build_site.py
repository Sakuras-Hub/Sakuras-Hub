"""Build the page text and settings from the JSON files.

    python scripts/tools/build_site.py           # rewrite the pages that are out of date
    python scripts/tools/build_site.py --check   # change nothing; exit 1 if a page is out of date

The files you edit (see EDITING.md):
    data/site.json               links, site name and address, menus, footer, search titles of Directory/Products
    data/home.json       the Home page
    data/about.json      the About page          data/faq.json         the FAQ
    data/disclaimer.json the Disclaimer          data/donate.json      the Support page + wallet addresses
    data/categories.json         the Directory's category names and which sections belong to them

Inside each page the generated parts sit between markers:
    <!-- @gen:content ... -->   ...generated...   <!-- @/gen:content -->
Do not edit between the markers (it is rewritten). Everything else in the pages is untouched.

If you change site.address, the new address is also written into every page, the sitemap, robots.txt
and the feed. Then run build-sections.py and build-feed.py (the GitHub workflow does it for you).
"""
import datetime
import glob
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE_JSON = os.path.join(ROOT, "data/site.json")
CATEGORIES_JSON = os.path.join(ROOT, "data/categories.json")
PRODUCTS_JSON = os.path.join(ROOT, "data/products.json")
DATA_DIR = os.path.join(ROOT, "data")
CONTENT_PAGES = ["home", "about", "faq", "disclaimer", "donate"]
ICONS_JSON = os.path.join(ROOT, "data", "site-icons.json")

DATA_URL_DIR = "data/"

# which generated regions each page has, and which settings block it needs
PAGES = {
    "index": {"key": "home", "regions": ["config", "home-head", "home-links"], "config": True},
    "about": {"key": "about", "regions": ["nav", "content"]},
    "faq": {"key": "faq", "regions": ["nav", "content"]},
    "disclaimer": {"key": "disclaimer", "regions": ["nav", "content"]},
    "donate": {"key": "donate", "regions": ["nav", "content"]},
    "directory": {"key": "directory", "regions": ["config"], "config": True, "categories": True},
    "products": {"key": "products", "regions": ["config"], "config": True},
}
REQUIRED_PAGES = ["home", "about", "faq", "disclaimer", "donate"]
BLOCK_TYPES = {"card", "row"}


# ---------------------------------------------------------------- checking the file
def valid_href(h):
    if not isinstance(h, str) or not h.strip():
        return False
    h = h.strip()
    if re.fullmatch(r"\{[a-z_]+\}", h):
        return True
    if re.match(r"^(https?://|mailto:)", h, re.I):
        return True
    return not re.match(r"^[a-z][a-z0-9+.-]*:", h, re.I)       # relative links, no javascript: / data: etc.


def validate(site, icons):
    errors, warnings = [], []
    E, W = errors.append, warnings.append
    if not isinstance(site, dict):
        return ["The top level of data/site.json must be an object { ... }."], []
    s = site.get("site", {})
    for k in ("name", "address", "updated"):
        if not isinstance(s.get(k), str) or not s.get(k).strip():
            E(f"site › {k}: is required")
    if isinstance(s.get("address"), str) and not re.match(r"^https://[^\s/]+\.[^\s/]+", s["address"]):
        E("site › address: must be a full web address starting with https://")
    if isinstance(s.get("updated"), str):
        try:
            datetime.date.fromisoformat(s["updated"])
        except ValueError:
            E("site › updated: must be a date like 2026-11-12")
    L = site.get("links", {})
    for k in ("discord", "github", "worker"):
        if not re.match(r"^https://", str(L.get(k, ""))):
            E(f"links › {k}: must be a web address starting with https://")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", str(L.get("repo", ""))):
        E("links › repo: must look like owner/name, for example Sakuras-Hub/Sakuras-Hub")
    if not re.fullmatch(r"[A-Za-z0-9_./-]+", str(L.get("branch", ""))):
        E("links › branch: is required (usually main)")
    tokens = {"updated"} | {k for k in L} | set(site.get("product_counts", {}))

    def check_text(where, text):
        if not isinstance(text, str):
            E(f"{where}: must be text")
            return
        for tok in re.findall(r"\{([a-z_]+)\}", text):
            if tok not in tokens:
                E(f"{where}: {{{tok}}} is not a known setting")
        for label, target in re.findall(r"\[([^\]]+)\]\(([^)\s]*)\)", text):
            if not valid_href(target):
                E(f"{where}: the link target {target!r} is not allowed (use https://… or a page like faq.html)")

    def check_link(where, d, need_title=True):
        if not isinstance(d, dict):
            E(f"{where}: must be an object")
            return
        if need_title and not str(d.get("title", d.get("label", ""))).strip():
            E(f"{where}: needs a title")
        if not valid_href(d.get("href", "")):
            E(f"{where}: 'href' must be https://…, a page like faq.html, or {{discord}} / {{github}}")

    for lst in ("nav", "footer"):
        items = site.get(lst, [])
        if not isinstance(items, list) or not items:
            E(f"{lst}: needs at least one link")
            continue
        for i, it in enumerate(items, 1):
            check_link(f"{lst} #{i}", it)

    pages = site.get("pages", {})
    for p in REQUIRED_PAGES:
        if p not in pages:
            E(f"pages › {p}: is missing")
    for name, pg in pages.items():
        w = f"pages › {name}"
        if not isinstance(pg, dict):
            E(f"{w}: must be an object")
            continue
        sd = pg.get("seo", {})
        for k, lim in (("title", 70), ("og_title", 70), ("description", 200), ("og_description", 200)):
            v = sd.get(k, "")
            if name in REQUIRED_PAGES and not str(v).strip():
                E(f"{w} › seo › {k}: is required")
            elif len(str(v)) > lim:
                W(f"{w} › seo › {k}: is {len(str(v))} characters; search engines show about {lim}")
        if name in REQUIRED_PAGES:
            for k in ("title", "bio"):
                if not str(pg.get(k, "")).strip():
                    E(f"{w} › {k}: is required")
        for k in ("bio", "intro", "note"):
            if k in pg:
                check_text(f"{w} › {k}", pg[k])
        for i, t in enumerate(pg.get("perks", []), 1):
            check_text(f"{w} › perks #{i}", t)
        for i, b in enumerate(pg.get("links", []), 1):
            check_link(f"{w} › links #{i}", b)
        for i, b in enumerate(pg.get("back", []), 1):
            check_link(f"{w} › back #{i}", b)
        for i, sc in enumerate(pg.get("socials", []), 1):
            check_link(f"{w} › socials #{i}", {"title": sc.get("label"), "href": sc.get("href")})
        for i, b in enumerate(pg.get("blocks", []), 1):
            if not isinstance(b, dict) or b.get("type") not in BLOCK_TYPES:
                E(f"{w} › block #{i}: type must be card or row")
                continue
            cards = b["cards"] if b["type"] == "row" else [b]
            if b["type"] == "row" and len(cards) != 2:
                E(f"{w} › block #{i}: a row needs exactly 2 cards")
            for j, c in enumerate(cards, 1):
                cw = f"{w} › block #{i}" + (f".{j}" if b["type"] == "row" else "")
                if not isinstance(c, dict) or not str(c.get("title", "")).strip():
                    E(f"{cw}: needs a title")
                    continue
                cw += f" '{c['title']}'"
                for t in c.get("paragraphs", []):
                    check_text(cw, t)
                for t in c.get("list", []):
                    check_text(cw, t)
                for k, f in enumerate(c.get("facts", []), 1):
                    if not isinstance(f, dict) or not str(f.get("value", "")).strip() or not str(f.get("label", "")).strip():
                        E(f"{cw}: each fact needs a value and a label")
                        continue
                    check_text(f"{cw} › fact #{k}", str(f["value"]))
                if c.get("button"):
                    check_link(f"{cw} › button", c["button"])
                if c.get("id") and not re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]*", str(c["id"])):
                    E(f"{cw}: 'id' may only use letters, numbers, - and _")
        seen = set()
        for i, c in enumerate(pg.get("coins", []), 1):
            cw = f"{w} › coin #{i}"
            if not re.fullmatch(r"[a-z]{3,20}", str(c.get("scheme", ""))):
                E(f"{cw}: 'scheme' must be lowercase letters like bitcoin, ethereum, monero, solana")
            if not re.fullmatch(r"[A-Za-z0-9]{20,120}", str(c.get("address", ""))):
                E(f"{cw}: 'address' must be 20-120 letters/numbers only (no spaces or symbols). Check it carefully!")
            if not str(c.get("name", "")).strip() or not str(c.get("badge", "")).strip():
                E(f"{cw}: needs a name and a short badge like BTC")
            if c.get("address") in seen:
                W(f"{cw}: this address is listed twice")
            seen.add(c.get("address"))

    cat = site.get("categories", {})
    meta, mp, nm = cat.get("meta", {}), cat.get("map", {}), cat.get("normalize", {})
    if not meta:
        E("categories › meta: needs at least one category")
    for k, v in meta.items():
        if not isinstance(v, dict) or not str(v.get("label", "")).strip():
            E(f"categories › meta › {k}: needs a label")
    for sec, key in mp.items():
        if key not in meta:
            E(f"categories › map › {sec}: points to '{key}', which is not in categories › meta")
    for a, b in nm.items():
        if not isinstance(b, str):
            E(f"categories › normalize › {a}: must be text")
    return errors, warnings


# ---------------------------------------------------------------- building the html
def load_json(path, what):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        sys.exit(f"{what} was not found ({path}).")
    except json.JSONDecodeError as e:
        sys.exit(f"{what} is not valid JSON: {e.msg} at line {e.lineno}, column {e.colno}.\n"
                 "Usual causes: a missing comma, an extra comma after the last item, or a missing quote.")


def product_tokens():
    """Count the apps in data/products.json for {products} placeholders in page text."""
    try:
        with open(PRODUCTS_JSON, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError):
        return {}
    apps = data.get("apps") if isinstance(data, dict) else None
    if not isinstance(apps, dict):
        return {}
    out = {}
    total = 0
    for platform in ("windows", "linux", "android", "mac"):
        items = [a for a in (apps.get(platform) or [])
                 if isinstance(a, dict) and str(a.get("name", "")).strip()]
        out["products_" + platform] = len(items)
        total += len(items)
    out["products"] = total
    return out


def fill_tokens(node, tokens):
    """Replace {products} and friends inside page text with the counts from products.json."""
    if not tokens:
        return node
    if isinstance(node, str):
        for key, value in tokens.items():
            node = node.replace("{" + key + "}", str(value))
        return node
    if isinstance(node, list):
        return [fill_tokens(x, tokens) for x in node]
    if isinstance(node, dict):
        return {k: fill_tokens(v, tokens) for k, v in node.items()}
    return node


def load_site():
    """Put the small files together into one structure (the rest of this file works on that)."""
    site = load_json(SITE_JSON, "data/site.json")
    if not isinstance(site, dict):
        sys.exit("data/site.json must be an object { ... }.")
    pages = {}
    for name in CONTENT_PAGES:
        pg = load_json(os.path.join(DATA_DIR, name + ".json"), f"data/{name}.json")
        if isinstance(pg, dict):
            pg.pop("_help", None)
        pages[name] = pg
    for name, seo in (site.get("seo") or {}).items():
        pages[name] = {"seo": seo}
    site["pages"] = pages
    cats = load_json(CATEGORIES_JSON, "data/categories.json")
    if isinstance(cats, dict):
        cats.pop("_help", None)
    site["categories"] = cats
    site["product_counts"] = product_tokens()
    site["pages"] = {name: fill_tokens(pg, site["product_counts"]) for name, pg in pages.items()}
    return site


def where_file(message):
    """Rewrite 'pages › faq › block #2' so it names the file to open."""
    for name in CONTENT_PAGES:
        message = message.replace(f"pages › {name}", f"data/{name}.json")
    message = message.replace("categories › ", "data/categories.json › ")
    for name in ("directory", "products"):
        message = message.replace(f"pages › {name} › seo", f"data/site.json › seo › {name}")
    return message


def esc(t):
    return html.escape(str(t), quote=True)


class Builder:
    def __init__(self, site, icons):
        self.site, self.icons = site, icons
        self.links = site["links"]
        d = datetime.date.fromisoformat(site["site"]["updated"])
        self.updated_html = f'<time datetime="{d.isoformat()}">{d.strftime("%B")} {d.day}, {d.year}</time>'

    # --- small helpers
    def resolve(self, href):
        m = re.fullmatch(r"\{([a-z_]+)\}", href.strip())
        return self.links[m.group(1)] if m else href.strip()

    def ext(self, href):
        return ' target="_blank" rel="noopener noreferrer"' if re.match(r"^https?://", href, re.I) else ""

    def rich(self, text):
        t = html.escape(text, quote=False)

        def link(m):
            target = self.resolve(m.group(2))
            return f'<a class="inl" href="{esc(target)}"{self.ext(target)}>{m.group(1)}</a>'
        t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, t)
        t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
        return t.replace("{updated}", self.updated_html)

    def line_icon(self, icon):
        inner = self.icons.get("line", {}).get(icon)
        if inner is None:
            return esc(icon)
        return ('<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" '
                f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{inner}</svg>')

    def link_btn(self, d, extra_style=""):
        href = self.resolve(d["href"])
        style = f' style="{extra_style}"' if extra_style else ""
        sub = f'<span class="sub">{esc(d["sub"])}</span>' if d.get("sub") else ""
        title = d.get("title") or d.get("label")
        return (f'<a class="link"{style} href="{esc(href)}"{self.ext(href)}>\n'
                f'          <span class="ic" aria-hidden="true">{self.line_icon(d.get("icon", "link"))}</span>'
                f'<span class="txt"><span class="t">{esc(title)}</span>{sub}</span>'
                f'<span class="ar" aria-hidden="true">→</span>\n        </a>')

    # --- shared parts
    def header(self, current_file):
        """The same universal bar used on every page, driven by data/site.json."""
        brand = esc(self.site["site"]["name"])
        items = "".join(
            f'<a href="{esc(n["href"])}"'
            + (' aria-current="page"' if n["href"] == current_file else "")
            + f'>{esc(n["label"])}</a>'
            for n in self.site["nav"])
        return ('<header class="site-nav" id="siteNav">\n'
                '  <div class="site-nav-inner">\n'
                '    <a class="brand site-nav-brand" href="index.html"><img src="assets/icon-96.png" width="28" height="28" alt="" decoding="async">'
                f'<span class="brand-text">{brand}</span></a>\n'
                f'    <nav class="site-nav-links" aria-label="Main">{items}</nav>\n'
                '    <button id="themeBtn" class="theme-btn site-nav-theme" type="button" aria-label="Switch to light theme" title="Switch theme">'
                '<span id="themeIcon" aria-hidden="true">🌙</span></button>\n'
                '  </div>\n'
                '</header>')

    def footer(self):
        style = "color:inherit;text-decoration:underline;text-underline-offset:3px"
        links = " · ".join(f'<a style="{style}" href="{esc(f["href"])}">{esc(f["label"])}</a>' for f in self.site["footer"])
        return f'<footer>© <span id="year">2026</span> {esc(self.site["site"]["name"])} · {links}</footer>'

    def card(self, c, indent="        "):
        cls = "card wide" if c.get("wide") else "card"
        ident = f' id="{esc(c["id"])}"' if c.get("id") else ""
        parts = [f'{indent}<article class="{cls}"{ident}>', f'{indent}  <h2>{esc(c["title"])}</h2>']
        for p in c.get("paragraphs", []):
            parts.append(f'{indent}  <p>{self.rich(p)}</p>')
        if c.get("list"):
            parts.append(f'{indent}  <ul>' + "".join(f'<li>{self.rich(x)}</li>' for x in c["list"]) + '</ul>')
        if c.get("facts"):
            parts.append(f'{indent}  <div class="facts">' + "".join(
                f'<div class="fact"><b>{esc(f["value"])}</b><span>{esc(f["label"])}</span></div>' for f in c["facts"]) + '</div>')
        if c.get("button"):
            parts.append(f'{indent}  ' + self.link_btn(c["button"], "margin-top:14px"))
        parts.append(f'{indent}</article>')
        return "\n".join(parts)

    def blocks(self, blocks):
        out = []
        for b in blocks:
            if b["type"] == "row":
                out.append('        <div class="cards two" style="margin-top:0">\n' +
                           "\n".join(self.card(c, "          ") for c in b["cards"]) + "\n        </div>")
            else:
                out.append(self.card(b))
        return "\n".join(out)

    def back_nav(self, pg):
        return (f'<nav class="links back" aria-label="{esc(pg.get("back_label", "More"))}">\n        ' +
                "\n        ".join(self.link_btn(b) for b in pg.get("back", [])) + '\n      </nav>')

    def head_block(self, pg):
        out = f'<h1 class="name">{esc(pg["title"])}</h1>\n      <p class="bio">{self.rich(pg["bio"])}</p>'
        if pg.get("intro"):
            out += f'\n      <p class="intro">{self.rich(pg["intro"])}</p>'
        if pg.get("perks"):
            items = "".join(f"\n        <li>{self.rich(t)}</li>" for t in pg["perks"])
            out += f'\n      <ul class="perks" aria-label="Donor perks">{items}\n      </ul>'
        return out

    def coin(self, c):
        return (f'        <article class="coin" data-scheme="{esc(c["scheme"])}">\n'
                '          <div class="coin-head">\n'
                f'            <span class="badge" aria-hidden="true">{esc(c["badge"])}</span>\n'
                f'            <div>\n              <h2>{esc(c["name"])}</h2>\n              <p class="about">{esc(c.get("about", ""))}</p>\n            </div>\n'
                '          </div>\n'
                f'          <div class="qr" role="img" aria-label="{esc(c.get("qr_label") or "QR code for the " + c["name"] + " address")}"></div>\n'
                f'          <code class="addr">{esc(c["address"])}</code>\n'
                f'          <button class="copy" type="button" aria-live="polite">{esc(c.get("copy") or "Copy address")}</button>\n'
                '        </article>')

    # --- regions
    def content(self, name):
        pg = self.site["pages"][name]
        if name == "donate":
            return (self.head_block(pg) + '\n      <section class="coins" aria-label="' + esc(pg.get("label", "Donation addresses")) + '">\n' +
                    "\n".join(self.coin(c) for c in pg.get("coins", [])) + '\n      </section>\n' +
                    (f'      <p class="note">{self.rich(pg["note"])}</p>\n' if pg.get("note") else "") +
                    "      " + self.back_nav(pg) + "\n      " + self.footer())
        return (self.head_block(pg) + '\n      <section class="cards" aria-label="' + esc(pg.get("label", pg["title"])) + '">\n' +
                self.blocks(pg.get("blocks", [])) + '\n      </section>\n      ' + self.back_nav(pg) + "\n      " + self.footer())

    def home_head(self):
        pg = self.site["pages"]["home"]
        return f'<h1 class="name">{esc(pg["title"])}</h1>\n      <p class="bio">{self.rich(pg["bio"])}</p>'

    def home_links(self):
        pg = self.site["pages"]["home"]
        links = '<nav class="links" aria-label="Links">\n        ' + "\n        ".join(self.link_btn(b) for b in pg.get("links", [])) + '\n      </nav>'
        soc = ['<div class="socials">']
        for s in pg.get("socials", []):
            href = self.resolve(s["href"])
            glyph = self.icons.get("brand", {}).get(s.get("icon", ""))
            circ = (f'<svg viewBox="0 0 24 24" aria-hidden="true">{glyph}</svg>' if glyph else
                    f'<b aria-hidden="true">{esc(s["label"][:1].upper())}</b>')
            soc.append(f'        <a href="{esc(href)}"{self.ext(href)} aria-label="{esc(s["label"])}" title="{esc(s["label"])}">\n'
                       f'          <span class="circ">{circ}</span>\n          <span class="lbl">{esc(s["label"])}</span>\n        </a>')
        soc.append('      </div>')
        return links + "\n      <!-- Round social buttons -->\n      " + "\n".join(soc) + "\n\n      " + self.footer()

    def config_script(self, with_categories):
        L, S = self.links, self.site["site"]
        raw = f'https://raw.githubusercontent.com/{L["repo"]}/refs/heads/{L["branch"]}/'
        worker = L["worker"].rstrip("/")
        cfg = {
            "name": S["name"], "address": S["address"], "discord": L["discord"], "github": L["github"],
            "repo": L["repo"], "branch": L["branch"], "worker": worker, "raw": raw,
            "infoUrl": raw + DATA_URL_DIR + "info.json", "dataBases": [raw + DATA_URL_DIR],
            "productsUrls": ["data/products.json", raw + "data/products.json"],
            "statusUrl": worker + "/status", "summaryUrl": worker + "/summary",
        }
        if with_categories:
            cfg["categories"] = self.site["categories"]
        data = json.dumps(cfg, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/").replace("<!--", "<\\!--")
        binder = ("document.addEventListener('DOMContentLoaded',function(){var C=window.SAKURA_CONFIG;"
                  "document.querySelectorAll('[data-cfg-href]').forEach(function(a){var v=C[a.getAttribute('data-cfg-href')];if(v)a.setAttribute('href',v);});});")
        return f"<script>window.SAKURA_CONFIG={data};{binder}</script>"

    def seo(self, text, name):
        sd = self.site["pages"].get(name, {}).get("seo")
        if not sd:
            return text

        def set_meta(txt, attr, val, content):
            pat = re.compile(r'(<meta\s+' + attr + r'\s+content=")([^"]*)(")', re.S)
            return pat.sub(lambda m: m.group(1) + esc(content) + m.group(3), txt, count=1)
        if sd.get("title"):
            text = re.sub(r"<title>.*?</title>", lambda m: f"<title>{esc(sd['title'])}</title>", text, count=1, flags=re.S)
        if sd.get("description"):
            text = set_meta(text, 'name="description"', "", sd["description"])
            text = set_meta(text, 'name="twitter:description"', "", sd.get("og_description") or sd["description"])
        if sd.get("og_title") or sd.get("title"):
            text = set_meta(text, 'property="og:title"', "", sd.get("og_title") or sd["title"])
            text = set_meta(text, 'name="twitter:title"', "", sd.get("og_title") or sd["title"])
        if sd.get("og_description") or sd.get("description"):
            text = set_meta(text, 'property="og:description"', "", sd.get("og_description") or sd["description"])
        return text


def region(text, name, new, path):
    pat = re.compile(r"(<!-- @gen:" + re.escape(name) + r"\b[^>]*-->)(.*?)(<!-- @/gen:" + re.escape(name) + r" -->)", re.S)
    if not pat.search(text):
        raise SystemExit(f"{path} has no '@gen:{name}' markers. Restore them (see build_site.py) before building.")
    return pat.sub(lambda m: m.group(1) + "\n      " + new + "\n      " + m.group(3), text, count=1)


def render_all(site, icons):
    """Return {path: new_text} for every file that the site settings touch."""
    b = Builder(site, icons)
    out = {}
    for fname, spec in PAGES.items():
        path = os.path.join(ROOT, fname + ".html")
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for r in spec["regions"]:
            if r == "config":
                new = b.config_script(spec.get("categories", False))
            elif r == "nav":
                new = b.header(fname + ".html")
            elif r == "content":
                new = b.content(spec["key"])
            elif r == "home-head":
                new = b.home_head()
            elif r == "home-links":
                new = b.home_links()
            text = region(text, r, new, fname + ".html")
        text = b.seo(text, spec["key"])
        out[path] = text

    # the site address: write the new one everywhere the old one appears
    with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as f:
        m = re.search(r'<link rel="canonical" href="([^"]+)"', out[os.path.join(ROOT, "index.html")])
    old = m.group(1) if m else None
    new_addr = site["site"]["address"].rstrip("/") + "/"
    if old and old != new_addr:
        others = (glob.glob(os.path.join(ROOT, "*.html")) + glob.glob(os.path.join(ROOT, "errors", "*.html")) +
                  glob.glob(os.path.join(ROOT, "sections", "*.html")) +
                  [os.path.join(ROOT, n) for n in ("sitemap.xml", "robots.txt", "feed.xml")])
        for path in others:
            if not os.path.exists(path):
                continue
            if path not in out:
                with open(path, encoding="utf-8") as f:
                    out[path] = f.read()
            out[path] = out[path].replace(old, new_addr)
    return out


def main():
    check = "--check" in sys.argv
    site = load_site()
    icons = load_json(ICONS_JSON, "data/site-icons.json")
    errors, warnings = validate(site, icons)
    for w in warnings:
        print("WARNING", where_file(w))
    if errors:
        for e in errors:
            print("ERROR  ", where_file(e))
        print(f"\nThe JSON files have {len(errors)} mistake(s) (listed above). Nothing was changed.")
        return 1
    out = render_all(site, icons)
    stale = []
    for path, text in out.items():
        with open(path, encoding="utf-8") as f:
            if f.read() != text:
                stale.append(path)
    if check:
        if stale:
            print("These files are out of date with the JSON files (run: python scripts/tools/build_site.py):")
            for p in stale:
                print("  -", os.path.relpath(p, ROOT))
            return 1
        print("All pages match the JSON files.")
        return 0
    for path in stale:
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(out[path])
    print(f"Rebuilt {len(stale)} file(s)." if stale else "Everything was already up to date.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
