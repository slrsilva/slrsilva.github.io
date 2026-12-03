// Snapshot board: draws one row per market from the `rows` array that each issue defines inline.
//
// Each row is:  [name, value, pctChange, why, sourceUrl, sourceLabel, changeLabel?, barValue?]
//   name         "S&P 500"
//   value        "7,404.20"           shown as written
//   pctChange    0.81                 % change; null for yields (use changeLabel + barValue instead)
//   why          one-line explanation
//   sourceUrl / sourceLabel           link to where the figure came from
//   changeLabel  "+8 bp"              optional; replaces the % text (yields, dated values)
//   barValue     0.8                  optional; bar length when pctChange is null (bp / 10)
//
// Bars share one scale: a move of ±MAX_MOVE % fills half the track from the centre line.
(function () {
  const board = document.getElementById("board");
  if (!board || typeof rows === "undefined") return;

  const MAX_MOVE = 5;

  // Escape text before it goes into HTML.
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // "+0.81%" / "−1.03%" (a real minus sign) / "0.00%".
  const formatPct = (p) => (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p).toFixed(2) + "%";

  board.innerHTML = rows
    .map(([name, value, pct, why, url, source, changeLabel, barValue]) => {
      const move = pct ?? barValue ?? 0;
      const dir = move >= 0 ? "u" : "d";                          // u = up (green), d = down (pink)
      const width = Math.min((Math.abs(move) / MAX_MOVE) * 50, 50); // % of the track; 50 = half
      const change = changeLabel ?? formatPct(pct);

      return (
        `<div class="row">` +
        `<span class="n">${esc(name)}</span>` +
        `<span class="v">${esc(value)}</span>` +
        `<span class="track"><span class="bar ${dir}" style="width:${width}%"></span></span>` +
        `<span class="c ${dir}">${esc(change)}</span>` +
        `<span class="why">${esc(why)} <a href="${esc(url)}">${esc(source)}</a></span>` +
        `</div>`
      );
    })
    .join("");
})();
