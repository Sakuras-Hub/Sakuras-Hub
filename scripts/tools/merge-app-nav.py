"""Fold Directory/Products app navigation into the one universal top bar."""
import re

ROOT = "/home/pc/Desktop/Sakuras-Hub"


def context(links):
    return (
        '<nav class="nav-links site-nav-context" aria-label="Page tools">'
        + links
        + "</nav>"
    )


# ---------------------------------------------------------------- directory
p = ROOT + "/directory.html"
s = open(p, encoding="utf-8").read()
old = re.search(r'<nav class="top"[\s\S]*?</nav>\s*', s).group(0)
country, category, adult = re.findall(
    r'(<div class="fl-select-wrap nav-dd nav-dd-country">[\s\S]*?</div>\s*</div>\s*</div>)|'
    r'(<div class="fl-select-wrap nav-dd nav-dd-cat">[\s\S]*?</div>\s*</div>\s*</div>)|'
    r'(<button id="adultBtn"[\s\S]*?</button>)',
    old,
)
blocks = [a or b or c for a, b, c in (country, category, adult)]
view = re.search(r'<div class="nav-links">([\s\S]*?)</div>', old).group(1)
view_links = re.findall(r'<a href="#[^"]+"[^>]*>.*?</a>', view)
ctx = context("".join(view_links))
s = s.replace(old, "")
s = s.replace(
    '    <button id="themeBtn"',
    "    " + ctx + '\n    <button id="themeBtn"',
    1,
)
s = s.replace(
    '  <div class="filter-bar" id="filterBar">',
    '  <div class="filter-bar" id="filterBar">\n    ' + "\n    ".join(blocks),
    1,
)
open(p, "w", encoding="utf-8").write(s)

# ---------------------------------------------------------------- products
p = ROOT + "/products.html"
s = open(p, encoding="utf-8").read()
old = re.search(r'<nav class="top"[\s\S]*?</nav>\s*', s).group(0)
view = re.search(r'<div class="nav-links">([\s\S]*?)</div>', old).group(1)
view_links = re.findall(r'<a href="#[^"]+"[^>]*>.*?</a>', view)
ctx = context("".join(view_links))
s = s.replace(old, "")
s = s.replace(
    '    <button id="themeBtn"',
    "    " + ctx + '\n    <button id="themeBtn"',
    1,
)
open(p, "w", encoding="utf-8").write(s)
print("merged app nav in directory.html and products.html")
