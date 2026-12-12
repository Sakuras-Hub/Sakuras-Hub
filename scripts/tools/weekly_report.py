"""Post a weekly health summary to Discord: how many sites, how many have icons, what the monitor sees.

    python scripts/tools/weekly_report.py             # post (needs DISCORD_WEBHOOK_URL_ALERTS or DISCORD_WEBHOOK_URL)
    python scripts/tools/weekly_report.py --dry-run   # print what it would post

Uses only the Python standard library. It never fails the job over a network problem: a report with
"monitor unreachable" is more useful than no report.
"""
import datetime
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK_RE = re.compile(r"^https://(discord|discordapp)\.com/api/webhooks/")


def load(path, default):
    try:
        with open(os.path.join(ROOT, path), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def host_of(url):
    m = re.match(r"^https?://([^/:?#]+)", str(url or "").lower())
    return m.group(1).removeprefix("www.") if m else ""


def get_json(url, timeout=10):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SakuraWeeklyReport/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read(2_000_000))
    except Exception:
        return None


def build(info, fav, summary, today=None):
    hosts = {host_of(s.get("url")) for s in info if isinstance(s, dict)}
    hosts.discard("")
    with_icon = sum(1 for h in hosts if h in (fav.get("h") or {}))
    lines = [f"**{len(info):,}** sites listed ({len(hosts):,} unique addresses)"]
    pct = (100 * with_icon / len(hosts)) if hosts else 0
    lines.append(f"**{with_icon:,}** have a built-in icon ({pct:.0f}%), **{len(hosts) - with_icon:,}** show a letter tile")
    if summary and summary.get("total"):
        lines.append(
            f"Monitor: **{summary.get('up', 0):,}** up · **{summary.get('down', 0):,}** down · "
            f"**{summary.get('blocked', 0):,}** blocked · **{summary.get('unreachable', 0):,}** unreachable"
            + (f" · {summary['pending']:,} not checked yet" if summary.get("pending") else ""))
        if summary.get("stale"):
            lines.append("⚠️ The monitor looks **stale** (no recent check finished). Check the Cloudflare worker.")
    else:
        lines.append("⚠️ Could not read the monitor's summary. Check the Cloudflare worker (/health).")
    return {
        "username": "Sakura’s Hub",
        "allowed_mentions": {"parse": []},
        "embeds": [{
            "title": "📋 Weekly site report",
            "description": "\n".join(lines),
            "color": 0xB98CFF,
            "timestamp": f"{today or datetime.date.today().isoformat()}T12:00:00.000Z",
            "footer": {"text": "Automatic weekly report"},
        }],
    }


def main(argv=None):
    argv = argv if argv is not None else sys.argv[1:]
    info = load("data/info.json", [])
    fav = load("assets/favicons/map.json", {})
    site = load("data/site.json", {})
    worker = ((site.get("links") or {}).get("worker") or "").rstrip("/")
    summary = get_json(worker + "/summary") if worker.startswith("https://") else None
    payload = build(info, fav, summary)
    if "--dry-run" in argv:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0
    hook = os.environ.get("DISCORD_WEBHOOK_URL_ALERTS") or os.environ.get("DISCORD_WEBHOOK_URL") or ""
    if not HOOK_RE.match(hook):
        print("No Discord webhook set; nothing posted.")
        return 0
    try:
        req = urllib.request.Request(hook, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json", "User-Agent": "SakuraWeeklyReport/1.0"})
        urllib.request.urlopen(req, timeout=10).read()
        print("Posted the weekly report.")
    except Exception as e:
        print("Could not post:", type(e).__name__)
    return 0


if __name__ == "__main__":
    sys.exit(main())
