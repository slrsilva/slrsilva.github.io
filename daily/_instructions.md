# My Morning Brief: how to write each issue

The daily scheduled task follows this file. Edit it to change what the page covers.

## Audience and voice
A two-minute morning read for an investor based in the Philippines who follows US and PH markets.
Plain, factual and short. No hype, no predictions stated as fact. Not investment advice.

## Writing voice for the In brief boxes
Write like a calm, sensible long-term investor explaining the day to a friend, in the spirit of Ben Carlson
(A Wealth of Common Sense), with a light touch. Capture the traits, never copy his wording.
- **Plain and conversational.** Short, everyday words; explain a term in a few words if a reader might not know it.
  An occasional "I" or reality check is fine, but no catchphrases, jokes or one-line zingers.
- **Concrete, never vague.** Every point names at least one real figure from that group's articles (a level, % change,
  date or amount) and says plainly what happened and why: "X happened, so Y". Banned filler: "fragile", "headwinds",
  "tailwinds", "in focus", "remains to be seen", "bunch(es) risk", "mixed picture", "all eyes on", "navigate".
- **Long-term perspective in "For investors".** Step back from the day's move: say whether it is likely noise or a slower,
  more lasting signal, and what matters for someone investing for years rather than days. Humble about the future:
  no forecasts stated as fact, no buy/sell calls.
- **No company names in "For investors".** Talk about types of stocks and sectors instead: "quality stocks", "companies
  with strong balance sheets", "cash-rich companies", "chipmakers", "Philippine property developers", "banks". Name
  specific companies only in "The news". The point is the lesson for a long-term investor, not a stock tip.
- **Length:** each point at most 3 sentences.
- **Facts from the headlines only.** No outside history, statistics or events, even well-known ones; general framing
  ("one day's move rarely means much") is fine.

Example of the voice (Markets, 10 Dec 2026):
> **The news:** Stocks made a round trip on Fed day: the S&P 500 fell 1.4% after the hike and still closed up less than a
> point at 7,258. In Manila, the PSEi rose 0.97% to its highest since 11 November as the 10-year T-bond sold at 7.642%,
> down from 8.189% in October.
>
> **For investors:** A 1.4% swing that ends flat is a good reminder that one day's move rarely means much. The slower
> signal matters more: the US yield curve is the flattest in two years, a sign traders expect higher rates to cool growth
> over time. At home, falling yields are helping stocks, though foreigners were still net sellers of ₱109 million.

Another (Business, 10 Dec 2026):
> **For investors:** This week the market paid up for buybacks and punished soft guidance, even after earnings beats.
> A Philippine developer missing a ₱3.17 billion bond payment is a reminder that a cheap stock can always get cheaper.
> Over the long run, quality stocks with strong balance sheets tend to hold up better than whatever looks cheapest.

Not like this:
- Vague: "Lower local rates are lifting Philippine stocks and bonds, but foreign selling makes the rally fragile."
- Names companies in "For investors": "Markets are rewarding cash returns and steady demand and punishing weak guidance;
  in Philippine property, Vista Land's credit stress is likely to push money toward the strongest groups such as Ayala."
  Say instead: "…in Philippine property, one developer's credit stress is likely to push money toward quality names
  with strong balance sheets."

## Do a fresh run every day
Research from scratch. Don't reuse the previous issue's stories, wording or links: every headline
and In brief point must come from that morning's research. Use the previous issue only for
its HTML structure.

## Snapshot board (the `rows` array), in this order
S&P 500, QQQ, PSEi, USD/PHP, US 2Y, US 10Y, PH 2Y, PH 10Y, Brent, WTI, Gold (11 rows). Do not include DXY.
- The board shows the markets in three columns, Stocks & FX · Bond yields · Commodities (board.js sorts them by name:
  names ending in a tenor such as "US 10Y" are yields; Brent, WTI and Gold are commodities). Keep the names in that form.
  Each row shows the name with its source in small text underneath, the value and the change; the "why" text appears
  when a reader hovers over the row. Below the board keep the note:
  `<p class="note">Hover over a market to see why it moved. † = from a single secondary source; not confirmed against official data.</p>`
- Row: `[name, value, pctChange|null, why, url, sourceLabel, changeLabel?, barValue?]`.
- Equities, FX, commodities: level and % change.
- Yields: `pctChange` is `null`; label the bp change (e.g. `"+8 bp"`) and set `barValue` = bp/10.
  If only a level is available, put its date as the label (e.g. `"24 Nov"`) and `barValue` 0.
- A one-line "why" and a link to the source of that figure.
- A figure from a single secondary source gets ` †` after its name. Never invent or estimate a number.
- **S&P 500, QQQ and PSEi:** take these from Yahoo Finance, with Bloomberg as the cross-check and fallback.
  Run `node daily/_tools/indices.js`; it prints JSON with each one's latest completed close, the previous close,
  the % change, the session date, the Yahoo Finance quote URL and the Bloomberg quote URL.
  - Primary source is Yahoo Finance: use `close` as the value (S&P 500 and PSEi to 2 decimals with thousands separators,
    QQQ as `$666.26`) and `pct` as `pctChange`. Link to the `url` field (the Yahoo Finance quote page) with source label
    "Yahoo Finance". These figures need no ` †`.
  - Cross-check each close against Bloomberg's report of that session (search Bloomberg's markets coverage for the day).
    If the two differ by more than rounding, say so in the "why".
  - If the script returns an `error` for an index, use the close and % change reported by Bloomberg instead and link to the
    Bloomberg story, or to the `bloomberg` quote URL, with source label "Bloomberg". Add ` †` if Bloomberg is the only source.
  - Make sure `date` is the session the issue covers (the date line's "covers … close"). The PSEi `date` may be a
    day different from the US indices' because Manila trades ahead of New York.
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
- **Top headlines:** 32 news articles in four groups of exactly 8, most important first within each group. Each is a distinct story
  (no near-duplicates, no story in two groups) with a bold title, one or two sentences, and 1–2 linked sources.
  - **Markets:** what moved in stocks, bonds, currencies and commodities, and why (US, Philippines, Asia, global).
  - **Economics:** data releases, central banks and policy, forecasts, growth, inflation and jobs (US, Philippines, other major economies).
  - **Politics:** government, legislation, elections, courts, regulation and geopolitics that matter for markets or the Philippines.
  - **Business:** companies: earnings, deals, launches, leadership and industry news (US, Philippines, global).
  - Include at least 2 Philippine stories in each group, and keep Markets from crowding out the others: a market move belongs in
    Markets, its political or corporate cause in Politics or Business.
  - HTML: `<h2>Top headlines</h2>` then `<div class="cats">` holding four `<div class="cat"><h3>Markets</h3><ol>…</ol></div>`
    blocks in the order Markets, Economics, Politics, Business.
    On the page these become tabs (one group shown at a time) via daily/tabs.js, which the build adds; keep each
    group's `<h3>` because it becomes the tab label.
- **In brief (replaces "The takeaway" from 10 Dec 2026):** each headline group opens with its own two-point summary, so the
  summary changes with the Markets / Economics / Politics / Business tab the reader picks. There is no separate takeaway section.
  - Exactly 2 points per group, each at most 3 sentences and written in the voice above: **The news** (a summary of that
    group's 8 articles, the most important first) and **For investors** (a long-term view of what the news means for
    markets, rates, the peso or Philippine and US investors). Each point adds analysis beyond restating a headline;
    no predictions stated as fact; not advice.
  - Use only facts, figures and quotes from that group's own 8 articles (and the snapshot board). Don't bring in a figure,
    event or source that isn't in them.
  - End each point with links to the articles it draws on, using only that group's headline ids
    (markets-1 … markets-8 in Markets, economics-1 … in Economics, and so on):
    `<span class="refs">Related: <a href="#markets-1">Markets 1</a> · <a href="#markets-6">Markets 6</a></span>`.
  - HTML: right after each group's `<h3>` and before its `<ol>`:
    `<div class="gist"><h4>In brief</h4>` `<ul><li><b>The news</b>… <span class="refs">…</span></li>`
    `<li><b>For investors</b>… <span class="refs">…</span></li></ul></div>`.
  - The build stops with an error if a group has no In brief box, a box doesn't have exactly 2 points, a point has no Related
    links or links to a headline outside its group, or the old `<ul class="takeaway">` section is still on the page.
- **Latest economic statistics:** a section placed after Top headlines and before "Upcoming economic indicators", headed exactly
  `<h2>Latest economic statistics</h2>`. It lists the most recent release of the key macroeconomic indicators, grouped by country:
  - **United States:** CPI and core CPI, PCE / core PCE, nonfarm payrolls, unemployment rate, GDP, ISM manufacturing and services,
    retail sales, JOLTS job openings, initial jobless claims, fed funds target rate.
  - **Philippines:** headline and core inflation, GDP, unemployment rate, S&P Global manufacturing PMI, BSP policy rate,
    OFW remittances, trade balance, gross international reserves.
  - **Other major economies:** China (GDP, CPI, official and Caixin PMIs), Euro area (HICP inflation, GDP, ECB deposit rate),
    Japan (CPI, BoJ policy rate), United Kingdom (CPI, BoE bank rate); add others (e.g. India, South Korea, ASEAN peers)
    only when a release that week matters for markets.
  - About 20–30 rows in total. Use the latest published figure for each (it may be weeks old); mark any indicator released since
    the previous issue with a `<span class="new">New</span>` tag after its name.
  - Columns: Indicator (with the reference period, e.g. "CPI, y/y (Oct)"), Release (the latest value, linked to its source),
    Prior (the previous period's value, revised if the source says so), and "What it means": one short sentence on what
    the reading means or could mean for markets, rates or the peso. Put the release date in the Release cell as small text.
  - Use official statistics agencies and central banks where possible (BLS, BEA, Census, Federal Reserve, ISM, PSA, BSP,
    NBS China, Eurostat, ECB, Statistics Bureau of Japan, BoJ, ONS, BoE) or Trading Economics / Reuters / Bloomberg reports of them.
    Never invent or estimate a figure; leave out an indicator you can't source and mark single-secondary-source values with †.
  - HTML: inside `<section class="band" style="padding-top:0"><div class="wrap">`, use one table in a `<div class="scroll">`
    with `class="econ"`, a `<tbody>` per country whose first row is `<tr class="grp"><th colspan="4">United States</th></tr>`,
    and rows `<tr><td>CPI, y/y (Oct)</td><td><a href="…">3.4%</a><small>13 Nov</small></td><td>3.2%</td><td>What it means…</td></tr>`.
  - On the page this table gets **United States · Philippines · Others** tabs (added by daily/tabs.js). The tabs read the
    country rows, so keep one `<tbody>` per country, and spell the first two exactly `United States` and `Philippines`;
    every other country goes under Others automatically.
- **US yield curve spreads:** a section placed after Latest economic statistics and before Upcoming economic indicators,
  headed exactly `<h2>US yield curve spreads</h2>`. It tracks seven Treasury spreads (3M–10Y, 2s10s, 2s5s, 3M–2Y, 5s30s,
  2s30s, 10s30s) against the full monitor in the post "Watching the Spreads" (/writing/2026-12-16-yield-curve-spreads/).
  - Run `node daily/_tools/spreads.js --html` and paste its output as the whole section, unchanged. It prints a
    `<section class="band" style="padding-top:0">` with a `<table class="spreads">` (level, change over 1 day, 1 month and
    1 year in bp, and a past-year sparkline per spread) and a `<p class="flag">` source note with the as-of date.
    Without `--html` it prints the same figures as JSON.
  - Source is the US Treasury daily par yield curve; if Treasury can't be reached, the script falls back to the same rates
    on FRED, which can run a day behind. The note names the source and date it used; don't change them or the numbers.
  - If the script prints an `error`, leave the section out of that issue rather than filling it from news.
  - Don't add commentary to the table. A spread that crosses zero (inverts or un-inverts) or moves 10 bp or more in a day
    may be mentioned in the Markets In brief box only if one of that group's articles reports it.
- **No desk notes:** don't add the old FX / Rates / Equities / Commodities section (`<div class="desks">`); it was removed
  on 3 Dec 2026. Market detail belongs in the snapshot board and the Markets headlines.
- **Upcoming economic indicators:** the last section, headed exactly `<h2>Upcoming economic indicators</h2>` (it replaces the
  old "What's next"). About 10–14 scheduled releases and central-bank decisions over the next ~2 weeks, in date order: all major
  US and Philippine releases, plus the most market-moving ones elsewhere (China, Euro area, Japan, UK, Australia, others as needed).
  - Columns: Date (e.g. "Fri 4 Dec"), Indicator (country flag emoji, name and reference period, e.g. "🇺🇸 Nonfarm payrolls (Nov)"),
    Prior (the latest value, matching the Latest economic statistics table), Forecast (consensus or official forecast range, linked
    to its source; "—" if none is found), and "Why it matters": one sentence on what a beat or miss could mean for markets, rates or the peso.
  - Release dates must come from official calendars or reputable economic calendars; never guess a date or a forecast.
  - HTML: inside `<section class="band" style="padding-top:0"><div class="wrap">`, a `<div class="scroll">` with
    `<table class="econ upcoming">`, and a short `<p class="flag">` note below it.
  - On the page this table also gets **United States · Philippines · Others** tabs. They sort rows by the flag at the start of
    the Indicator cell, so every row must start with its country's flag emoji (🇺🇸 for the US, 🇵🇭 for the Philippines).

## Sources
Use web search for the latest session. Prefer primary or reputable sources: AP, Reuters, Bloomberg, CNBC, WSJ, FT,
Trading Economics, Kitco, BusinessWorld, Inquirer, Philstar, GMA News, Manila Times, PSE, BSP, BAP, US Treasury, FRED.
Every figure and headline needs a working link.

## Format
- Copy the newest file in `daily/_issues/` as the template; keep its structure, classes and scripts exactly.
- Save as `daily/_issues/YYYY-MM-DD.html` (today's date, Asia/Manila).
- Update `<title>`, the meta description (= the lede), the date line ("Wed 2 Dec 2026 · covers Tue 1 Dec close"),
  the lede, every section, `rows`, and the issue number in the footer (previous + 1).
- Then run `python3 daily/_build.py`. Don't add the site bar, the disclaimer or the publish time yourself: the build
  stamps `<meta name="published">` with the current Manila time and shows "Published 6:41 am PHT" in the header date line.
  Leave the copied `<meta name="published">` tag alone; the build replaces it because its date won't match the new file.

## Skip days
If neither US nor PH markets traded in the previous session, don't publish a new issue.
