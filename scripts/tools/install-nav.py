"""Install the one universal top bar, dark-first theme and back-to-top on every page.

    python scripts/tools/install-nav.py

Safe to re-run: it replaces its own marked blocks instead of stacking duplicates.
The Python page builders also emit the same nav, so a rebuild keeps it.
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
with open(os.path.join(ROOT, "data/site.json"), encoding="utf-8") as _f:
    import json
    NAV = [(item["href"], item["label"]) for item in json.load(_f)["nav"]]
START = "<!-- site-nav:start -->"
END = "<!-- site-nav:end -->"


def nav_markup(prefix, current):
    links = "".join(
        f'<a href="{href if href.startswith(("http:", "https:", "mailto:")) else prefix + href}"'
        + (' aria-current="page"' if href == current else "")
        + f">{label}</a>"
        for href, label in NAV
    )
    return f"""{START}
<header class="site-nav" id="siteNav">
  <div class="site-nav-inner">
    <a class="brand site-nav-brand" href="{prefix}index.html"><img src="{prefix}assets/icon-96.png" width="28" height="28" alt="" decoding="async"><span class="brand-text">Sakura’s Hub</span></a>
    <nav class="site-nav-links" aria-label="Main">{links}</nav>
    <button id="themeBtn" class="theme-btn site-nav-theme" type="button" aria-label="Switch to light theme" title="Switch theme"><span id="themeIcon" aria-hidden="true">🌙</span></button>
  </div>
</header>
{END}"""



DARK_BOOTSTRAP = """<script>
(function () {
  try {
    var s = localStorage.getItem("sakura-theme");
    var d = s === "light" || s === "dark" ? s : "dark";
    document.documentElement.setAttribute("data-theme", d);
    document.documentElement.style.colorScheme = d;
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
    document.documentElement.style.colorScheme = "dark";
  }
})();
</script>"""


def dark_first(html):
    """Dark is the default; only a stored light choice overrides it."""
    script = re.compile(r"<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)</script>", re.I)

    def replace(m):
        body = m.group(1)
        if len(body) > 1200 or 'localStorage.getItem("sakura-theme")' not in body:
            return m.group(0)
        if "setItem" in body or "themeToggle" in body or "themeBtn" in body:
            return m.group(0)
        return DARK_BOOTSTRAP

    html = script.sub(replace, html)
    html = html.replace(
        "@media (prefers-color-scheme:light){:root{",
        'html[data-theme="light"]{',
    )
    html = html.replace('name="color-scheme" content="dark light"', 'name="color-scheme" content="dark"')
    html = html.replace(":root{color-scheme:dark light;", ":root{color-scheme:dark;")
    html = html.replace(
        "@media (prefers-color-scheme: light) {\n        :root {\n          --bg: #ffffff;",
        'html[data-theme="light"] {\n        :root {\n          --bg: #ffffff;',
    )
    return html


def install(path, prefix, current):
    with open(path, encoding="utf-8") as f:
        html = f.read()
    original = html
    html = dark_first(html)

    # 1. Drop every old/duplicated nav and floating theme button. Pages with
    #    @gen:nav get their bar from data/site.json via build_site.py instead.
    generated = "@gen:nav" in html
    if not generated:
        html = re.sub(r"<!-- site-nav:start -->[\s\S]*?<!-- site-nav:end -->\n?", "", html)
        html = re.sub(r'<header class="site-nav"[\s\S]*?</header>\s*', "", html)
    html = re.sub(r'<header class="top"[\s\S]*?</header>\s*', "", html, count=1) if prefix else html
    if not generated:
        html = re.sub(r'<button\s+id="themeBtn"[\s\S]*?</button>\s*', "", html)

    # 2. Head assets. CSS comes last so it wins over the old inline nav rules.
    css_tag = f'<link rel="stylesheet" href="{prefix}assets/site-nav.css" data-site-nav>'
    responsive_tag = f'<link rel="stylesheet" href="{prefix}assets/site-responsive.css" data-site-responsive>'
    theme_tag = f'<script src="{prefix}assets/site-theme.js" data-site-theme></script>'
    js_tag = f'<script src="{prefix}assets/site-nav.js" data-site-nav defer></script>'
    tv_tag = f'<script src="{prefix}assets/site-tv.js" data-site-tv defer></script>'
    html = re.sub(r'^[ \t]*<link[^>]+data-site-nav[^>]*>\n?', "", html, flags=re.M)
    html = re.sub(r'^[ \t]*<link[^>]+data-site-responsive[^>]*>\n?', "", html, flags=re.M)
    html = re.sub(r'^[ \t]*<script[^>]+data-site-theme[^>]*>\s*</script>\n?', "", html, flags=re.M)
    html = re.sub(r'^[ \t]*<script[^>]+data-site-nav[^>]*>\s*</script>\n?', "", html, flags=re.M)
    html = re.sub(r'^[ \t]*<script[^>]+data-site-tv[^>]*>\s*</script>\n?', "", html, flags=re.M)
    html = re.sub(
        r"^[ \t]*</head>",
        theme_tag + "\n" + css_tag + "\n" + responsive_tag + "\n</head>",
        html,
        count=1,
        flags=re.M,
    )
    html = re.sub(
        r"^[ \t]*</body>",
        js_tag + "\n" + tv_tag + "\n</body>",
        html,
        count=1,
        flags=re.M,
    )

    # 3. One nav, immediately inside <body>, before all page content.
    if not generated:
        nav = nav_markup(prefix, current)
        html = re.sub(
            r"(<body[^>]*>)",
            lambda m: m.group(1) + "\n" + nav,
            html,
            count=1,
        )

    if html != original:
        with open(path, "w", encoding="utf-8") as f:
            f.write(html)
        return True
    return False


def main():
    changed = []
    for name in sorted(os.listdir(ROOT)):
        if not name.endswith(".html"):
            continue
        current = next((key for key, _ in NAV if key == name), None)
        if install(os.path.join(ROOT, name), "", current):
            changed.append(name)
    for folder in ("sections", "errors"):
        directory = os.path.join(ROOT, folder)
        for name in sorted(os.listdir(directory)):
            if not name.endswith(".html"):
                continue
            current = "directory.html" if folder == "sections" else None
            if install(os.path.join(directory, name), "../", current):
                changed.append(f"{folder}/{name}")
    print(f"Updated {len(changed)} pages")
    for name in changed[:12]:
        print("  " + name)
    if len(changed) > 12:
        print(f"  … and {len(changed) - 12} more")


if __name__ == "__main__":
    main()
