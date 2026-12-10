#!/usr/bin/env python3
"""Build the My Morning Brief pages from the issue files in daily/_issues/.

Usage (from anywhere):  python3 daily/_build.py

Each issue is a complete HTML page saved as daily/_issues/YYYY-MM-DD.html, written by the daily
scheduled task (see daily/_instructions.md). This script turns those source files into the pages
the website serves:

    daily/_issues/2026-12-03.html   (source, edited by hand or by the daily run)
            │
            ├─ stamp the publish time into the source the first time it's built
            ├─ add the site bar, the sticky disclaimer and the tabs script
            ├─ give every headline an id (markets-1 … business-8) for the In brief links
            ├─ add "Published 9:23 am PHT" to the header date line
            └─ check that each In brief point links to that day's headlines in its group
            ▼
    daily/archive/2026-12-03.html   one page per issue
    daily/index.html                the newest issue (served at /daily/)
    daily/archive/index.html        list of past issues
            ▼
    docs/daily/…                    copy that GitHub Pages actually serves

The site's Quarto build also copies daily/ into docs/ (see "resources" in _quarto.yml), but the
daily run doesn't need Quarto: this script writes docs/daily/ itself.
"""

import html
import re
import shutil
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

# ── Paths ─────────────────────────────────────────────────────────────────────────────────────

HERE = Path(__file__).resolve().parent        # daily/
ISSUES = HERE / "_issues"                     # source issues, one file per day
ARCHIVE = HERE / "archive"                    # built issue pages + the past-issues list
DOCS = HERE.parent / "docs" / "daily"         # what GitHub Pages serves

# Static files copied as-is into docs/daily/ next to the built pages.
ASSETS = ("brief.css", "board.js", "tabs.js")

# ── Page furniture added to every issue ───────────────────────────────────────────────────────

# Top bar (back to the site, latest, past issues) and the disclaimer that stays pinned on scroll.
SITEBAR = """<nav class="sitebar"><div class="wrap">
<a href="/">← Sandro Silva</a>
<span><a href="/daily/">Latest</a> · <a href="/daily/archive/">Past issues</a></span>
</div></nav>
<aside class="disclaimer"><div class="wrap"><b>This is my own personal project and does not reflect the views or position of my employer.</b> Researched and written by Claude each weekday morning, as an experiment in what AI can do. Figures come from the linked sources and may contain errors. <b>This is not financial advice. It's for educational purposes only.</b></div></aside>
"""

# Tabs for the headline groups and the two economic tables; added to issues that have any of them.
TABS_SCRIPT = '<script src="/daily/tabs.js"></script>\n'

# ── Publish time ──────────────────────────────────────────────────────────────────────────────

MANILA = timezone(timedelta(hours=8))   # the Philippines has no daylight saving time
PUBLISHED_META = re.compile(r'<meta name="published" content="([^"]*)">\n?')


def stamp_published(issue: Path) -> str:
    """Return the issue's source, first recording its publish time in it if needed.

    The time is stored inside the source file as
        <meta name="published" content="2026-12-03T09:23:00+08:00">
    so rebuilding later never changes it. A new issue starts as a copy of the previous one and so
    carries yesterday's stamp: when the stamp's date doesn't match the file name (or there is no
    stamp), it is replaced with the current Manila time and the source file is saved.
    """
    source = issue.read_text(encoding="utf-8")

    match = PUBLISHED_META.search(source)
    if match and _manila_date(match.group(1)) == issue.stem:
        return source

    now = datetime.now(MANILA).replace(second=0, microsecond=0).isoformat()
    source = PUBLISHED_META.sub("", source)
    source = source.replace("</title>\n", f'</title>\n<meta name="published" content="{now}">\n', 1)
    issue.write_text(source, encoding="utf-8")
    return source


def _manila_date(timestamp: str) -> str | None:
    """"2026-12-03T09:23:00+08:00" → "2026-12-03" (Manila date), or None if it can't be read."""
    try:
        return datetime.fromisoformat(timestamp).astimezone(MANILA).date().isoformat()
    except ValueError:
        return None


def add_publish_time(page: str) -> str:
    """Append " · Published 9:23 am PHT" to the header's date line."""
    match = PUBLISHED_META.search(page)
    if not match:
        return page

    when = datetime.fromisoformat(match.group(1)).astimezone(MANILA)
    clock = f"{when.hour % 12 or 12}:{when:%M} {'am' if when.hour < 12 else 'pm'}"
    label = f' · <span class="pub">Published <time datetime="{match.group(1)}">{clock} PHT</time></span>'

    page = re.sub(r' · <span class="pub">.*?</span>', "", page)   # drop a label from an earlier build
    return re.sub(r'(<div class="date">.*?)(</div>)', lambda m: m.group(1) + label + m.group(2), page, count=1)

# ── Site bar, tabs and headline ids ───────────────────────────────────────────────────────────


def add_page_furniture(page: str) -> str:
    """Add the site bar, disclaimer and (for grouped headlines) the tabs script and headline ids.

    Anything added by an earlier build is removed first, so this can run on any page safely.
    """
    page = re.sub(r'<nav class="sitebar">.*?</nav>\n?', "", page, flags=re.S)
    page = re.sub(r'<aside class="disclaimer">.*?</aside>\n?', "", page, flags=re.S)
    page = re.sub(r"<body[^>]*>\n?", lambda m: m.group(0) + SITEBAR, page, count=1)

    has_tabs = has_grouped_headlines(page) or 'class="econ' in page
    if has_tabs and "/daily/tabs.js" not in page:
        page = page.replace("</body>", TABS_SCRIPT + "</body>", 1)
    if has_grouped_headlines(page):
        page = add_headline_ids(page)
    return page


def has_grouped_headlines(page: str) -> bool:
    """True for issues whose Top headlines are split into Markets / Economics / Politics / Business."""
    return 'class="cats"' in page


# One headline group: <div class="cat"><h3>Markets</h3> <ol> …articles… </ol>
# The group may start with its In brief box (<div class="gist">…</div>) before the <ol>.
HEADLINE_GROUP = re.compile(r'(<div class="cat"><h3>([^<]+)</h3>.*?<ol>)(.*?)(</ol>)', re.S)


def add_headline_ids(page: str) -> str:
    """Number each group's articles: <li id="markets-1">, <li id="markets-2">, … <li id="business-8">."""

    def number_group(group: re.Match) -> str:
        opening, title, articles, closing = group.groups()
        slug = re.sub(r"[^a-z0-9]+", "-", title.strip().lower())   # "Markets" → "markets"
        counter = iter(range(1, 1000))
        articles = re.sub(r'<li(?: id="[^"]*")?>', lambda _: f'<li id="{slug}-{next(counter)}">', articles)
        return opening + articles + closing

    return HEADLINE_GROUP.sub(number_group, page)

# ── Checks ────────────────────────────────────────────────────────────────────────────────────


def _check_refs(where: str, point: str, allowed: set[str], problems: list[str]) -> None:
    """One summary point must end with <span class="refs">Related: <a href="#markets-1">…</a></span>."""
    related = re.search(r'<span class="refs">(.*?)</span>', point, re.S)
    targets = re.findall(r'href="#([^"]+)"', related.group(1)) if related else []
    if not targets:
        problems.append(f"{where} has no Related links to the day's headlines")
    for target in targets:
        if target not in allowed:
            problems.append(f"{where} links to #{target}, which is not a headline in that group")


def check_summary_links(issue_name: str, page: str) -> None:
    """Stop the build unless the day's summaries are grounded in that day's headlines.

    From 10 Dec 2026 each headline group opens with an In brief box of exactly two points,
    <div class="gist"><h4>In brief</h4><ul><li>…</li><li>…</li></ul></div>, and each point links only
    to headlines in its own group. Older issues have one "The takeaway" list that may link to any group.
    """
    if not has_grouped_headlines(page):
        return
    problems = []
    gists = 0
    for group in re.finditer(r'<div class="cat"><h3>([^<]+)</h3>(.*?)</ol>', page, re.S):
        title, content = group.groups()
        gist = re.search(r'<div class="gist">(.*?)</div>', content, re.S)
        if not gist:
            continue
        gists += 1
        slug = re.sub(r"[^a-z0-9]+", "-", title.strip().lower())
        allowed = set(re.findall(rf'<li id="({slug}-\d+)">', content))
        points = re.findall(r"<li>(.*?)</li>", gist.group(1), re.S)
        if len(points) != 2:
            problems.append(f"{title} In brief has {len(points)} points, not 2")
        for number, point in enumerate(points, start=1):
            _check_refs(f"{title} In brief point {number}", point, allowed, problems)

    takeaway = re.search(r'<ul class="takeaway">(.*?)</ul>', page, re.S)
    if gists and takeaway:
        problems.append("remove The takeaway section; each headline group has its own In brief box now")
    elif gists and gists != len(re.findall(r'<div class="cat">', page)):
        problems.append("every headline group needs an In brief box")
    elif takeaway:   # older layout
        headline_ids = set(re.findall(r'<li id="([a-z0-9-]+-\d+)">', page))
        for number, point in enumerate(re.findall(r"<li>(.*?)</li>", takeaway.group(1), re.S), start=1):
            _check_refs(f"takeaway point {number}", point, headline_ids, problems)

    if problems:
        raise SystemExit(f"{issue_name}: " + "; ".join(problems))

# ── Past issues list ──────────────────────────────────────────────────────────────────────────


def lede(page: str) -> str:
    """The issue's one-line summary (its meta description), shown in the past-issues list."""
    match = re.search(r'<meta name="description" content="([^"]*)"', page)
    return html.unescape(match.group(1)) if match else ""


def archive_entry(issue: Path, page: str) -> str:
    """One <li> in the past-issues list: the date as a link, then the lede."""
    day = date.fromisoformat(issue.stem)
    label = f"{day:%a} {day.day} {day:%b %Y}"   # "Thu 3 Dec 2026"
    return (f'<li><a href="/daily/archive/{issue.name}">{label}</a>'
            f"<span>{html.escape(lede(page))}</span></li>")


def archive_page(entries: list[str]) -> str:
    """The /daily/archive/ page, newest issue first."""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Past issues · My Morning Brief · Sandro Silva</title>
<meta name="description" content="Every issue of My Morning Brief.">
<link rel="icon" type="image/png" href="/images/favicon-s.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300;400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/daily/brief.css">
</head>
<body>
{SITEBAR}<section class="band top"><div class="wrap"><h1>Past issues</h1></div></section>
<section class="band"><div class="wrap"><ol class="archive" reversed>
{chr(10).join(reversed(entries))}
</ol></div></section>
<footer class="band foot"><div class="wrap">Personal brief, not investment advice.</div></footer>
</body>
</html>
"""

# ── Build ─────────────────────────────────────────────────────────────────────────────────────


def check_no_desk_notes(issue_name: str, page: str) -> None:
    """Stop the build if a current-layout issue still has the FX / Rates / Equities / Commodities desk notes.

    That section was dropped on 3 Dec 2026; the 2 Dec issue (older layout) keeps it in the archive.
    """
    if has_grouped_headlines(page) and 'class="desks"' in page:
        raise SystemExit(f"{issue_name}: remove the desk notes section (<div class=\"desks\">); it is no longer used")


def build_issue(issue: Path) -> str:
    """Turn one source issue into the finished page, checking it on the way."""
    page = add_publish_time(add_page_furniture(stamp_published(issue)))
    check_summary_links(issue.name, page)
    check_no_desk_notes(issue.name, page)
    return page


def main() -> None:
    issues = sorted(p for p in ISSUES.glob("*.html") if re.fullmatch(r"\d{4}-\d{2}-\d{2}", p.stem))
    if not issues:
        raise SystemExit("no issues in daily/_issues")

    # Build every issue first, so a failed check stops the build before anything is written.
    pages = {issue: build_issue(issue) for issue in issues}

    ARCHIVE.mkdir(exist_ok=True)
    for issue, page in pages.items():
        (ARCHIVE / issue.name).write_text(page, encoding="utf-8")
    (HERE / "index.html").write_text(pages[issues[-1]], encoding="utf-8")
    (ARCHIVE / "index.html").write_text(
        archive_page([archive_entry(issue, page) for issue, page in pages.items()]), encoding="utf-8")

    # Replace docs/daily/ with a fresh copy, so pages removed here also disappear from the site.
    if DOCS.exists():
        shutil.rmtree(DOCS)
    DOCS.mkdir(parents=True)
    for name in ("index.html", *ASSETS):
        shutil.copy2(HERE / name, DOCS / name)
    shutil.copytree(ARCHIVE, DOCS / "archive")

    print(f"built {len(issues)} issue(s); latest {issues[-1].stem}")


if __name__ == "__main__":
    main()
