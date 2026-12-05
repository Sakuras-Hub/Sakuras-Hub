"""Tests for the JSON files and the page builder. Run from the repo root:  python -m unittest discover tests -v"""
import copy
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ["index", "about", "faq", "disclaimer", "donate", "directory", "products"]
CONTENT = ["home", "about", "faq", "disclaimer", "donate"]


class Sandbox(unittest.TestCase):
    """A private copy of just the files the builder touches, so tests can change things freely."""

    def setUp(self):
        self.d = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.d, "scripts", "tools"))
        os.makedirs(os.path.join(self.d, "data"))
        os.makedirs(os.path.join(self.d, "errors"))
        for p in PAGES:
            shutil.copy(os.path.join(ROOT, p + ".html"), self.d)
        for f in ("site.json", "categories.json", "products.json"):
            shutil.copy(os.path.join(ROOT, "data", f), os.path.join(self.d, "data"))
        for f in ("sitemap.xml", "robots.txt", "feed.xml"):
            shutil.copy(os.path.join(ROOT, f), self.d)
        for c in CONTENT:
            shutil.copy(os.path.join(ROOT, "data", c + ".json"), os.path.join(self.d, "data"))
        shutil.copy(os.path.join(ROOT, "data", "site-icons.json"), os.path.join(self.d, "data"))
        shutil.copy(os.path.join(ROOT, "scripts", "tools", "build_site.py"), os.path.join(self.d, "scripts", "tools"))
        shutil.copy(os.path.join(ROOT, "404.html"), os.path.join(self.d, "errors", "x.html"))

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def read(self, rel):
        with open(os.path.join(self.d, rel), encoding="utf-8") as f:
            return json.load(f)

    def write(self, rel, obj):
        with open(os.path.join(self.d, rel), "w", encoding="utf-8") as f:
            json.dump(obj, f, indent=2, ensure_ascii=False)

    def edit(self, rel, fn):
        obj = self.read(rel)
        fn(obj)
        self.write(rel, obj)

    def build(self, *args):
        return subprocess.run([sys.executable, os.path.join(self.d, "scripts", "tools", "build_site.py"), *args],
                              capture_output=True, text=True)

    def page(self, name):
        with open(os.path.join(self.d, name + ".html"), encoding="utf-8") as f:
            return f.read()


class RealFiles(unittest.TestCase):
    def test_pages_match_the_json_files(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "tools", "build_site.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_json_files_are_easy_to_read(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "tools", "format_json.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_no_setting_is_typed_into_a_page(self):
        site = json.load(open(os.path.join(ROOT, "data/site.json"), encoding="utf-8"))
        home = json.load(open(os.path.join(ROOT, "data", "home.json"), encoding="utf-8"))
        donate = json.load(open(os.path.join(ROOT, "data", "donate.json"), encoding="utf-8"))
        needles = [site["links"]["discord"], site["links"]["worker"], site["links"]["repo"], site["links"]["github"]]
        needles += [s["href"] for s in home["socials"] if s["href"].startswith("http")]
        needles += [c["address"] for c in donate["coins"]]
        for name in PAGES + ["404"]:
            text = open(os.path.join(ROOT, name + ".html"), encoding="utf-8").read()
            text = re.sub(r"<!-- @gen:([\w-]+)\b[^>]*-->.*?<!-- @/gen:\1 -->", "", text, flags=re.S)
            for n in needles:
                self.assertNotIn(n, text, f"{name}.html has {n!r} outside the generated parts")

    def test_every_json_file_is_valid_and_ends_with_newline(self):
        for rel in ["data/site.json", "data/categories.json", "data/products.json"] + [f"data/{c}.json" for c in CONTENT]:
            text = open(os.path.join(ROOT, rel), encoding="utf-8").read()
            json.loads(text)
            self.assertTrue(text.endswith("}\n"), rel)


class Validation(Sandbox):
    def fails(self, rel, mutate, fragment):
        shutil.copy(os.path.join(ROOT, rel), os.path.join(self.d, rel))
        self.edit(rel, mutate)
        r = self.build()
        self.assertEqual(r.returncode, 1, (fragment, r.stdout))
        self.assertIn(fragment, r.stdout)
        self.assertIn("Nothing was changed", r.stdout)
        shutil.copy(os.path.join(ROOT, rel), os.path.join(self.d, rel))

    def test_each_mistake_names_the_file_and_changes_nothing(self):
        before = self.page("faq")
        cases = [
            ("data/site.json", lambda s: s["links"].update(discord="http://insecure"), "links › discord"),
            ("data/site.json", lambda s: s["links"].update(repo="not a repo"), "links › repo"),
            ("data/site.json", lambda s: s["site"].update(updated="12/11/2026"), "site › updated"),
            ("data/site.json", lambda s: s["site"].update(address="sakura.example"), "site › address"),
            ("data/site.json", lambda s: s["nav"][0].update(href="javascript:alert(1)"), "nav #1"),
            ("data/faq.json", lambda s: s["blocks"][0].update(paragraphs=["see [x](javascript:alert(1))"]), "data/faq.json › block #1"),
            ("data/faq.json", lambda s: s["blocks"][0].update(paragraphs=["hello {nope}"]), "{nope} is not a known setting"),
            ("data/faq.json", lambda s: s["blocks"][0].update(type="banner"), "type must be card or row"),
            ("data/faq.json", lambda s: s["blocks"][0].pop("title"), "needs a title"),
            ("data/donate.json", lambda s: s["coins"][0].update(address="bc1q 93g27 with spaces"), "data/donate.json › coin #1"),
            ("data/donate.json", lambda s: s["coins"][0].update(scheme="Bitcoin!"), "'scheme' must be lowercase"),
            ("data/categories.json", lambda s: s["map"].update({"Weird": "no-such-key"}), "not in data/categories.json › meta"),
            ("data/about.json", lambda s: s.update(seo={}), "data/about.json › seo › title"),
            ("data/site.json", lambda s: s["seo"]["directory"].update(title=""), None),
        ]
        for rel, mutate, fragment in cases:
            if fragment is None:
                continue
            self.fails(rel, mutate, fragment)
            self.assertEqual(self.page("faq"), before, "no page may change when a file has an error")

    def test_a_missing_file_is_explained(self):
        os.remove(os.path.join(self.d, "data", "faq.json"))
        r = self.build()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("data/faq.json was not found", r.stdout + r.stderr)

    def test_bad_json_message(self):
        with open(os.path.join(self.d, "data", "faq.json"), "w") as f:
            f.write('{"title": "x",}')
        r = self.build()
        self.assertNotEqual(r.returncode, 0)
        out = r.stdout + r.stderr
        self.assertIn("data/faq.json is not valid JSON", out)
        self.assertIn("line", out)
        self.assertIn("extra comma", out)


class Building(Sandbox):
    def test_changes_flow_into_pages_and_build_is_idempotent(self):
        self.edit("data/site.json", lambda s: (s["links"].update(discord="https://discord.gg/NEWINVITE"), s["nav"][3].update(label="Donate"), s["seo"]["directory"].update(title="Directory title")))
        self.edit("data/home.json", lambda s: (s.update(bio="A brand new tagline & more."), s["socials"][0].update(href="{discord}")))
        self.edit("data/faq.json", lambda s: s["blocks"][0].update(
            title="Is this question new?",
            paragraphs=["Yes. See the **bold** [disclaimer](disclaimer.html) and [Discord]({discord})."]))
        self.edit("data/donate.json", lambda s: s["coins"][0].update(address="bc1qnewaddressnewaddressnewaddress0000"))
        self.edit("data/about.json", lambda s: s["seo"].update(title="About page title"))
        self.edit("data/categories.json", lambda s: s["meta"]["manga"].update(label="Comics"))
        r = self.build()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        home, faq, donate, about, directory = (self.page(x) for x in ("index", "faq", "donate", "about", "directory"))
        self.assertIn("A brand new tagline &amp; more.", home)
        self.assertIn("https://discord.gg/NEWINVITE", home)
        self.assertNotIn("8xVxy8Hc6v", home + faq + donate + about)
        self.assertIn("<h2>Is this question new?</h2>", faq)
        self.assertIn('<a class="inl" href="disclaimer.html">disclaimer</a>', faq)
        self.assertIn('<a class="inl" href="https://discord.gg/NEWINVITE" target="_blank" rel="noopener noreferrer">Discord</a>', faq)
        self.assertIn("<b>bold</b>", faq)
        self.assertIn("bc1qnewaddressnewaddressnewaddress0000", donate)
        self.assertIn(">Donate</a>", about)
        self.assertIn("<title>About page title</title>", about)
        self.assertIn("<title>Directory title</title>", directory)
        self.assertIn('"label":"Comics"', directory)
        self.assertIn("window.SAKURA_CONFIG=", home)
        again = self.build()
        self.assertIn("already up to date", again.stdout)
        self.assertEqual(self.build("--check").returncode, 0)

    def test_check_detects_a_stale_or_hand_edited_page(self):
        self.edit("data/home.json", lambda s: s.update(bio="changed"))
        r = self.build("--check")
        self.assertEqual(r.returncode, 1)
        self.assertIn("index.html", r.stdout)

    def test_html_in_text_is_escaped(self):
        self.edit("data/faq.json", lambda s: s["blocks"][0].update(title="<script>alert(1)</script>", paragraphs=["<img src=x onerror=alert(1)> & \"quotes\""]))
        self.edit("data/home.json", lambda s: (s["links"][0].update(sub="<b>sub</b>")))
        self.edit("data/about.json", lambda s: s["seo"].update(description='a "quoted" <b>description</b>'))
        self.assertEqual(self.build().returncode, 0)
        faq = self.page("faq")
        self.assertNotIn("<script>alert(1)", faq)
        self.assertNotIn("<img src=x", faq)
        self.assertIn("&lt;img src=x onerror=alert(1)&gt;", faq)
        self.assertNotIn("<b>sub</b>", self.page("index"))
        self.assertIn("a &quot;quoted&quot; &lt;b&gt;description&lt;/b&gt;", self.page("about"))

    def test_config_block_cannot_break_out_of_its_script_tag(self):
        self.edit("data/categories.json", lambda s: s["meta"]["manga"].update(label="</script><script>alert(1)</script><!-- trick"))
        self.assertEqual(self.build().returncode, 0)
        d = self.page("directory")
        cfg = re.search(r"<!-- @gen:config.*?-->(.*?)<!-- @/gen:config -->", d, re.S).group(1)
        self.assertEqual(len(re.findall(r"</script", cfg, re.I)), 1)
        self.assertNotIn("<!--", cfg)

    def test_site_address_change_reaches_every_file(self):
        old = self.read("data/site.json")["site"]["address"]
        self.edit("data/site.json", lambda s: s["site"].update(address="https://new-home.example.org"))
        self.assertEqual(self.build().returncode, 0)
        for name in ("index", "about", "directory"):
            t = self.page(name)
            self.assertIn("https://new-home.example.org/", t)
            self.assertNotIn(old, t)
        with open(os.path.join(self.d, "sitemap.xml"), encoding="utf-8") as f:
            self.assertNotIn(old, f.read())
        with open(os.path.join(self.d, "errors", "x.html"), encoding="utf-8") as f:
            self.assertNotIn(old, f.read())

    def test_unknown_icons_and_socials_fall_back_gracefully(self):
        def m(s):
            s["links"][0]["icon"] = "🔥"
            s["socials"].append({"label": "Mastodon", "href": "https://example.social/@me", "icon": "mastodon"})
        self.edit("data/home.json", m)
        self.assertEqual(self.build().returncode, 0)
        home = self.page("index")
        self.assertIn('<span class="ic" aria-hidden="true">🔥</span>', home)
        self.assertIn('<b aria-hidden="true">M</b>', home)
        self.assertIn('href="https://example.social/@me" target="_blank"', home)

    def test_missing_markers_are_explained(self):
        t = self.page("about").replace("@gen:content", "@gen:contentX", 1)
        with open(os.path.join(self.d, "about.html"), "w", encoding="utf-8") as f:
            f.write(t)
        r = self.build()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("@gen:content", r.stdout + r.stderr)


def doc_blocks():
    """Every labelled example in EDITING.md: {label: text}."""
    text = open(os.path.join(ROOT, "EDITING.md"), encoding="utf-8").read()
    return {m.group(1): m.group(2).strip() for m in re.finditer(r"```json ([\w-]+)\n(.*?)\n```", text, re.S)}


class EditingGuide(Sandbox):
    """The copy-and-paste examples in EDITING.md must really work."""

    def test_all_examples_exist(self):
        want = {"paragraph", "nav-link", "home-link", "social", "faq-card", "row", "card-extras", "coin", "category", "section-map", "app", "upcoming", "info-site"}
        self.assertEqual(want - set(doc_blocks()), set())

    def built(self):
        r = self.build()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r

    def test_page_examples_build(self):
        b = doc_blocks()
        self.edit("data/site.json", lambda s: s["nav"].append(json.loads(b["nav-link"])))
        self.edit("data/home.json", lambda s: (s["links"].append(json.loads(b["home-link"])), s["socials"].append(json.loads(b["social"]))))
        self.edit("data/faq.json", lambda s: (s["blocks"].append(json.loads(b["faq-card"])),
                                                 s["blocks"].append({"type": "card", "title": "Para", "paragraphs": [json.loads(b["paragraph"])]})))
        self.edit("data/about.json", lambda s: (s["blocks"].append(json.loads(b["row"])), s["blocks"].append(json.loads(b["card-extras"]))))
        self.edit("data/donate.json", lambda s: s["coins"].append(json.loads(b["coin"])))
        self.edit("data/categories.json", lambda s: (s["meta"].update(json.loads("{" + b["category"] + "}")), s["map"].update(json.loads("{" + b["section-map"] + "}"))))
        self.built()
        home, faq, about, donate, nav = self.page("index"), self.page("faq"), self.page("about"), self.page("donate"), self.page("about")
        self.assertIn("Guides and how-tos", home)
        self.assertIn('<b aria-hidden="true">M</b>', home)
        self.assertIn("<h2>Can I use this on my phone?</h2>", faq)
        self.assertIn('<a class="inl" href="disclaimer.html">disclaimer</a>', faq)
        self.assertIn("<b>Free, no ads.</b>", faq)
        self.assertIn("Page last updated <time", faq)
        self.assertIn("<h2>What I build</h2>", about)
        self.assertIn('<div class="cards two"', about)
        self.assertIn('<div class="fact"><b>24h</b><span>typical reply</span></div>', about)
        self.assertIn('id="work"', about)
        self.assertIn("<li>Websites</li>", about)
        self.assertIn('data-scheme="litecoin"', donate)
        self.assertIn(">Wiki</a>", nav)
        self.assertIn('"podcasts":{"label":"Podcasts"', self.page("directory"))
        self.assertIn('"Podcast Hosting":"podcasts"', self.page("directory"))

    def test_products_examples_pass_the_checker(self):
        b = doc_blocks()
        data = self.read("data/products.json")
        data["apps"]["windows"].append(json.loads(b["app"]))
        data["upcoming"].append(json.loads(b["upcoming"]))
        self.write("data/products.json", data)
        env = {**os.environ, "PRODUCTS_JSON": os.path.join(self.d, "data/products.json")}
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "tools", "check_products.py")], env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("0 error(s)", r.stdout)

    def test_directory_site_example_matches_real_entries(self):
        entry = json.loads(doc_blocks()["info-site"])
        real = json.load(open(os.path.join(ROOT, "data", "info.json"), encoding="utf-8"))
        shape = [x for x in real if "avoid_reason" in x][0]
        self.assertEqual(set(entry), set(shape))
        sections = {x["section"] for x in real}
        self.assertIn(entry["section"], sections)


class ProductCounts(Sandbox):
    """{products} placeholders follow data/products.json instead of being typed by hand."""

    def test_about_count_follows_products_json(self):
        total = sum(len(v) for v in self.read("data/products.json")["apps"].values())
        self.edit("data/products.json", lambda p: p["apps"]["windows"].append({"name": "Sakura Notes"}))
        r = self.build()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn(f"<b>{total + 1}</b><span>apps built", self.page("about"))

    def test_platform_placeholder(self):
        linux = len(self.read("data/products.json")["apps"]["linux"])
        self.edit("data/about.json", lambda a: a["blocks"][0]["facts"][1].update(value="{products_linux}"))
        r = self.build()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn(f"<b>{linux}</b><span>apps built", self.page("about"))

    def test_unknown_placeholder_is_an_error(self):
        self.edit("data/about.json", lambda a: a["blocks"][0]["facts"][1].update(value="{product}"))
        r = self.build()
        self.assertEqual(r.returncode, 1)
        self.assertIn("{product} is not a known setting", r.stdout)


class SensitiveChanges(unittest.TestCase):
    def make(self, mutate=None):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "data"))
        shutil.copy(os.path.join(ROOT, "data", "site.json"), os.path.join(d, "data"))
        shutil.copy(os.path.join(ROOT, "data", "donate.json"), os.path.join(d, "data"))
        if mutate:
            mutate(d)
        self.addCleanup(shutil.rmtree, d, True)
        return d

    def run_changes(self, before, after):
        env = {k: v for k, v in os.environ.items() if not k.startswith("DISCORD_WEBHOOK")}
        return subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "tools", "site_changes.py"), "--before-dir", before, "--after-dir", after, "--dry-run"],
                              capture_output=True, text=True, env=env)

    @staticmethod
    def edit(d, rel, fn):
        p = os.path.join(d, rel)
        obj = json.load(open(p, encoding="utf-8"))
        fn(obj)
        json.dump(obj, open(p, "w", encoding="utf-8"))

    def test_wallet_swap_is_flagged(self):
        before = self.make()

        def attack(d):
            self.edit(d, "data/donate.json", lambda s: s["coins"][0].update(address="bc1qATTACKERATTACKERATTACKER00000000"))
            self.edit(d, "data/site.json", lambda s: s["links"].update(discord="https://discord.gg/other"))
        after = self.make(attack)
        r = self.run_changes(before, after)
        self.assertEqual(r.returncode, 0)
        self.assertIn("donation address CHANGED", r.stdout)
        self.assertIn("Bitcoin", r.stdout)
        self.assertIn("Link 'discord' changed", r.stdout)

    def test_harmless_edits_stay_quiet(self):
        before = self.make()
        after = self.make(lambda d: self.edit(d, "data/site.json", lambda s: s["site"].update(name="Renamed")))
        self.assertIn("No sensitive changes", self.run_changes(before, after).stdout)
        empty = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, empty, True)
        self.assertIn("No sensitive changes", self.run_changes(empty, after).stdout)


if __name__ == "__main__":
    unittest.main()
