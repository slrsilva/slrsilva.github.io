// Saves the visible text and chart labels of fund pages: node pages.js WORK [all|"TK XX,TK2 XX"]
// Default: funds whose returns come from the fund page. Pages that refuse are listed, never worked around.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
(async () => {
  const [, , W, pick] = process.argv, D = JSON.parse(fs.readFileSync(path.join(__dirname, "data.json"))), out = path.join(W, "pages");
  fs.mkdirSync(out, { recursive: true });
  const T = D.filter(r => r.page && (pick === "all" ? !r.src : pick ? pick.split(",").includes(r.tk) : r.src === "Fund page"));
  const b = await chromium.launch(); let i = 0;
  const one = async () => { while (i < T.length) {
    const r = T[i++], c = await b.newContext({ locale: "en-US", viewport: { width: 1300, height: 1000 } }), p = await c.newPage(); let txt = "", s = "";
    await p.route("**/*", q => ["image", "media", "font"].includes(q.request().resourceType()) ? q.abort() : q.continue());
    const grab = async l => { txt += `\n@@@@ ${l}\n` + await p.evaluate(() => [...new Set([...document.querySelectorAll("svg [aria-label],[role=img][aria-label]")].map(e => e.getAttribute("aria-label")).filter(x => /\d\.\d/.test(x)))].slice(0, 60).join("\n") + "\n" + document.body.innerText); };
    try {
      s = (await p.goto(r.page, { waitUntil: "domcontentloaded", timeout: 20000 })).status(); await p.waitForTimeout(2500);
      for (let y = 0; y < 9; y++) { await p.mouse.wheel(0, 900); await p.waitForTimeout(200); } await p.waitForTimeout(2000); await grab("load");
      for (const k of ["annuali[sz]ed", "average annual", "performance"]) {
        const n = await p.evaluate(k => { let n = 0; for (const e of document.querySelectorAll("button,[role=tab],a,label,li")) if (new RegExp("^" + k + "$", "i").test((e.textContent || "").trim()) && e.offsetParent && !(e.href && !e.href.includes("#"))) { e.click(); if (++n > 2) break; } return n; }, k);
        if (n) { await p.waitForTimeout(1000); await grab(k); }
      }
    } catch (e) { s += " " + e.message.split("\n")[0].slice(0, 80); }
    fs.writeFileSync(path.join(out, r.tk.replace(/ /g, "_") + ".txt"), txt);
    console.log(`## ${r.tk} ${s} ${txt.length} chars; now ${r.d} ${JSON.stringify(r.f)} ${JSON.stringify(r.b)}`); await c.close();
  } };
  await Promise.all(Array.from({ length: 8 }, one)); await b.close();
})();
