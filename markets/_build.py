#!/usr/bin/env python3
"""Build the Morning Markets Brief pages from markets/_issues/*.html.

Each issue is a full HTML page named YYYY-MM-DD.html. This script:
  * adds the site bar (back to sandrosilva.site, latest, past issues) to each issue,
  * writes markets/archive/YYYY-MM-DD.html for every issue,
  * writes markets/index.html as a copy of the newest issue,
  * writes markets/archive/index.html listing every issue,
  * mirrors the result into docs/markets/ so GitHub Pages serves it without a Quarto render.

Run from anywhere:  python3 markets/_build.py
"""
import html
import re
import shutil
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ISSUES = HERE / "_issues"
ARCHIVE = HERE / "archive"
DOCS = ROOT / "docs" / "markets"

SITEBAR = """<nav class="sitebar"><div class="wrap">
<a href="/">← Sandro Silva</a>
<span><a href="/markets/">Latest brief</a> · <a href="/markets/archive/">Past issues</a></span>
</div></nav>
"""


def with_sitebar(page: str) -> str:
    page = re.sub(r'<nav class="sitebar">.*?</nav>\n?', "", page, flags=re.S)
    return re.sub(r"<body[^>]*>\n?", lambda m: m.group(0) + SITEBAR, page, count=1)


def lede(page: str) -> str:
    m = re.search(r'<meta name="description" content="([^"]*)"', page)
    return html.unescape(m.group(1)) if m else ""


def main() -> None:
    issues = sorted(p for p in ISSUES.glob("*.html") if re.fullmatch(r"\d{4}-\d{2}-\d{2}", p.stem))
    if not issues:
        raise SystemExit("no issues in markets/_issues")

    ARCHIVE.mkdir(exist_ok=True)
    items = []
    for p in issues:
        page = with_sitebar(p.read_text(encoding="utf-8"))
        (ARCHIVE / p.name).write_text(page, encoding="utf-8")
        d = date.fromisoformat(p.stem)
        label = f"{d:%a} {d.day} {d:%b %Y}"
        items.append(
            f'<li><a href="/markets/archive/{p.name}">{label}</a>'
            f"<span>{html.escape(lede(page))}</span></li>"
        )

    (HERE / "index.html").write_text(
        with_sitebar(issues[-1].read_text(encoding="utf-8")), encoding="utf-8"
    )

    archive_page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Past issues · Morning Markets Brief · Sandro Silva</title>
<meta name="description" content="Every issue of the Morning Markets Brief.">
<link rel="icon" type="image/png" href="/images/favicon-s.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@300;400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/markets/brief.css">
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
    for name in ("index.html", "brief.css", "board.js"):
        shutil.copy2(HERE / name, DOCS / name)
    shutil.copytree(ARCHIVE, DOCS / "archive")
    print(f"built {len(issues)} issue(s); latest {issues[-1].stem}")


if __name__ == "__main__":
    main()
