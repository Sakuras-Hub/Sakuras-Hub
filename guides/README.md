# Guides

Every card in the Directory's **Guides** tab is one file in this folder. Edit a file to change a guide, add a file to add one, delete a file to remove one. Then commit. The page rebuilds by itself (or run `python scripts/tools/build-guides.py`).

## A guide file

    title: Piracy 101
    icon: 🏴‍☠️
    section: Start Here
    ---
    The text of the guide. You can use simple HTML:
    <a href="https://example.com" target="_blank" rel="noopener">a link</a>, and <br><br> for a blank line.

- The first three lines are the settings. Write `&` normally in `title` and `section`.
- The line with only `---` ends the settings. Everything after it is the guide text.
- **Order:** guides show in file-name order, so name files `010-…`, `020-…`. To put a new guide between two, use `015-…`.
- **Sections:** guides with the same `section:` are grouped under one heading. A new section name makes a new heading. Sections appear in the order their first guide appears.
- File names must end in `.html`. Files starting with `_` and this README are ignored.
- Do not put passwords, personal information or affiliate/tracking links in a guide.

## Adding one

1. Copy any file here and rename it, for example `395-my-new-guide.html`.
2. Change `title:`, `icon:` and `section:`, then replace the text.
3. Commit. If you made a mistake (a missing `---`, an empty text) the rebuild stops and tells you which file.
