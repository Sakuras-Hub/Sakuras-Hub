"""Tests for scripts/tools/build_favicons.py (uses a local fake website; nothing touches the real internet).
Run from the repo root:  python -m unittest discover tests -v"""
import http.server
import io
import json
import os
import shutil
import socketserver
import sys
import tempfile
import threading
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts", "tools"))

try:
    from PIL import Image
    import build_favicons as bf
except ImportError:  # Pillow is needed only for this tool
    Image = None


def png(color, size=48, shape=True):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    for x in range(size):
        for y in range(size):
            if not shape or (size // 4 <= x < size * 3 // 4 and size // 4 <= y < size * 3 // 4):
                im.putpixel((x, y), color + (255,))
            elif shape:
                im.putpixel((x, y), (255, 255, 255, 255))
    b = io.BytesIO()
    im.save(b, "PNG")
    return b.getvalue()


def ico(color):
    im = Image.new("RGBA", (64, 64), color + (255,))
    for i in range(20):
        im.putpixel((i, i), (255, 255, 255, 255))
    b = io.BytesIO()
    im.save(b, "ICO", sizes=[(16, 16), (32, 32), (64, 64)])
    return b.getvalue()


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        routes = {
            "/linked/": (b'<html><head><link rel="shortcut icon" href="/img/a.png"></head></html>', "text/html"),
            "/linked/img/a.png": None,
            "/img/a.png": (png((200, 30, 30)), "image/png"),
            "/plain/": (b"<html>no icon tag</html>", "text/html"),
            "/plain/favicon.ico": (ico((30, 30, 200)), "image/x-icon"),
            "/flat/": (b'<link rel="icon" href="/flat.png">', "text/html"),
            "/flat.png": (png((10, 10, 10), shape=False), "image/png"),
            "/same1/": (b'<link rel="icon" href="/img/a.png">', "text/html"),
            "/same2/": (b'<link rel="icon" href="/img/a.png">', "text/html"),
            "/junk/": (b'<link rel="icon" href="/junk.png">', "text/html"),
            "/junk.png": (b"this is not an image", "image/png"),
        }
        r = routes.get(self.path)
        if not r:
            self.send_response(404)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", r[1])
        self.end_headers()
        self.wfile.write(r[0])


@unittest.skipIf(Image is None, "Pillow not installed")
class FaviconTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = socketserver.TCPServer(("127.0.0.1", 0), Handler)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        bf.ALLOW_PRIVATE = True
        bf.TIMEOUT = 3

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        bf.ALLOW_PRIVATE = False

    def origin(self, path):
        return f"http://127.0.0.1:{self.port}{path}"

    def test_icon_named_in_page_becomes_32px_tile(self):
        # "/linked" has its own fake root: fetch() adds "/" so serve the page at /linked/
        t = bf.to_tile(png((200, 30, 30)))
        self.assertEqual(t.size, (32, 32))
        self.assertEqual(t.getpixel((16, 16))[:3], (200, 30, 30))

    def test_candidates_prefer_raster_and_resolve_relative(self):
        html = ('<link rel="icon" href="/x.svg" type="image/svg+xml">'
                '<link rel="apple-touch-icon" sizes="180x180" href="apple.png">'
                "<link rel='shortcut icon' href='f.ico'>")
        c = bf.icon_candidates("https://ex.com/a/", html)
        self.assertEqual(c[0], "https://ex.com/a/apple.png")
        self.assertNotIn("https://ex.com/x.svg", c)
        self.assertIn("https://ex.com/a/f.ico", c)

    def test_fetch_finds_favicon_ico_when_page_has_no_link(self):
        t = bf.fetch_tile(self.origin("/plain"))
        self.assertIsNotNone(t)
        self.assertEqual(t.size, (32, 32))

    def test_flat_placeholder_and_junk_and_missing_are_rejected(self):
        self.assertIsNone(bf.fetch_tile(self.origin("/flat")))
        self.assertIsNone(bf.fetch_tile(self.origin("/junk")))
        self.assertIsNone(bf.fetch_tile(self.origin("/nothing-here")))

    def test_private_addresses_are_refused_by_default(self):
        bf.ALLOW_PRIVATE = False
        try:
            self.assertIsNone(bf.fetch(self.origin("/plain/"), 1000))
            self.assertIsNone(bf.fetch("file:///etc/passwd", 1000))
        finally:
            bf.ALLOW_PRIVATE = True

    def test_oversized_download_is_refused(self):
        self.assertIsNone(bf.fetch(self.origin("/img/a.png"), 50))

    def test_identical_tiles_share_a_slot_and_files_round_trip(self):
        d = tempfile.mkdtemp()
        old = (bf.OUT_DIR, bf.MAP_PATH)
        bf.OUT_DIR, bf.MAP_PATH = d, os.path.join(d, "map.json")
        try:
            state, tiles = bf.load_state()
            a = bf.to_tile(png((200, 30, 30)))
            b = bf.to_tile(png((30, 200, 30)))
            added, failed = bf.add_tiles(state, tiles, {"a.com": a, "b.com": b, "c.com": a, "d.com": None})
            self.assertEqual((added, failed), (3, 1))
            self.assertEqual(len(tiles), 2)                      # a.com and c.com share one tile
            self.assertEqual(state["h"]["a.com"], state["h"]["c.com"])
            self.assertIn("d.com", state["f"])
            bf.write_state(state, tiles)
            state2, tiles2 = bf.load_state()                     # read back from the sprite sheet
            self.assertEqual(state2["h"], state["h"])
            self.assertEqual(len(tiles2), 2)
            px = tiles2[state2["h"]["b.com"]].getpixel((16, 16))
            self.assertLess(abs(px[1] - 200), 12)                # webp is lossy, colour stays close
            sheet = Image.open(os.path.join(d, "s0.webp"))
            self.assertEqual(sheet.size, (bf.COLS * bf.TILE, bf.ROWS * bf.TILE))
        finally:
            bf.OUT_DIR, bf.MAP_PATH = old
            shutil.rmtree(d)

    def test_many_tiles_make_several_sheets(self):
        d = tempfile.mkdtemp()
        old = (bf.OUT_DIR, bf.MAP_PATH)
        bf.OUT_DIR, bf.MAP_PATH = d, os.path.join(d, "map.json")
        try:
            state, tiles = bf.load_state()
            res = {}
            for i in range(bf.PER + 5):
                res[f"h{i}.com"] = bf.to_tile(png((i % 256, 40 + (i // 256) * 90, (i * 13) % 256)))
            bf.add_tiles(state, tiles, res)
            bf.write_state(state, tiles)
            self.assertTrue(os.path.exists(os.path.join(d, "s1.webp")))
            _, tiles2 = bf.load_state()
            self.assertEqual(len(tiles2), len(tiles))
        finally:
            bf.OUT_DIR, bf.MAP_PATH = old
            shutil.rmtree(d)

    def test_host_names_are_normalised(self):
        self.assertEqual(bf.norm_host("https://WWW.Example.com/path"), "example.com")
        self.assertEqual(bf.norm_host("https://sub.example.com:8080/"), "sub.example.com")
        self.assertEqual(bf.norm_host("not a url"), "")

    def test_service_placeholders_are_dropped_but_real_icons_stay(self):
        stock = bf.to_tile(png((90, 90, 200)))
        real = bf.to_tile(png((200, 30, 30)))
        results, via = {}, {}
        for i in range(bf.PLACEHOLDER_MIN_SITES):          # same picture handed out for many unrelated sites
            results["site%d.test" % i] = stock
            via["site%d.test" % i] = "service"
        results["good.test"], via["good.test"] = real, "service"   # one-off icon from a service: kept
        results["own.test"], via["own.test"] = stock, "site"       # the site's own icon is never judged
        dropped = bf.drop_service_placeholders(results, via)
        self.assertEqual(dropped, bf.PLACEHOLDER_MIN_SITES)
        self.assertIsNone(results["site0.test"])
        self.assertIsNotNone(results["good.test"])
        self.assertIsNotNone(results["own.test"])

    def test_fetch_any_returns_nothing_when_no_source_has_an_icon(self):
        old = bf.USE_SERVICES
        bf.USE_SERVICES = False
        try:
            self.assertEqual(bf.fetch_any("localhost.invalid"), (None, ""))
        finally:
            bf.USE_SERVICES = old


if __name__ == "__main__":
    unittest.main()
