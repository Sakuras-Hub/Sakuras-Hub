"""Read settings from data/site.json for the other tools (so nothing is typed in twice).

    import siteconf
    siteconf.worker_status_url()   # https://....workers.dev/status
    siteconf.site_base()           # https://your-site/  (no trailing slash needed by callers)

Every function falls back to the old default if data/site.json is missing or incomplete,
so a broken file can never stop a workflow.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILE = os.environ.get("SITE_JSON", os.path.join(ROOT, "data/site.json"))


def load():
    try:
        with open(FILE, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _get(*path, default=""):
    cur = load()
    for p in path:
        if not isinstance(cur, dict) or p not in cur:
            return default
        cur = cur[p]
    return cur if cur not in (None, "") else default


def worker_base():
    return str(_get("links", "worker", default="https://sakura-monitor.fadded-market.workers.dev")).rstrip("/")


def worker_status_url():
    return worker_base() + "/status"


def repo():
    return str(_get("links", "repo", default="Sakuras-Hub/Sakuras-Hub"))


def branch():
    return str(_get("links", "branch", default="main"))


def raw_base():
    return f"https://raw.githubusercontent.com/{repo()}/refs/heads/{branch()}/"


def info_json_url():
    return raw_base() + "data/info.json"


def site_base():
    return str(_get("site", "address", default="https://sakuras-hub.github.io/Sakuras-Hub/")).rstrip("/") + "/"
