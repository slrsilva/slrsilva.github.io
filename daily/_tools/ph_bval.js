// Prints the latest Philippine PHP BVAL reference rates (government bond yields by tenor) as JSON.
//
// Usage:  node daily/_tools/ph_bval.js
// Output: {"date":"2026-12-02","source":"PDS","url":"https://www.pds.com.ph/government-securities/",
//          "rates":{"1M":{"bval":6.1611,"chg_bp":2.7}, …, "2Y":{"bval":7.3073,"chg_bp":1.9}, …, "25Y":{…}}}
//   date    the fixing date the rates are for
//   chg_bp  change from the previous fixing, in basis points (null if unknown)
//
// Sources, tried in order:
//   1. PDS "PHP BVAL Benchmark Tenors" on pds.com.ph/government-securities/ (published around 5 pm Manila).
//      Its table shows "today" and "previous day" columns. Before 5 pm "today" is blank, so the script
//      steps back a day at a time until it finds a date with published rates.
//   2. Bureau of the Treasury homepage, "PDEx Fixed Income (FI) Market Summary – PHP BVAL Reference
//      Rates" (treasury.gov.ph). Same rates, but the BTr often posts them several days late.
//
// Both sites need a real browser (PDS draws its table with JavaScript; the BTr site has a bot check),
// so this uses headless Chromium via Playwright. The cloud environment must allow pds.com.ph,
// treasury.gov.ph, cdn.jsdelivr.net and cdnjs.cloudflare.com.

const { chromium } = require("playwright");

const PDS_URL = "https://www.pds.com.ph/government-securities/";
const BTR_URL = "https://www.treasury.gov.ph/";
const MAX_DAYS_BACK = 10;   // weekends + holidays

// ── Helpers ───────────────────────────────────────────────────────────────────────────────────

const isoDate = (d) => d.toISOString().slice(0, 10);
const dayBefore = (d) => new Date(d.getTime() - 86400000);
const bpChange = (today, prev) => (prev == null ? null : Math.round((today - prev) * 1000) / 10);

// Rows of the PDS table look like "2Y  7.3073  7.2886" (today, previous day); "-" means not published.
function parsePdsTable(text) {
  const rows = {};
  const num = (s) => (s === "-" ? null : Number(s));
  for (const [, tenor, today, prev] of text.matchAll(/^\s*(\d+[MY])\s+(-|-?\d+\.\d+)\s+(-|-?\d+\.\d+)\s*$/gm)) {
    rows[tenor] = { today: num(today), prev: num(prev) };
  }
  return rows;
}

const hasBenchmarks = (rows, column) => rows["2Y"]?.[column] != null && rows["10Y"]?.[column] != null;

// ── Source 1: PDS ─────────────────────────────────────────────────────────────────────────────

async function fromPDS(browser) {
  const page = await browser.newPage();
  await page.goto(PDS_URL, { waitUntil: "networkidle", timeout: 90000 });
  await page.getByText("PHP BVAL Benchmark Tenors", { exact: true }).first().click();
  await page.waitForTimeout(6000);

  // The table lives in its own frame, with a date picker and a "Refresh Data" button.
  const frame = page.frames().find((f) => /benchmark-tenors/.test(f.url()));
  if (!frame) throw new Error("PDS benchmark-tenors frame not found");

  const readTable = async () => parsePdsTable(await frame.evaluate(() => document.body.innerText));
  const showDate = async (day) => {
    await frame.$eval("input[type=date]", (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, isoDate(day));
    await frame.evaluate(() => {
      [...document.querySelectorAll("button")].find((b) => /Refresh Data/i.test(b.innerText))?.click();
    });
    await page.waitForTimeout(5000);
  };

  let day = new Date((await frame.$eval("input[type=date]", (input) => input.value)) + "T00:00:00Z");
  let firstTable = null;

  for (let attempt = 0; attempt < MAX_DAYS_BACK; attempt++) {
    if (attempt > 0) {
      day = dayBefore(day);
      await showDate(day);
    }
    const rows = await readTable();
    if (attempt === 0) firstTable = rows;

    if (hasBenchmarks(rows, "today")) {
      const rates = {};
      for (const [tenor, { today, prev }] of Object.entries(rows)) {
        if (today != null) rates[tenor] = { bval: today, chg_bp: bpChange(today, prev) };
      }
      return { date: isoDate(day), source: "PDS", url: PDS_URL, rates };
    }
  }

  // Stepping back never found a published "today" column: fall back to the first table's
  // "previous day" column (rates without a known date or change).
  if (firstTable && hasBenchmarks(firstTable, "prev")) {
    const rates = {};
    for (const [tenor, { prev }] of Object.entries(firstTable)) {
      if (prev != null) rates[tenor] = { bval: prev, chg_bp: null };
    }
    return { date: null, source: "PDS", url: PDS_URL, note: "previous-day column; fixing date unknown", rates };
  }
  throw new Error("no published PDS BVAL rates found");
}

// ── Source 2: Bureau of the Treasury ─────────────────────────────────────────────────────────

async function fromBTr(browser) {
  const page = await browser.newPage();
  await page.goto(BTR_URL, { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(3000);

  const text = await page.evaluate(() => document.body.innerText);
  const start = text.search(/PHP BVAL Reference Rates/i);
  if (start < 0) throw new Error("BVAL section not found on treasury.gov.ph");
  const section = text.slice(start, start + 1500);

  // "November 25, 2026" then rows like "2Y  7.187  -0.48" (rate, change in bp).
  const posted = section.match(/([A-Z][a-z]+ \d{1,2}, \d{4})/)?.[1];
  const rates = {};
  for (const [, tenor, bval, chg] of section.matchAll(/^\s*(\d+[MY])\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/gm)) {
    rates[tenor] = { bval: Number(bval), chg_bp: Number(chg) };
  }
  if (!rates["2Y"] || !rates["10Y"]) throw new Error("2Y/10Y rows not found on treasury.gov.ph");

  return { date: posted ? isoDate(new Date(posted + " UTC")) : null, source: "BTr", url: BTR_URL, rates };
}

// ── Main ──────────────────────────────────────────────────────────────────────────────────────

(async () => {
  const browser = await chromium.launch();
  try {
    let result;
    try {
      result = await fromPDS(browser);
    } catch (e) {
      console.error(`PDS failed: ${e.message}; falling back to BTr`);
      result = await fromBTr(browser);
    }
    console.log(JSON.stringify(result));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
