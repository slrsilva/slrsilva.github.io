// Browser test of the built page: node check.js http://localhost:PORT/tools/fund-returns/index.html [screenshot folder]
const { chromium } = require("playwright"), fs = require("fs"); let fail = 0; const as = (c, m) => { console.log(c ? "ok  " : "FAIL", m); if (!c) fail = 1; };
(async () => {
  const [, , U, S] = process.argv, b = await chromium.launch(), er = [], p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  p.on("pageerror", e => er.push(e.message)); await p.goto(U); await p.waitForSelector("#fr tbody tr");
  const F = await p.evaluate(() => FUNDS), M = await p.evaluate(() => FUNDS_META), rows = () => p.$$eval("#fr tbody tr", r => r.length), N = f => F.filter(f).length, all = F.length;
  const day = new Date(M.updated + "T00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  as((await p.innerText(".fr-upd")) === "Updated as of " + day, "updated as of " + day);
  as(await p.inputValue("[data-k=p]") === "2", "opens on 5 years");
  const q = F.find(f => f[5][2] != null); await p.fill("#fr input", q[0]); as((await p.innerText("#fr tbody")).includes(Math.abs(q[5][2]).toFixed(2)), "5-year figure shown for " + q[0]); await p.fill("#fr input", "");
  const y = async s => (await p.locator(s).boundingBox()); const sb = await y("#fr input"), hb = await y("[data-b=has]"), nb = await y("[data-b=not]"), ab = await y("[data-b=all]");
  as([hb, nb, ab].every(z => z.y >= sb.y + sb.height), "buttons sit below the search");
  as(await rows() === 50, "first 50 rows"); await p.click("[data-b=all]"); as(await rows() === all, "show all rows: " + all); as(await p.isHidden(".fr-more"), "show more hidden");
  const has = f => f[7] !== "", not = f => f[7] !== "Fact sheet";
  await p.click("[data-b=has]"); as(await rows() === N(has), "from a fact sheet or fund page: " + N(has)); await p.click("[data-b=not]"); as(await rows() === N(f => has(f) && not(f)), "both buttons: " + N(f => has(f) && not(f)));
  await p.click("[data-b=has]"); as(await rows() === N(not), "not from a fact sheet: " + N(not)); await p.click("[data-b=not]"); as(await rows() === all, "filters off"); await p.click("[data-b=all]"); as(await rows() === 50, "back to 50");
  await p.click(".fr-more"); as(await rows() === 100, "show more"); await p.fill("#fr input", "zzzz"); as(/No funds match/.test(await p.innerText(".fr-count")), "empty search"); await p.fill("#fr input", "");
  await p.click("[data-s=diff]"); as(await rows() === 50, "sort");
  as(F.every(f => ["Fact sheet", "Fund page", ""].includes(f[7])), "only issuer sources"); as(await p.$$eval(".navbar a", a => a.some(x => x.textContent.trim() === "Funds Screener Tool")), "in the menu");
  for (const a of await p.$$(".fr-dl a")) { const [d] = await Promise.all([p.waitForEvent("download"), a.click()]); as(fs.statSync(await d.path()).size > 1e5, "download " + d.suggestedFilename()); }
  const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true })).newPage(); await m.goto(U); await m.waitForSelector("#fr tbody tr"); as(await m.evaluate(() => document.documentElement.scrollWidth) === 390, "fits a phone");
  if (S) { await m.screenshot({ path: S + "/funds-phone.png" }); const d = await (await b.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 })).newPage(); await d.goto(U); await d.waitForSelector("#fr tbody tr"); await d.screenshot({ path: S + "/funds-desktop.png" }); }
  as(!er.length, "no script errors " + er); await b.close(); process.exit(fail);
})();
