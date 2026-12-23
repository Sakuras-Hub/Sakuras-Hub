# Sakura's Hub: what every file is

Upload everything in this folder to the root of the repo (same level as `.github`).
All site data lives in the `data/` folder: the Cloudflare worker, the updater and
the pages read their JSON from that one place on GitHub.

## Website (root)
| File | What it is |
|---|---|
| `index.html` | The hub. Its text, buttons and social links come from `data/home.json` |
| `directory.html` | The directory: sites, Guides and Monitor tabs, "Last updated" date |
| `products.html` | Products page |
| `about.html` | About Me. Text comes from `data/about.json` |
| `donate.html` | Support page. Wallet addresses come from `data/donate.json` |
| `disclaimer.html` | Disclaimer and privacy page (linked in every footer). Update the date on it when you change it |
| `faq.html` | Common questions (broken links, favorites, privacy, custom work). Questions and answers come from `data/faq.json` |
| `manifest.webmanifest` | Lets visitors install the site as an app. Icons are in `assets/` |
| `404.html` | "Page not found" page (GitHub Pages and Vercel both use it automatically) |
| `assets/` | Site icons and the Inter font |
| `errors/` | Spare error pages (400 401 403 405 408 410 429 500-504), only for Apache / nginx hosting |
| `preview.jpg` | Image shown when the link is shared |
| `robots.txt`, `sitemap.xml` | Search engine files |
| `.nojekyll` | Only matters on GitHub Pages. Safe to leave |
| `vercel.json`, `.vercelignore` | Vercel settings (see Deploying on Vercel) |

## Data
| Path | What it is |
|---|---|
| `data/info.json` | The master list of sites (about 6,500). The daily job adds to it, the weekly job removes dead ones, and the Cloudflare worker reads it |
| `data/status.json` | Saved snapshot of site up/down checks, written by the old status tool (`scripts/updater.py --status`). The live Monitor tab reads the Cloudflare worker directly |
| `data/site.json`, `data/categories.json`, `data/home.json`, `data/about.json`, `data/faq.json`, `data/disclaimer.json`, `data/donate.json`, `data/site-icons.json` | The files the rebuild job reads to write the pages |
| `data/products.json` | The apps and downloads on the Products page. It is also served with the site so repeat visits are instant |
| `data/main_script.json`, `data/supported_games.json`, `data/supported_executors.json`, `data/changelog.json` | Live Script Hub data. The Products page reads these from GitHub, so edits show up without redeploying; a copy pasted into `products.html` is the last resort |
| `data/vouches.json`, `data/notes.md` | Data for the optional vouches panel, and an unused reference note |
| `data/recent-additions.json` | Saved list behind the Atom feed; written by the daily job (may be absent until the first update) |

## Automation (GitHub Actions, `.github/workflows/`)
| File | What it does |
|---|---|
| `update-links.yml` | Every day at 06:00 UTC runs `scripts/updater.py --merge` to add new sites to `data/info.json` |
| `prune-dead.yml` | Every Monday at 04:00 UTC asks the monitor worker which sites are dead, removes them from `data/info.json` and adds them to `scripts/dead_sites.txt` |

## Scripts (`scripts/`)
| Path | What it does |
|---|---|
| `updater.py` | Used by the daily job. Pulls new sites from outside lists and merges them into `data/info.json` |
| `dead_sites.txt` | Blocklist of dead sites so they don't come back. Must stay next to `updater.py` |
| `tools/` | Manual helpers, not used by the automation: `set-site-address.py` (changes the site address everywhere), `fetch_vouches.py`, plus legacy `inject-monitor.py` and `inject-vouches.py` for old pages only (current pages are generated) |
| `page-code/` | Source snippets for the legacy inject tools: `monitor.js`, `vouches.js`, and `dpad.js` (gamepad navigation) |

## Cloudflare worker (`monitor-worker/`)
| File | What it does |
|---|---|
| `worker.js` | Checks the sites every 2 minutes in small batches and serves results at `/status` and a small `/summary` (used by the hub's status badge) |
| `wrangler.toml` | Worker settings (cron schedule, storage) |
| `SETUP.md` | Step-by-step deploy guide |

Deploy or update it with `npx wrangler deploy` from inside `monitor-worker/`. The hub's "sites up" badge only appears after this deploy.

## Deploying on Vercel
1. Go to vercel.com, choose **Add New > Project** and import the `Sakuras-Hub` repo.
2. Set **Framework Preset** to **Other**. Leave Build Command, Output Directory and Install Command empty.
3. Click **Deploy**. Every push to `main` redeploys the site.
4. Run `python scripts/tools/set-site-address.py https://your-address` once you know the final address (the `.vercel.app` one or your own domain), then commit. This updates the canonical links, share previews, `sitemap.xml` and `robots.txt`.

How the repo is set up for it:
- `vercel.json` turns on clean addresses, so `yoursite.com/directory`, `/products`, `/about` and `/donate` open the right page (the `.html` versions redirect to them). It also adds security headers, caches `assets/` for a week, and skips a redeploy when a push only touches data or scripts (the daily `data/info.json` update does not rebuild the site).
- `.vercelignore` keeps `scripts/`, `monitor-worker/`, `.github/` and the private data files out of the deployed site. `data/products.json` and `data/info.json` are kept because the pages read them directly (the Directory tries `data/info.json` on the site first, and only falls back to raw.githubusercontent.com). They all stay in GitHub.
- `404.html` is used automatically for any missing page. Vercel does not let a static site customize other error codes, so the pages in `errors/` only matter on a host you control.
- The Cloudflare worker allows any website to read its `/status`, so the Monitor tab works on Vercel without changes.

## Testing on your computer (no publishing)
Open the site from a small local server, not by double-clicking the HTML files.

### Linux (CachyOS / Arch)
Quick test with Python (already installed):
```
cd ~/path/to/Sakuras-Hub
python -m http.server 8000
```
Open `http://localhost:8000`. Use `/directory.html` style addresses, and the custom 404 page won't show.

Closest to Vercel, with clean addresses like `/directory` and the custom 404 page:
```
sudo pacman -S nodejs npm
cd ~/path/to/Sakuras-Hub
npx serve .
```
Open `http://localhost:3000`.

Exact Vercel behavior (asks you to log in once, publishes nothing):
```
npx vercel dev
```

### Windows
Install Node from nodejs.org, or run `winget install OpenJS.NodeJS.LTS`. Then open the `Sakuras-Hub` folder in File Explorer, click the address bar, type `cmd` and press Enter:
```
npx serve .
```
Open `http://localhost:3000`.

No Node? If Python is installed, run `py -m http.server 8000` and open `http://localhost:8000`.

### Stop the server
Press Ctrl+C in the window.

### What to check
- Every page opens from the hub buttons and the footer links.
- `/directory`, `/products`, `/about`, `/donate`, `/disclaimer` open (with `serve` or `vercel dev`).
- A made-up address like `/nope` shows the custom 404 page (with `serve` or `vercel dev`).
- The Directory Monitor tab shows live numbers.
- The Script Hub tab loads, and the Copy button on the Donate page copies an address.

## Things to edit by hand
- **Directory "Last updated"**: in `directory.html` search `Last updated`; change the text AND `datetime="YYYY-MM-DD"`. Also update `lastmod` in `sitemap.xml`.
- **Wallet addresses**: `data/donate.json`. The QR codes and Copy buttons use exactly that address. Any change is announced on Discord.
- **Monitor address**: set `links.worker` in `data/site.json` and rebuild (or run `set-site-address.py`). The generated Directory page reads `window.SAKURA_CONFIG.statusUrl`; `scripts/page-code/monitor.js` is only a legacy fallback.
- **Site address**: in `data/site.json` (or run `set-site-address.py https://…`). It is written into every page, the sitemap, robots.txt and the feed.

## Preview images

`preview.jpg` is the hub's share image. `assets/og-*.jpg` are the share images for the other pages (Discord and Telegram show them in link previews). They are JPEG (quality 88, 1200x630, about 200 KB each) so link previews load fast.

## Cleaning the Directory list

The daily updater only adds new sites. Categories were cleaned by hand in `data/info.json`. Streaming categories hold streaming sites only. Tools, guides and downloads sit in their own categories. Sites you never want back go in `scripts/dead_sites.txt`.


## Discord feed (everything that happens to the directory)
One channel shows all of it. Set it up once:
1. Make a webhook in Discord (channel settings > Integrations > Webhooks).
2. GitHub repo > Settings > Secrets and variables > Actions > New repository secret. Name: `DISCORD_WEBHOOK_URL`, value: the webhook address.
3. Worker: `cd monitor-worker && npx wrangler secret put DISCORD_WEBHOOK_URL`, then `npx wrangler deploy`.
4. Optional: add a repository *variable* `SITE_BASE_URL` (your final site address) so the links in posts are right.

| What | Posted by |
|---|---|
| New sites, removed sites, sites flagged / un-flagged as risky, renamed or moved sites | GitHub Actions (daily update, weekly cleanup, and `notify-changes.yml` for edits you push by hand) |
| A site went down, came back, dead for 21 days, daily status digest | The Cloudflare worker |
| A job failed | The GitHub job that failed |

Adult sites are only counted, never named (add `--show-nsfw` in the workflow, or set the `DISCORD_SHOW_NSFW=1` env var, to change that). Posts cannot ping anyone. Never put the webhook address in a file in the repo.

## New directory features
`scripts/page-code/extras.js` and `extras.css` hold: typo-tolerant search (Fuse.js, `assets/vendor/`), Ctrl/Cmd+K quick search, Recently visited, shareable links (`directory?cat=manga&q=fire`) and a one-time safety tip. After editing them run `python scripts/tools/inject-extras.py`.

## Section pages (for search engines)
`python scripts/tools/build-sections.py` writes `sections/*.html` (plain HTML lists, no adult or flagged sites) and adds them to `sitemap.xml`. The daily and weekly jobs run it for you. After you change the site address run `set-site-address.py` and then `build-sections.py`.

## Every screen: phone, desktop, TV
`assets/site-responsive.css` and `assets/site-tv.js` are loaded on every page (alongside `site-nav.css`/`site-nav.js`) and must not be removed. The CSS guards against sideways scroll, keeps tap targets and form fields phone-friendly, and scales type and layout at 1600px, 2300px and 3100px so the site reads well on 1080p, 1440p and 4K TVs and ultrawide monitors. The JS adds a skip link and spatial navigation (arrow keys / D-pad / gamepad) that engages on TV browsers, with a gamepad, or with `?tv=1`; on an ordinary desktop the arrow keys still scroll normally. `install-nav.py` and `build-sections.py` add both files automatically, so a rebuild keeps them. Change these two files instead of adding per-page overrides.

## Other tools
The share images (`assets/og-*.jpg`, `preview.jpg`) are full-colour JPEGs with the logo on top. Keep them JPEG at about 200 KB: PNG versions were about 1.3 MB each and slowed link previews. `scripts/tools/discord_notify.py` is the Discord poster (try it with `--dry-run`). Fuse.js is Apache-2.0 licensed (`assets/vendor/fuse.LICENSE.txt`).

## Security headers
`vercel.json` sends the full Content-Security-Policy as an enforced header (`Content-Security-Policy`). Allowed sources: own files, inline scripts and styles, `cdn.jsdelivr.net` (vault library on Products), any https image, and the API hosts the pages call (raw.githubusercontent.com, *.workers.dev, weao.xyz, api.guerrillamail.com, api.maildrop.cc). If you add a new outside service, add its host to `script-src` or `connect-src` in `vercel.json`, or the browser blocks it. Check the browser console after such a change.


## Staying hands-off (what watches what)
| Job | Runs | What it does |
|---|---|---|
| Cloudflare worker | every 2 min | checks sites, flags down / back / moved / parked, serves `/status` `/summary` `/health` |
| `update-links.yml` | daily 06:00 UTC | pulls new sites from the source lists, rebuilds `sections/`, posts to Discord |
| `prune-dead.yml` | weekly, Monday | takes the worker's 21-day-dead list, **re-checks each from GitHub's network**, removes only the ones dead from both |
| `heartbeat.yml` | every 6 hours | alerts Discord if the worker stalls or the daily update is late, and turns scheduled jobs back on if GitHub switched them off |
| `notify-changes.yml` | when you push edits to `data/info.json` | posts your manual changes to Discord |

One-time cleanup: older monitors treated bot-protected ("blocked") sites as dead after 21 days, so some live sites may be on `scripts/dead_sites.txt`. On your own computer run `python scripts/tools/recheck_blocklist.py` to list them and `--apply` to take them off.


## Added in the last round
**Visitor reports.** The flag button on each card opens a small form. It sends the report to the worker (`POST /report`), which posts it to Discord. Limits: 3 per person per 10 minutes, 100 a day in total, only sites that are really in the list, spam trap field, adult site names hidden. If the worker can't take it, the page falls back to the old "copy and open a Discord ticket" way. To allow reports only from your own site, set `ALLOWED_ORIGINS` (e.g. `https://yoursite.com`) on the worker.

**Malware and phishing screening (optional).** Daily, new sites are checked against Google Safe Browsing; weekly, the whole list is. Dangerous ones get the "avoid" warning and are posted to Discord as risky. Nothing is deleted, and flags you set by hand are never changed. It needs a free API key: Google Cloud Console > new project > enable "Safe Browsing API" > Credentials > API key. Add it as the repository secret `SAFE_BROWSING_API_KEY`. Without it this step does nothing.

**New-sites feed.** `feed.xml` (Atom) lists newly added sites. It is linked from the home page and directory, and fills up from the next daily update.

**Two Discord channels (optional).** Add a second webhook as the secret `DISCORD_WEBHOOK_URL_ALERTS` (and, for the worker, `npx wrangler secret put DISCORD_WEBHOOK_URL_ALERTS`). Then new / removed / risky sites go to the main channel, and monitor alerts, visitor reports, job failures and heartbeat warnings go to the second one. Without it, everything goes to the main channel.

**Tests.** `tests/` holds automatic tests. GitHub runs them on every push (Actions tab > Tests). A red cross means something you changed broke a feature.

**Dependabot.** `.github/dependabot.yml` opens a pull request monthly when an Action you use has a new version.

### Turn on in GitHub settings (one-time, can't be done from a file)
Repo > Settings > Code security: enable **Secret scanning** and **Push protection**. If a webhook address or key is ever committed by accident, GitHub warns or blocks it.


## The last round of additions
**Suggest a site.** The directory has a "+ Suggest a site" button (also in Ctrl+K and when a search finds nothing). It posts to Discord for you to review. The address is shown as plain text, never a clickable link. Only public web addresses are accepted, and sites already in the list are answered with "already listed". Limits: 3 per person per 10 minutes, 50 a day. To add one you approve: `python scripts/tools/add_site.py example.com "Example" "Anime Streaming"` (wrong section? it lists the real ones), then commit and push.

**Offline support.** `sw.js` (service worker) and `offline.html`. Pages: network first, saved copy only if the network fails or takes 4+ seconds, then a friendly offline page. Images, icons and fonts: saved copy first, refreshed in the background. Everything else (the site list, monitor, Discord, other websites) is untouched. To make every visitor drop old files after a big change, bump `VERSION` at the top of `sw.js`.

**Speed.** Cards that are off screen are skipped by the browser when drawing (`content-visibility`). This is invisible when it works and ignored by browsers that don't support it. Not measured in a real browser here: the weekly Lighthouse check will tell you.

**Weekly Lighthouse check.** `lighthouse.yml` opens your live site in real Chrome every Sunday and posts speed, accessibility, best practices and SEO scores to Discord (alerts channel), with a warning sign below the limits. It needs the `SITE_URL` variable. Full reports are kept as a download on the workflow run.

**Accessibility tests.** `tests/a11y.test.mjs` scans every page with axe-core on every push. It cannot judge colour contrast (that needs a real browser; Lighthouse covers it).

**Update flow for new sites at a glance:** visitor suggests > Discord > you run `add_site.py` > push > Discord post, section page and feed update, safety screening.

## Editing the site (it is all JSON files)
**Start with `EDITING.md`.** It has the editing steps, the six JSON rules and copy-and-paste examples for every common change (new FAQ question, new app, new donation address, new menu link, new category and more). Every example in it is tested, so it works as written.

| I want to change… | File |
|---|---|
| Discord invite, GitHub link, repo, branch, worker address, site name or address, top menu, footer links | `data/site.json` |
| Home page title, tagline, link buttons, round social buttons | `data/home.json` |
| Text of About / FAQ / Disclaimer (add, edit, reorder, delete cards) | `data/about.json`, `data/faq.json`, `data/disclaimer.json` |
| Support page text and donation addresses | `data/donate.json` |
| What Google and Discord show for a page | the `"seo"` part of that page's file (Directory and Products: `data/site.json`) |
| Directory category names, emoji, and which sections belong where | `data/categories.json` |
| Apps, downloads, feature lists, "coming soon" | `data/products.json` |
| Which sites are listed | `data/info.json` (the daily job also adds new ones) |
| Monitor limits (failed checks to confirm "down", days until removal, daily status hour, caps for reports and suggestions, the list it reads) | Cloudflare dashboard › worker › Settings › Variables (see `monitor-worker/SETUP.md`) |
| Discord webhook(s), Safe Browsing key | GitHub secrets and Cloudflare secrets (see `START-HERE.md`) |
| Your website address for alerts and the weekly speed check | GitHub variables `SITE_URL` and `SITE_BASE_URL` |

**What happens after you commit.** Changes to anything in `data/` start the GitHub job *Rebuild pages from the JSON files*, which rewrites the pages (the parts between `<!-- @gen:… -->` markers; do not edit those by hand) and commits the result. If a file has a mistake the job changes nothing and Discord tells you which file and item. If a donation address or an important link changes, Discord is told that too, so a stolen password cannot quietly swap your wallet. `data/products.json` is read directly by the Products page; a check runs when it changes and every Monday (it also opens every download link). To check by hand on a computer: `python scripts/tools/build_site.py --check` and `python scripts/tools/check_products.py --check-links`.

**Still written in the code, on purpose**
- The look of the site (CSS, animations, petal effect).
- The Products page's two built-in tools (Sakura Suit and Script Hub) and Script Hub's last-resort fallback copy. Script Hub's real content is data: `data/*.json`.
- Third-party services the pages call (the exploit status API, the temp-mail tool, favicon service).
- Schedules (when the daily and weekly jobs run): the `cron:` line at the top of each file in `.github/workflows/`, editable on GitHub with the pencil.
- The text of the 404 and error pages, and the Directory page's own interface wording.
- The single `data/` folder: it is the repo layout.
