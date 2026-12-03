#!/usr/bin/env python3
"""Build the My Morning Brief pages from daily/_issues/*.html.

Each issue is a full HTML page named YYYY-MM-DD.html. This script:
  * adds the site bar (back to sandrosilva.site, latest, past issues), the disclaimer and the headline tabs script,
  * writes daily/archive/YYYY-MM-DD.html for every issue,
  * records each issue's publish time (Manila) and shows it in the header date line,
  * writes daily/index.html as a copy of the newest issue,
  * writes daily/archive/index.html listing every issue,
  * mirrors the result into docs/daily/ so GitHub Pages serves it without a Quarto render.

Run from anywhere:  python3 daily/_build.py
"""
import html
import re
import shutil
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ISSUES = HERE / "_issues"
ARCHIVE = HERE / "archive"
DOCS = ROOT / "docs" / "daily"

SITEBAR = """<nav class="sitebar"><div class="wrap">
<a href="/">← Sandro Silva</a>
<span><a href="/daily/">Latest</a> · <a href="/daily/archive/">Past issues</a></span>
</div></nav>
<aside class="disclaimer"><div class="wrap">Researched and written by Claude each weekday morning, as an experiment in what AI can do. Figures come from the linked sources and may contain errors. <b>This is not financial advice. It's for educational purposes only.</b></div></aside>
"""


TABS_JS = '<script src="/daily/tabs.js"></script>\n'


def with_sitebar(page: str) -> str:
    page = re.sub(r'<nav class="sitebar">.*?</nav>\n?', "", page, flags=re.S)
    page = re.sub(r'<aside class="disclaimer">.*?</aside>\n?', "", page, flags=re.S)
    page = re.sub(r"<body[^>]*>\n?", lambda m: m.group(0) + SITEBAR, page, count=1)
    # Headline tabs: added here so every issue gets them without the issue file asking for it.
    if 'class="cats"' in page and "/daily/tabs.js" not in page:
        page = page.replace("</body>", TABS_JS + "</body>", 1)
    return with_headline_ids(page)


def with_headline_ids(page: str) -> str:
    """Give each Top headlines article an id like "markets-3" so takeaway points can link to it."""
    if 'class="cats"' not in page:
        return page

    def group(m):
        name = re.sub(r"[^a-z0-9]+", "-", m.group(2).strip().lower())
        n = 0

        def item(li):
            nonlocal n
            n += 1
            return f'<li id="{name}-{n}">'

        return m.group(1) + re.sub(r'<li(?: id="[^"]*")?>', item, m.group(3)) + m.group(4)

    return re.sub(r'(<div class="cat"><h3>([^<]+)</h3>\s*<ol>)(.*?)(</ol>)', group, page, flags=re.S)


def check_takeaway_links(name: str, page: str) -> None:
    """Every takeaway point must link to at least one of that day's headlines, and every link must exist."""
    if 'class="cats"' not in page or 'class="takeaway"' not in page:
        return
    ids = set(re.findall(r'<li id="([a-z0-9-]+-\d+)">', page))
    ul = re.search(r'<ul class="takeaway">(.*?)</ul>', page, re.S).group(1)
    problems = []
    for i, li in enumerate(re.findall(r"<li>(.*?)</li>", ul, re.S), 1):
        links = re.findall(r'<span class="refs">.*?</span>', li, re.S)
        targets = re.findall(r'href="#([^"]+)"', links[0]) if links else []
        if not targets:
            problems.append(f"takeaway point {i} has no Related links to the day's headlines")
        for t in targets:
            if t not in ids:
                problems.append(f"takeaway point {i} links to #{t}, which is not a headline in this issue")
    if problems:
        raise SystemExit(f"{name}: " + "; ".join(problems))


MANILA = timezone(timedelta(hours=8))
PUB_META = re.compile(r'<meta name="published" content="([^"]*)">\n?')


def stamp_published(p: Path) -> str:
    """Make sure the issue source records when it was published, and return its source.

    The time lives in <meta name="published" content="2026-12-03T09:23:00+08:00"> inside
    daily/_issues/YYYY-MM-DD.html, so rebuilding never changes it. A new issue copied from the
    previous one carries that issue's stamp; when the stamp's date doesn't match the file's
    date (or there is none), it is replaced with the current Manila time.
    """
    src = p.read_text(encoding="utf-8")
    m = PUB_META.search(src)
    if m:
        try:
            if datetime.fromisoformat(m.group(1)).astimezone(MANILA).date().isoformat() == p.stem:
                return src
        except ValueError:
            pass
        src = PUB_META.sub("", src)
    now = datetime.now(MANILA).replace(second=0, microsecond=0).isoformat()
    src = src.replace("</title>\n", f'</title>\n<meta name="published" content="{now}">\n', 1)
    p.write_text(src, encoding="utf-8")
    return src


def with_published(page: str) -> str:
    """Append "Published 9:23 am PHT" to the header date line."""
    m = PUB_META.search(page)
    if not m:
        return page
    t = datetime.fromisoformat(m.group(1)).astimezone(MANILA)
    label = f"{t.hour % 12 or 12}:{t:%M} {'am' if t.hour < 12 else 'pm'} PHT"
    tag = f' · <span class="pub">Published <time datetime="{m.group(1)}">{label}</time></span>'
    page = re.sub(r' · <span class="pub">.*?</span>', "", page)
    return re.sub(r'(<div class="date">.*?)(</div>)', lambda d: d.group(1) + tag + d.group(2), page, count=1)


def lede(page: str) -> str:
    m = re.search(r'<meta name="description" content="([^"]*)"', page)
    return html.unescape(m.group(1)) if m else ""


def main() -> None:
    issues = sorted(p for p in ISSUES.glob("*.html") if re.fullmatch(r"\d{4}-\d{2}-\d{2}", p.stem))
    if not issues:
        raise SystemExit("no issues in daily/_issues")

    ARCHIVE.mkdir(exist_ok=True)
    items = []
    for p in issues:
        page = with_published(with_sitebar(stamp_published(p)))
        check_takeaway_links(p.name, page)
        (ARCHIVE / p.name).write_text(page, encoding="utf-8")
        d = date.fromisoformat(p.stem)
        label = f"{d:%a} {d.day} {d:%b %Y}"
        items.append(
            f'<li><a href="/daily/archive/{p.name}">{label}</a>'
            f"<span>{html.escape(lede(page))}</span></li>"
        )

    (HERE / "index.html").write_text(
        with_published(with_sitebar(issues[-1].read_text(encoding="utf-8"))), encoding="utf-8"
    )

    archive_page = f"""<!doctype html>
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
{chr(10).join(reversed(items))}
</ol></div></section>
<footer class="band foot"><div class="wrap">Personal brief, not investment advice.</div></footer>
</body>
</html>
"""
    (ARCHIVE / "index.html").write_text(archive_page, encoding="utf-8")

    # Mirror into the published folder.
    if DOCS.exists():
        shutil.rmtree(DOCS)
    DOCS.mkdir(parents=True)
    for name in ("index.html", "brief.css", "board.js", "tabs.js"):
        shutil.copy2(HERE / name, DOCS / name)
    shutil.copytree(ARCHIVE, DOCS / "archive")
    print(f"built {len(issues)} issue(s); latest {issues[-1].stem}")


if __name__ == "__main__":
    main()
