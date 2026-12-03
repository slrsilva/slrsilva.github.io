// Snapshot board: the markets at the top of each issue, grouped into three columns
// (Stocks & FX · Bond yields · Commodities). Drawn from the `rows` array each issue defines inline.
//
// Each row is:  [name, value, pctChange, why, sourceUrl, sourceLabel, changeLabel?, barValue?]
//   name         "S&P 500"            a † after the name marks a single secondary source
//   value        "7,404.20"           shown as written
//   pctChange    0.81                 % change; null for yields (use changeLabel instead)
//   why          one-line explanation, shown when hovering over the row
//   sourceUrl / sourceLabel           where the figure came from, shown small under the name
//   changeLabel  "+8 bp"              optional; replaces the % text (yields, dated values)
//   barValue     0.8                  optional; sets up/down colour when pctChange is null (bp / 10)
//
// Rows are sorted into groups by name: bond yields end in a tenor ("US 10Y", "PH 2Y"), commodities are
// listed below, and everything else (indices, ETFs, currencies) goes under Stocks & FX.
(function () {
  const board = document.getElementById("board");
  if (!board || typeof rows === "undefined") return;

  const GROUPS = [
    { title: "Stocks & FX", test: () => true },   // fallback: anything not matched below
    { title: "Bond yields", test: (name) => /\b\d+[MY]\b/.test(name) },
    { title: "Commodities", test: (name) => /^(Brent|WTI|Gold|Silver|Copper|Natural gas)\b/i.test(name) },
  ];

  // Escape text before it goes into HTML.
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // "+0.81%" / "−1.03%" (a real minus sign) / "0.00%".
  const formatPct = (p) => (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p).toFixed(2) + "%";

  // Which group a market belongs to: the first specific group that matches, else Stocks & FX.
  const groupOf = (name) => GROUPS.slice(1).find((g) => g.test(name)) || GROUPS[0];

  function rowHtml([name, value, pct, why, url, source, changeLabel, barValue]) {
    const move = pct ?? barValue ?? 0;
    const dir = move >= 0 ? "u" : "d";   // u = up (green), d = down (pink)
    const change = changeLabel ?? formatPct(pct);
    const src = url ? `<a class="s" href="${esc(url)}">${esc(source)}</a>` : `<span class="s">${esc(source)}</span>`;
    return (
      `<div class="row" title="${esc(why)}">` +
      `<span class="n">${esc(name)}${src}</span>` +
      `<span class="v">${esc(value)}</span>` +
      `<span class="c ${dir}">${esc(change)}</span>` +
      `</div>`
    );
  }

  const byGroup = new Map(GROUPS.map((g) => [g, []]));
  for (const row of rows) byGroup.get(groupOf(row[0])).push(row);

  board.classList.add("grouped");
  board.innerHTML = [...byGroup]
    .filter(([, list]) => list.length)
    .map(([group, list]) => `<div class="bgroup"><h3>${esc(group.title)}</h3>${list.map(rowHtml).join("")}</div>`)
    .join("");
})();
