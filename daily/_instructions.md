# My Morning Brief: how to write each issue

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
- **PH 2Y and PH 10Y:** always take these from the PHP BVAL reference rates. Run `node daily/_tools/ph_bval.js`; it prints
  JSON with the fixing date, the source, and each tenor's BVAL rate and bp change.
  - Primary source is PDS, "PHP BVAL Benchmark Tenors" on https://www.pds.com.ph/government-securities/ (published 5 pm Manila;
    the script steps back to the latest published date). Link to that URL with source label "PDS BVAL".
  - If PDS fails, the script falls back to the Bureau of the Treasury homepage table "PDEx Fixed Income (FI) Market Summary –
    PHP BVAL Reference Rates" ("source":"BTr"), which often runs several days behind. Link to https://www.treasury.gov.ph/
    with source label "BTr · PDEx BVAL".
  - Show the value to 3 decimals, label the change like `"+6.1 bp"` with `barValue` = bp/10, and put the fixing date in the
    "why" text (e.g. "BVAL reference rate, 1 Dec close."). If `chg_bp` is null, label with the date instead and `barValue` 0.
  - If the script fails entirely, say so in the "why" and use the latest reported value from news with †.
- **Top headlines:** 20 market-moving news articles, most important first, each a distinct story (no near-duplicates) with a bold title,
  one or two sentences, and 1–2 linked sources. Spread them across: US macro and the Fed, US stocks and earnings, tech and AI,
  geopolitics and energy, China and Asia, Europe and global, and the Philippines (at least 5 Philippine stories: economy, BSP, PSE, peso, companies).
- **Bottom line:** about 10 short bold-titled points: what the day's news means and what to watch. Each point adds analysis beyond
  restating a headline. Heading stays "Bottom line".
- **Desk notes:** FX, Rates, Equities, Commodities: 2–3 sentences each with figures and a source.
- **What's next:** 5 upcoming US and PH events for the next ~7 days, with why each matters.

## Sources
Use web search for the latest session. Prefer primary or reputable sources: AP, Reuters, Bloomberg, CNBC, WSJ, FT,
Trading Economics, Kitco, BusinessWorld, Inquirer, Philstar, GMA News, Manila Times, PSE, BSP, BAP, US Treasury, FRED.
Every figure and headline needs a working link.

## Format
- Copy the newest file in `daily/_issues/` as the template; keep its structure, classes and scripts exactly.
- Save as `daily/_issues/YYYY-MM-DD.html` (today's date, Asia/Manila).
- Update `<title>`, the meta description (= the lede), the date line ("Wed 2 Dec 2026 · covers Tue 1 Dec close"),
  the lede, every section, `rows`, and the issue number in the footer (previous + 1).
- Then run `python3 daily/_build.py`. Don't add the site bar yourself.

## Skip days
If neither US nor PH markets traded in the previous session, don't publish a new issue.
