# Editing your site: the JSON cheat sheet

Everything you would want to change lives in a few small text files (JSON). You edit them on GitHub, and the site rebuilds itself. No programs to run.

## How to edit a file (one minute)
1. On github.com open your repository and click the file (for example `data/faq.json`).
2. Click the **pencil** icon (top right of the file).
3. Change the text. Copying an existing item and editing the copy is the safest way.
4. Click **Commit changes**.

What happens next:
- **Site text and settings** (`data/site.json`, `data/*.json`, `data/categories.json`): a job called *Rebuild pages from the JSON files* runs in the **Actions** tab and updates the pages. The site is live a minute or two later. If you made a mistake, **nothing changes** and Discord tells you which file to look at.
- **Apps** (`data/products.json`): the Products page reads this file directly. A check runs and tells you on Discord if something is wrong or a download link is broken.
- **Sites in the Directory** (`data/info.json`): read directly by the Directory.

**Undo:** open the file, click **History**, open the last good version, copy its text, and paste it back over the file.

## The six rules of JSON
1. Text goes in "double quotes". Use curly apostrophes (’) inside text. If you need a straight double quote inside text, write `\"`.
2. Items in a list are separated by commas, with **no comma after the last item**.
3. Never press Enter in the middle of a text value. A value is one line. For a new paragraph, add another item to the list.
4. `true` and `false` have no quotes.
5. Every `{` and `[` needs its matching `}` and `]`.
6. When unsure, copy an item that already works and change its words.

## Which file is which
| File | What it controls |
|---|---|
| `data/site.json` | site name and address, the Discord / GitHub / worker links, top menu, footer links, search titles of the Directory and Products pages |
| `data/home.json` | the Home page: title, line under it, link buttons, round social buttons, search titles |
| `data/about.json` | the About page |
| `data/faq.json` | the FAQ |
| `data/disclaimer.json` | the Disclaimer |
| `data/donate.json` | the Support page and the wallet addresses |
| `data/categories.json` | Directory category names and emoji, and which sections belong to which category |
| `data/products.json` | the apps and downloads on the Products page, and the "coming soon" list |
| `data/info.json` | the sites in the Directory |

Lines that start with `"_help"` are notes to you. Leave them alone.

## Keeping the JSON readable
Every JSON file uses the same shape: two spaces of indentation, one item per line, real characters instead of `\u` codes, and one newline at the end. GitHub and any editor show it the same way, and diffs stay small.

You do not have to format anything by hand. If a file gets squashed onto one line, run this from the repo folder and commit the result:

```
python3 scripts/tools/format_json.py
```

`python3 scripts/tools/format_json.py --check` only reports which files are off. The project's tests run the same check, so a badly formatted file is caught before it is merged.

## Text formatting you can use inside any paragraph
- A link to a page of your site: `[the disclaimer](disclaimer.html)`
- A link to another website: `[the wiki](https://example.org/wiki)`
- A link to your Discord (always up to date): `[Discord]({discord})`, or your GitHub: `[GitHub]({github})`
- **Bold**: `**bold words**`
- The "last updated" date from `data/site.json`: `{updated}`

Example paragraph:
```json paragraph
"Read the [disclaimer](disclaimer.html) first, then ask on [Discord]({discord}). Page last updated {updated}. **Free, no ads.**"
```

## Recipes

### Change your Discord invite (it changes everywhere at once)
Open `data/site.json` and change this line, keeping the quotes and the comma:
```
"discord": "https://discord.gg/8xVxy8Hc6v",
```
The same section holds `github`, `repo` (`owner/name`), `branch` and `worker`. Your site address is at the top, under `"site"`.

### Add a link to the top menu
In `data/site.json`, inside `"nav"`, add after the last item (put a comma after the one before it):
```json nav-link
{ "label": "Wiki", "href": "https://example.org/wiki" }
```
The footer works the same way (`"footer"`). The rebuild updates the same menu on every page, including the section and error pages. The bar is dark by default; the moon/sun button switches theme and remembers the choice for next time.

### Add a button to the Home page
In `data/home.json`, inside `"links"`:
```json home-link
{ "icon": "book", "title": "Wiki", "sub": "Guides and how-tos", "href": "https://example.org/wiki" }
```
`icon` can be one of: `globe`, `box`, `user`, `heart`, `chat`, `star`, `mail`, `book`, `download`, `shield`, `link`, `code`, or any emoji such as `🔥`. `sub` (the small text) is optional.

### Add a round social button
In `data/home.json`, inside `"socials"`:
```json social
{ "label": "Mastodon", "href": "https://example.social/@me", "icon": "mastodon" }
```
Only `discord` and `telegram` have logos built in. Any other name shows the first letter of the label in the circle.

### Add a question to the FAQ
In `data/faq.json`, inside `"blocks"`:
```json faq-card
{
  "type": "card",
  "title": "Can I use this on my phone?",
  "wide": true,
  "paragraphs": [
    "Yes. Everything works on phones. You can also install it from your browser menu."
  ]
}
```
More than one paragraph: add more lines inside `"paragraphs"`, separated by commas. Cards appear in the order they are listed, so move a block up or down to reorder.

### Two cards side by side (About page)
```json row
{
  "type": "row",
  "cards": [
    { "type": "card", "title": "What I build", "paragraphs": ["Small tools and apps."] },
    { "type": "card", "title": "What I use", "paragraphs": ["Mostly free software."] }
  ]
}
```

### A bullet list, a button, or facts inside a card
```json card-extras
{
  "type": "card",
  "title": "Work with me",
  "wide": true,
  "id": "work",
  "paragraphs": ["I take custom work."],
  "list": ["Websites", "Small apps", "Bots"],
  "facts": [
    { "value": "3", "label": "projects" },
    { "value": "24h", "label": "typical reply" }
  ],
  "button": { "icon": "chat", "title": "Request custom work", "sub": "Open a ticket on Discord", "href": "{discord}" }
}
```
All of `list`, `facts`, `button` and `id` are optional. `"wide": true` makes the card full width.

### Change or add a donation address
In `data/donate.json`, inside `"coins"`:
```json coin
{
  "scheme": "litecoin",
  "badge": "LTC",
  "name": "Litecoin",
  "about": "Fast and cheap",
  "address": "ltc1qexampleexampleexampleexample0000"
}
```
Copy addresses from your wallet, never type them: one wrong character sends money to the wrong place and crypto cannot be undone. `scheme` is the lowercase coin name (`bitcoin`, `ethereum`, `monero`, `solana`…) and is used for the QR code. Any change to an address is announced on Discord, so a hijacked account cannot quietly swap your wallet.

### Rename a Directory category, or add one
In `data/categories.json`, inside `"meta"`:
```json category
"podcasts": { "label": "Podcasts", "emoji": "🎙️" }
```
Then, in the `"map"` part of the same file, say which sections of `data/info.json` belong to it:
```json section-map
"Podcast Hosting": "podcasts"
```
A section that is not listed in `"map"` becomes its own category with its own name.

### Change what Google and Discord show for a page
Every page file has a `"seo"` part with `title`, `description`, `og_title` (the title when the link is shared) and `og_description`. For the Directory and Products pages it is in `data/site.json`, under `"seo"`.

### Add an app (Products page)
In `data/products.json`, inside the right platform (`"windows"`, `"linux"`, `"android"` or `"mac"`):
```json app
{
  "name": "Sakura Notes",
  "icon": "📝",
  "version": "1.0",
  "status": "new",
  "desc": "A tiny notes app. Fast, private and free.",
  "tags": ["Notes", "Privacy"],
  "href": "https://github.com/Sakuras-Hub/Products/releases/download/v2/SakuraNotes.exe",
  "direct": true,
  "action": "Download",
  "note": "Windows · .exe",
  "more": "https://github.com/Sakuras-Hub/Products/releases/tag/v2",
  "features": [
    { "h": "Writing", "items": ["Markdown support", "Autosave"] },
    { "h": "Privacy", "items": ["Everything stays on your computer"] }
  ]
}
```
- `href` is the big button. Leave it `""` and the button says "Coming soon".
- `"direct": true` is for a file that downloads straight away (`.exe`, `.run`, `.apk`). Leave it out for a normal web page.
- `status` can be `new`, `beta`, `soon`, or left out.
- `features` is the collapsed "All features" list. It is optional. One line of text per item.
- Only `name` is required.

### Keep the app count correct on other pages
Page text can use these placeholders. The builder fills them in from `data/products.json` every time it rebuilds, so they never go stale:

- `{products}`: how many apps are on the Products page, all platforms together
- `{products_windows}`, `{products_linux}`, `{products_android}`, `{products_mac}`: apps for one platform

For example, the "At a glance" facts in `data/about.json` use `{ "value": "{products}", "label": "apps built" }`. Add or remove an app, commit, and the rebuilt About page shows the new number.

### Add something to "coming soon"
In `data/products.json`, inside `"upcoming"`:
```json upcoming
{ "name": "Sakura’s Stream", "icon": "📺", "desc": "A streaming app.", "platforms": ["Android", "Windows"], "eta": "Winter 2026", "status": "soon" }
```

### Add a site to the Directory
In `data/info.json`, at the end of the list:
```json info-site
{ "url": "https://example.com", "name": "Example", "section": "Anime Streaming", "nsfw": false, "tags": ["Online"], "avoid": false, "avoid_reason": "", "rank": 9999, "emoji": "", "pricing": "" }
```
`section` must match an existing section name. `"avoid": true` with a reason shows a warning on the card. The daily job also finds new sites by itself.

### Change monitor limits (days until a dead site is removed, and so on)
These are not in a file. In the Cloudflare dashboard open your worker, then Settings, Variables, and add any of: `CONFIRM_COUNT` (failed checks in a row that confirm "down", default 3), `REMOVE_AFTER_DAYS` (21), `DIGEST_UTC_HOUR` (12), `REPORT_DAILY_CAP` (100), `SUGGEST_DAILY_CAP` (50), `INFO_URL`.

## If you made a mistake
- **Site text / settings:** nothing changes, and Discord says which file. Open the **Actions** tab, click the red run, and read the lines starting with `ERROR`. They name the file and the item, for example `data/faq.json › block #4 'Can I use this on my phone?': needs a title`.
- **Products:** the page skips a broken app instead of breaking, and Discord tells you what is wrong.
- A message like `not valid JSON ... line 12, column 5` almost always means a missing comma at the end of line 11, a comma after the last item, or a missing quote.


## Guides (the Directory's Guides tab)
Each guide is one small file in the `guides/` folder. Edit it, add one or delete one, then commit; the Directory rebuilds by itself. The full how-to, with an example, is in `guides/README.md`.
