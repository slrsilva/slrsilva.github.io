# Morning Markets Brief: how to write each issue

The daily scheduled task follows this file. Edit it to change what the brief covers.

## Audience and voice
A two-minute morning read for an investor based in the Philippines who follows US and PH markets.
Plain, factual and short. No hype, no predictions stated as fact. Not investment advice.

## What it covers
The previous trading session's close (US close, and PH close if the PSE traded).

**Snapshot board** (the `rows` array), in this order:
S&P 500, Nasdaq Composite, MSCI ACWX (non-US stocks), PSEi, USD/PHP, US 10Y, PH 10Y BVAL, Brent, Gold.
- Equities, FX and commodities: give the level and the % change.
- Yields: `pctChange` is `null`; give the bp change as the label (for example `"+8 bp"`) and `barValue` = bp/10.
- Each row has a one-line "why" and a link to the source for that figure.
- If a figure can't be confirmed from a source published for that session, add ` †` to its name and use the latest confirmed value. Never invent a number.

**Top headlines:** 5 market-moving stories (US macro and Fed, big tech and AI, geopolitics and energy, China, Philippines), each with 1–2 linked sources.

**Bottom line:** 4–5 short bold-titled points: what it means and what to watch. (Section heading: "Bottom line".)

**Desk notes:** FX, Rates, Equities, Commodities, each 2–3 sentences with figures and a source.

**What's next:** a 5-row table of upcoming US and PH events (data releases, Fed/BSP meetings, PSE holidays) for the next ~7 days, with why each matters.

## Sources
Use web search for the latest session. Prefer primary or reputable sources: AP, Reuters, Bloomberg, CNBC, Trading Economics, Kitco,
BusinessWorld, Philippine Daily Inquirer, GMA News, Daily Tribune, PSE, BSP, BAP. Every figure and headline needs a working link.

## Format
- Copy the newest file in `markets/_issues/` as the template and keep its structure, classes and scripts exactly.
- Save as `markets/_issues/YYYY-MM-DD.html` (today's date, Asia/Manila).
- Update: `<title>`, the meta description (= the lede), the date line ("Wed 2 Dec 2026 · covers Tue 1 Dec close"),
  the lede (one or two sentences), all sections, the `rows` array, and the issue number in the footer (previous + 1).
- Don't add the site bar yourself; `markets/_build.py` adds it.

## Skip days
If neither US nor PH markets traded in the previous session (weekend, shared holiday), don't publish a new issue.
