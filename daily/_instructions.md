# Daily Markets: how to write each issue

The daily scheduled task follows this file. Edit it to change what the page covers.

## Audience and voice
A two-minute morning read for an investor based in the Philippines who follows US and PH markets.
Plain, factual and short. No hype, no predictions stated as fact. Not investment advice.

## Do a fresh run every day
Research from scratch. Don't reuse the previous issue's stories, wording or links: every headline,
Bottom line point and desk note must come from that morning's research. Use the previous issue only for
its HTML structure.

## Snapshot board (the `rows` array), in this order
S&P 500, QQQ, PSEi, USD/PHP, US 2Y, US 10Y, PH 2Y, PH 10Y, Brent, WTI, Gold, DXY.
- Row: `[name, value, pctChange|null, why, url, sourceLabel, changeLabel?, barValue?]`.
- Equities, FX, commodities, DXY: level and % change.
- Yields: `pctChange` is `null`; label the bp change (e.g. `"+8 bp"`) and set `barValue` = bp/10.
  If only a level is available, put its date as the label (e.g. `"24 Nov"`) and `barValue` 0.
- A one-line "why" and a link to the source of that figure.
- A figure from a single secondary source gets ` †` after its name. Never invent or estimate a number.

## Sections
- **Top headlines:** 5 market-moving stories (US macro and Fed, tech and AI, geopolitics and energy, China or Asia, Philippines), each with 1–2 linked sources.
- **Bottom line:** 4–5 short bold-titled points: what it means and what to watch. Heading stays "Bottom line".
- **Desk notes:** FX, Rates, Equities, Commodities: 2–3 sentences each with figures and a source.
- **Yield curves: now vs a month ago:** the `curves` array. Two charts, US Treasuries and Philippine government bonds.
  Each has a `latest` series and a `prior` series (closest trading day about one month earlier), with the same tenors where possible
  (US: 1M, 3M, 6M, 1Y, 2Y, 5Y, 10Y, 30Y; PH: 3M, 6M, 1Y, 2Y, 5Y, 10Y, 20Y, 25Y).
  Sources, in order of preference: US Treasury daily par yield curve, FRED (DGS1MO…DGS30); PH BVAL reference rates (PDS),
  AsianBondsOnline, BusinessWorld's weekly yield report. Give each series its date and source link.
  If a series can't be found, leave it out and say so in that chart's `note`; never fill gaps by estimate.
- **What's next:** 5 upcoming US and PH events for the next ~7 days, with why each matters.

## Sources
Use web search for the latest session. Prefer primary or reputable sources: AP, Reuters, Bloomberg, CNBC, WSJ, FT,
Trading Economics, Kitco, BusinessWorld, Inquirer, Philstar, GMA News, Manila Times, PSE, BSP, BAP, US Treasury, FRED.
Every figure and headline needs a working link.

## Format
- Copy the newest file in `daily/_issues/` as the template; keep its structure, classes and scripts exactly.
- Save as `daily/_issues/YYYY-MM-DD.html` (today's date, Asia/Manila).
- Update `<title>`, the meta description (= the lede), the date line ("Wed 2 Dec 2026 · covers Tue 1 Dec close"),
  the lede, every section, `rows`, `curves`, and the issue number in the footer (previous + 1).
- Then run `python3 daily/_build.py`. Don't add the site bar yourself.

## Skip days
If neither US nor PH markets traded in the previous session, don't publish a new issue.
