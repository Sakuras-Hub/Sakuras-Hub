import os, subprocess, sys, tempfile, unittest, importlib.util

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOL = os.path.join(ROOT, "scripts", "tools", "build-guides.py")


def load():
    spec = importlib.util.spec_from_file_location("build_guides", TOOL)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class Guides(unittest.TestCase):
    def test_directory_page_matches_the_guide_files(self):
        r = subprocess.run([sys.executable, TOOL, "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_guide_file_is_valid(self):
        m = load()
        names = sorted(n for n in os.listdir(m.GUIDES) if n.endswith(".html") and not n.startswith("_"))
        self.assertGreater(len(names), 30)
        for n in names:
            g = m.read_guide(n)
            self.assertTrue(g["title"] and g["icon"] and g["section"] and g["body"], n)

    def test_missing_separator_is_reported(self):
        m = load()
        with tempfile.TemporaryDirectory() as d:
            m.GUIDES = d
            open(os.path.join(d, "x.html"), "w", encoding="utf-8").write("title: A\nicon: x\nsection: S\nno separator")
            with self.assertRaises(SystemExit) as c:
                m.read_guide("x.html")
            self.assertIn("---", str(c.exception))

    def test_new_section_and_ampersand(self):
        m = load()
        out = m.render([
            {"file": "a", "title": "A & B", "icon": "x", "section": "One & Two", "body": "hi"},
            {"file": "b", "title": "C", "icon": "y", "section": "Three", "body": "yo"},
        ])
        self.assertIn("One &amp; Two", out)
        self.assertEqual(out.count("helpful-section-hdr"), 2)


if __name__ == "__main__":
    unittest.main()
