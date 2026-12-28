(() => {
  const root = document.getElementById("fr"), P = ["1 year", "3 years", "5 years", "10 years", "Since inception"], STEP = 50;
  const st = { q: "", p: 2, show: "all", src: false, sort: "name", dir: 1, n: STEP };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pct = v => v == null ? '<span class="none">–</span>' : (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
  const date = d => d ? new Date(d + "T00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
  const link = (u, t, n) => `<td class="w">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${t} for ${esc(n)}">Open</a>` : '<span class="none">–</span>'}</td>`;
  const diff = f => f[5][st.p] == null || f[6][st.p] == null ? null : +(f[5][st.p] - f[6][st.p]).toFixed(2);
  const val = { name: f => f[1].toLowerCase(), fund: f => f[5][st.p], bench: f => f[6][st.p], diff };
  root.innerHTML = `<div class="fr-bar">
<label class="fr-q">Search<input type="search" placeholder="Ticker, fund or benchmark" autocomplete="off"></label>
<label>Period<select data-k="p">${P.map((x, i) => `<option value="${i}"${i === st.p ? " selected" : ""}>${x}</option>`).join("")}</select></label>
<label>Show<select data-k="show"><option value="all">All funds</option><option value="both">With a benchmark return</option><option value="fund">Fund return only</option><option value="none">No returns</option></select></label>
<button class="fr-btn" type="button" data-b="src" aria-pressed="false">Not from a fact sheet</button>
<button class="fr-btn" type="button" data-b="all">Show all rows</button>
<div class="fr-dl"><a href="fund-returns-2026.xlsx" download>Excel file</a><a href="fund-fact-sheets-2026-part-1.zip" download>Fact sheets, part 1 (zip, 60 MB)</a><a href="fund-fact-sheets-2026-part-2.zip" download>Fact sheets, part 2 (zip, 67 MB)</a></div></div>
<p class="fr-count" aria-live="polite"></p><div class="fr-scroll"></div><button class="fr-more" type="button">Show more</button>`;
  const srcB = root.querySelector("[data-b=src]"), allB = root.querySelector("[data-b=all]");
  const box = root.querySelector(".fr-scroll"), more = root.querySelector(".fr-more"), count = root.querySelector(".fr-count");
  const kind = f => f[5].every(v => v == null) ? "none" : f[6].every(v => v == null) ? "fund" : "both";
  function draw() {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = FUNDS.filter(f => (st.show === "all" || kind(f) === st.show) && (!st.src || f[7] !== "Fact sheet") && words.every(w => (f[0] + " " + f[1] + " " + f[4]).toLowerCase().includes(w)));
    const g = val[st.sort];
    rows.sort((a, b) => { const x = g(a), y = g(b); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (x < y ? -1 : x > y ? 1 : 0) * st.dir; });
    const th = (k, t, c = "") => `<th class="${c}" aria-sort="${st.sort === k ? (st.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-s="${k}">${t}${st.sort === k ? (st.dir > 0 ? " ↑" : " ↓") : ""}</button></th>`;
    box.innerHTML = `<table><thead><tr><th>Ticker</th>${th("name", "Fund")}${th("fund", "Fund return", "n")}${th("bench", "Benchmark", "n")}${th("diff", "Difference", "n")}<th class="fr-bn">Benchmark index</th><th>As of</th><th class="fr-src">Source</th><th>Fact sheet</th><th>Fund page</th></tr></thead><tbody>${rows.slice(0, st.n).map(f => {
      const d = diff(f);
      return `<tr><td class="w">${esc(f[0])}</td><td class="fr-name">${esc(f[1])}${f[9] ? `<small>${esc(f[9])}</small>` : ""}</td><td class="n">${pct(f[5][st.p])}</td><td class="n">${pct(f[6][st.p])}</td><td class="n ${d > 0 ? "up" : d < 0 ? "down" : ""}">${d > 0 ? "+" : ""}${pct(d)}</td><td class="fr-bn">${esc(f[4])}</td><td class="w">${date(f[3])}</td><td class="fr-src w">${f[8] ? `<a href="${esc(f[8])}" target="_blank" rel="noopener">${esc(f[7])}</a>` : esc(f[7])}</td>${link(f[2], "Fact sheet", f[1])}${link(f[10], "Fund page", f[1])}</tr>`;
    }).join("")}</tbody></table>`;
    count.textContent = rows.length ? `Showing ${Math.min(st.n, rows.length)} of ${rows.length} funds` : "No funds match. Try a shorter search.";
    more.hidden = st.n >= rows.length;
    allB.textContent = st.n === Infinity ? `Show first ${STEP} rows` : "Show all rows";
  }
  root.querySelector("input").addEventListener("input", e => { st.q = e.target.value; if (st.n !== Infinity) st.n = STEP; draw(); });
  root.querySelectorAll("select").forEach(s => s.addEventListener("change", () => { st[s.dataset.k] = s.dataset.k === "p" ? +s.value : s.value; if (st.n !== Infinity) st.n = STEP; draw(); }));
  box.addEventListener("click", e => { const b = e.target.closest("[data-s]"); if (!b) return; const k = b.dataset.s; st.dir = st.sort === k ? -st.dir : k === "name" ? 1 : -1; st.sort = k; draw(); box.querySelector(`[data-s=${k}]`).focus(); });
  srcB.addEventListener("click", () => { st.src = !st.src; srcB.setAttribute("aria-pressed", st.src); if (st.n !== Infinity) st.n = STEP; draw(); });
  allB.addEventListener("click", () => { st.n = st.n === Infinity ? STEP : Infinity; draw(); });
  more.addEventListener("click", () => { st.n += STEP; draw(); });
  draw();
})();
