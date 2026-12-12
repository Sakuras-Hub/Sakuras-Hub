"""Tests for the weekly backup and the weekly Discord report."""
import gzip
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts", "tools"))
import backup_data as bd
import weekly_report as wr


class WeeklyReport(unittest.TestCase):
    def test_counts_icons_and_reads_monitor(self):
        info = [{"url": "https://a.com/x"}, {"url": "https://www.b.com"}, {"url": "https://b.com/y"}]
        fav = {"h": {"a.com": 0}}
        p = wr.build(info, fav, {"total": 3, "up": 2, "down": 1, "blocked": 0, "unreachable": 0, "stale": False}, today="2026-01-04")
        text = p["embeds"][0]["description"]
        self.assertIn("**3** sites listed (2 unique", text)
        self.assertIn("**1** have a built-in icon (50%)", text)
        self.assertIn("**2** up", text)
        self.assertEqual(p["allowed_mentions"], {"parse": []})

    def test_warns_when_monitor_missing_or_stale(self):
        self.assertIn("Could not read", wr.build([{"url": "https://a.com"}], {}, None)["embeds"][0]["description"])
        self.assertIn("stale", wr.build([{"url": "https://a.com"}], {}, {"total": 1, "stale": True})["embeds"][0]["description"])

    def test_only_discord_webhooks_accepted(self):
        self.assertTrue(wr.HOOK_RE.match("https://discord.com/api/webhooks/1/abc"))
        self.assertFalse(wr.HOOK_RE.match("https://evil.example/api/webhooks/1/abc"))


class Backup(unittest.TestCase):
    def test_backup_round_trips_and_prunes(self):
        d = tempfile.mkdtemp()
        src, out = os.path.join(d, "info.json"), os.path.join(d, "backups")
        sites = [{"url": f"https://s{i}.com", "name": str(i)} for i in range(150)]
        json.dump(sites, open(src, "w"))
        old = (bd.SRC, bd.OUT)
        bd.SRC, bd.OUT = src, out
        try:
            for day in range(1, 12):
                self.assertEqual(bd.main(today=f"2026-01-{day:02d}"), 0)
            names = sorted(os.listdir(out))
            self.assertEqual(len(names), bd.KEEP)
            self.assertEqual(names[-1], "info-2026-01-11.json.gz")
            self.assertEqual(json.loads(gzip.open(os.path.join(out, names[-1])).read()), sites)
        finally:
            bd.SRC, bd.OUT = old

    def test_refuses_to_back_up_a_broken_or_tiny_list(self):
        d = tempfile.mkdtemp()
        src = os.path.join(d, "info.json")
        json.dump([{"url": "https://a.com"}], open(src, "w"))
        old = (bd.SRC, bd.OUT)
        bd.SRC, bd.OUT = src, os.path.join(d, "b")
        try:
            self.assertEqual(bd.main(today="2026-01-01"), 1)
            self.assertFalse(os.path.exists(os.path.join(d, "b")))
        finally:
            bd.SRC, bd.OUT = old


if __name__ == "__main__":
    unittest.main()
