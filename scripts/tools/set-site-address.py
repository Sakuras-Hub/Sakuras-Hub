"""Change the site address (canonical links, share previews, sitemap, robots.txt, feed).

    python scripts/tools/set-site-address.py https://your-site.vercel.app

This edits "site" > "address" in data/site.json (touching nothing else in the file) and rebuilds the pages.
You can also just edit the "address" line in data/site.json on GitHub; the pages rebuild by themselves.
"""
import json
import os
import re
import subprocess
import sys

if len(sys.argv) != 2 or not sys.argv[1].startswith("https://"):
    sys.exit("Usage: python scripts/tools/set-site-address.py https://your-site.vercel.app")
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(root)
new = sys.argv[1].rstrip("/") + "/"
with open("data/site.json", encoding="utf-8") as f:
    text = f.read()
# the first "address" key in the file is site > address (donation addresses come much later)
updated, n = re.subn(r'("address":\s*")[^"]*(")', lambda m: m.group(1) + new + m.group(2), text, count=1)
if n != 1 or json.loads(updated)["site"]["address"] != new:
    sys.exit("Could not find site > address in data/site.json. Edit that line by hand.")
with open("data/site.json", "w", encoding="utf-8", newline="\n") as f:
    f.write(updated)
for script in ("build_site.py", "build-sections.py", "build-feed.py"):
    subprocess.run([sys.executable, os.path.join("scripts", "tools", script)], check=True)
