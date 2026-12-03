"""Warn on Discord when something sensitive changes in data/site.json.

    python scripts/tools/site_changes.py --before-dir OLD --after-dir . [--dry-run]

OLD and the "after" folder each hold data/site.json and data/donate.json (the workflow copies the old ones
out of git). Watched: donation addresses (a swapped wallet address is the classic way to steal donations),
the Discord / GitHub / worker links, the repo, and the site address. Posts to the alerts channel.
Used by .github/workflows/build-site.yml. Without a webhook it only prints.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import discord_notify  # noqa: E402


def load(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def load_dir(folder):
    """Join the two files this check cares about into one structure."""
    site = load(os.path.join(folder, "data/site.json"))
    donate = load(os.path.join(folder, "data", "donate.json"))
    if not site and not donate:
        return {}
    site["pages"] = {"donate": donate}
    return site


def short(v, n=60):
    v = str(v)
    return v if len(v) <= n else v[: n // 2 - 1] + "…" + v[-(n // 2 - 1):]


def diff(before, after):
    changes = []
    if not before:
        return changes                      # first version: nothing to compare with
    old = {c.get("scheme"): c for c in before.get("pages", {}).get("donate", {}).get("coins", [])}
    new = {c.get("scheme"): c for c in after.get("pages", {}).get("donate", {}).get("coins", [])}
    for k, c in new.items():
        if k not in old:
            changes.append(f"💰 New donation address added: {c.get('name')} {short(c.get('address'))}")
        elif old[k].get("address") != c.get("address"):
            changes.append(f"💰 **{c.get('name')} donation address CHANGED**\n   was {short(old[k].get('address'))}\n   now {short(c.get('address'))}")
    for k, c in old.items():
        if k not in new:
            changes.append(f"💰 Donation address removed: {c.get('name')}")
    for k in ("discord", "github", "worker", "repo", "branch"):
        a, b = before.get("links", {}).get(k), after.get("links", {}).get(k)
        if a != b:
            changes.append(f"🔗 Link '{k}' changed: {short(a)} → {short(b)}")
    a, b = before.get("site", {}).get("address"), after.get("site", {}).get("address")
    if a != b:
        changes.append(f"🌐 Site address changed: {short(a)} → {short(b)}")
    return changes


def main():
    a = sys.argv[1:]
    before = load_dir(a[a.index("--before-dir") + 1]) if "--before-dir" in a else {}
    after = load_dir(a[a.index("--after-dir") + 1]) if "--after-dir" in a else {}
    changes = diff(before, after)
    if not changes:
        print("No sensitive changes in data/site.json.")
        return 0
    text = "\n".join(changes)
    print(text)
    payload = {
        "username": "Sakura’s Hub", "allowed_mentions": {"parse": []},
        "embeds": [{"title": "⚠️ Sensitive setting changed",
                    "description": (discord_notify.clean(text, 1500).replace("\\*\\*", "**")),
                    "color": discord_notify.COLORS["risky"],
                    "footer": {"text": "If you did not make this change, undo it on GitHub and change your password"}}],
    }
    if "--dry-run" in a:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0
    return discord_notify.send_all([payload], "alerts")


if __name__ == "__main__":
    sys.exit(main())
