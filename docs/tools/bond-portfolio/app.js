/* Bond portfolio builder: pricing, portfolio maths and page rendering. Bond terms live in bonds.js, daily rates in market.js. */
(() => {
const D = Object.assign(window.BOND_DATA, window.BOND_MARKET);
D.bonds.forEach(b => { b.dOas = D.dOas[b.id] || 0; b.basis = b.tsy ? D.tsyBasis : 0; });
const root = document.getElementById("bp"), $ = s => root.querySelector(s);
const SL = {frn: "Floating-rate notes", ig: "Investment-grade corporates", sov: "Sovereigns and state-backed issuers"};
const LOT = 1e5;   // board lot: positions are whole multiples of US$100,000 face
const SHORT = {frn: "Floaters", ig: "Corporates", sov: "Sovereigns"}, KEYS = ["frn", "ig", "sov"];
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ── dates ── */
const P = s => { const [y, m, d] = s.split("-").map(Number); return {y, m, d}; };
const S = o => `${o.y}-${String(o.m).padStart(2, "0")}-${String(o.d).padStart(2, "0")}`;
const eom = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const addM = (s, n, day) => { const p = P(s), k = p.y * 12 + p.m - 1 + n, y = Math.floor(k / 12), m = k % 12 + 1; return S({y, m, d: Math.min(day, eom(y, m))}); };
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const d360 = (a, b) => { const p = P(a), q = P(b), pd = Math.min(p.d, 30), qd = pd === 30 ? Math.min(q.d, 30) : q.d; return (q.y - p.y) * 360 + (q.m - p.m) * 30 + qd - pd; };
const nice = s => { const p = P(s); return `${p.d} ${MON[p.m - 1]} ${p.y}`; };
const my = s => { const p = P(s); return `${MON[p.m - 1]} ${p.y}`; };

/* ── curve ── */
const par = t => { const T = D.T, c = D.curve; if (t <= T[0]) return c[0]; for (let i = 1; i < T.length; i++) if (t <= T[i]) return c[i-1] + (c[i] - c[i-1]) * (t - T[i-1]) / (T[i] - T[i-1]); return c.at(-1); };
/* SOFR path: today's level, or today's level plus the rise/fall implied by Treasury forwards */
const fwd = t => { const a = Math.max(t, 1/12), b = a + .25; return (par(b) * b - par(a) * a) / .25; };
const sofrAt = (t, st) => D.sofr + st.shift / 100 + (st.path === "fwd" ? fwd(t) - par(1/12) : 0);

/* ── one bond ── */
function schedule(b, step) {            // every coupon date from first coupon to maturity
  const day = b.eom ? 31 : P(b.mat).d, out = [];
  for (let k = 0; ; k++) { const x = addM(b.mat, -k * step, day); if (x <= b.issued || (b.first && x < b.first)) break; out.unshift(x); }
  return out;
}
function flows(b, st) {                 // per 100 face, dates after settlement
  const step = b.sleeve === "frn" ? 3 : 6, ds = schedule(b, step), out = []; let prev = b.issued;
  ds.forEach((dt, i) => {
    let c;
    if (b.sleeve === "frn") {
      const inProgress = prev < D.settle;
      const r = (b.basis || 0) + (inProgress ? D.sofr90 : sofrAt(days(D.settle, prev) / 365.25, st));
      c = (r + b.spread) * days(prev, dt) / 360;
    } else c = i === 0 ? b.cpn * d360(prev, dt) / 360 : b.cpn / 2;
    if (dt > D.settle) out.push({date: dt, coupon: c, principal: dt === b.mat ? 100 : 0, prev});
    prev = dt;
  });
  return out;
}
const t30 = d => d360(D.settle, d) / 360;
const pv = (fl, y) => fl.reduce((a, f) => a + (f.coupon + f.principal) / (1 + y / 200) ** (2 * t30(f.date)), 0);
function irr(fl, p) { let lo = -5, hi = 40; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; pv(fl, m) > p ? lo = m : hi = m; } return (lo + hi) / 2; }
function value(b, st) {
  const fl = flows(b, st), life = days(D.settle, b.mat) / 365.25, start = fl[0].prev;
  let dirty, accrued, y, dur;
  if (b.sleeve === "frn") {
    const dm = b.issueSpread + b.dOas;  // discount margin today
    let df = 1; dirty = 0;
    fl.forEach((f, i) => { const a = i ? f.prev : D.settle; const r = (b.basis || 0) + sofrAt(Math.max(0, days(D.settle, a) / 365.25), st); df /= 1 + (r + dm) / 100 * days(a, f.date) / 360; dirty += (f.coupon + f.principal) * df; });
    accrued = (D.sofr90 + (b.basis || 0) + b.spread) * Math.max(0, days(start, D.settle)) / 360;
    y = irr(fl, dirty); dur = days(D.settle, fl[0].date) / 365.25;
  } else {
    y = par(life) + b.issueSpread + b.dOas + st.shift / 100;
    dirty = pv(fl, y); accrued = b.cpn * d360(start, D.settle) / 360;
    dur = (pv(fl, y - .01) - pv(fl, y + .01)) / (.02 * dirty) * 100;
  }
  return {b, fl, y, dirty, clean: dirty - accrued, dur, life};
}

/* ── ratings: middle of three, lower of two ── */
const SP = ["AAA","AA+","AA","AA-","A+","A","A-","BBB+","BBB","BBB-"], MD = ["Aaa","Aa1","Aa2","Aa3","A1","A2","A3","Baa1","Baa2","Baa3"];
const score = r => { const v = r.split("/").map(x => Math.max(SP.indexOf(x), MD.indexOf(x))).filter(x => x >= 0).sort((a, b) => a - b); return v.length === 2 ? v[1] : v[Math.floor(v.length / 2)]; };

/* ── state (kept in the address bar so a portfolio can be shared) ── */
const byId = Object.fromEntries(D.bonds.map(b => [b.id, b]));
const fresh = () => ({w: {frn: 30, ig: 40, sov: 30}, sel: Object.fromEntries(D.bonds.filter(b => b.def).map(b => [b.id, null])), amt: 1e7, shift: 0, path: "flat", view: "year", princ: true, sort: "new"});
let st = fresh();
function load() {
  const h = new URLSearchParams(location.hash.slice(1)); if (!h.has("b")) return;
  const w = (h.get("w") || "").split("-").map(Number); if (w.length === 3 && w.every(x => x >= 0 && x <= 100)) KEYS.forEach((k, i) => st.w[k] = w[i]);
  st.sel = {}; h.get("b").split(",").forEach(x => { const [id, v] = x.split(":"); if (byId[id]) st.sel[id] = v && isFinite(+v) && +v >= 0 && +v <= 100 ? +v : null; });
  const a = +h.get("a"); if (a >= 1000 && a <= 1e12) st.amt = a;
  const s = +h.get("s"); if (Math.abs(s) <= 200) st.shift = s; if (h.get("p") === "fwd") st.path = "fwd";
}
const save = () => { try { history.replaceState(null, "", "#" + `w=${KEYS.map(k => st.w[k]).join("-")}&b=${Object.entries(st.sel).map(([i, v]) => v == null ? i : `${i}:${v}`).join(",")}&a=${st.amt}&s=${st.shift}&p=${st.path}`); } catch (e) {} };

/* Bonds share their group's weight equally unless a weight is typed in; the rest split what is left. */
function weights() {
  const out = {};
  KEYS.forEach(k => {
    const ids = Object.keys(st.sel).filter(i => byId[i].sleeve === k), W = st.w[k]; if (!ids.length) return;
    const set = ids.filter(i => st.sel[i] != null), sum = set.reduce((a, i) => a + st.sel[i], 0), free = ids.length - set.length;
    const scale = sum > 0 && (sum > W || !free) ? W / sum : 1;
    ids.forEach(i => out[i] = st.sel[i] != null ? (sum > 0 ? st.sel[i] * scale : W / ids.length) : Math.max(0, W - sum * scale) / free);
  });
  return out;
}

function compute() {
  const w = weights(), tot = Object.values(w).reduce((a, x) => a + x, 0);
  const all = Object.fromEntries(D.bonds.map(b => [b.id, value(b, st)]));
  /* Whole lots: round every target down, then spend what is left one lot at a time on the group, then the bond, furthest below target. */
  const pos = Object.keys(w).filter(i => tot && w[i] > 0).map(i => { const v = all[i], goal = st.amt * w[i] / tot, lot = LOT * v.dirty / 100, n = Math.floor(goal / lot + 1e-9); return {...v, goal, lot, n}; });
  let cash = st.amt - pos.reduce((a, p) => a + p.n * p.lot, 0);
  const gap = p => p.goal - p.n * p.lot, ggap = k => pos.filter(p => p.b.sleeve === k).reduce((a, p) => a + gap(p), 0);
  for (;;) {
    const g = Object.fromEntries(KEYS.map(k => [k, ggap(k)])), c = pos.filter(p => p.lot <= cash && gap(p) > 0).sort((a, b) => g[b.b.sleeve] - g[a.b.sleeve] || gap(b) - gap(a))[0];
    if (!c) break; c.n++; cash -= c.lot;
  }
  const inv = st.amt - cash;
  pos.forEach(p => { p.mv = p.n * p.lot; p.face = p.n * LOT; p.w = inv > 0 ? p.mv / inv : 0; });
  const held = pos.filter(p => p.n > 0), missed = pos.filter(p => !p.n);
  const av = f => held.reduce((a, p) => a + p.w * f(p), 0), cf = [];
  held.forEach(p => p.fl.forEach(f => cf.push({date: f.date, k: p.b.sleeve, b: p.b, coupon: f.coupon * p.face / 100, principal: f.principal * p.face / 100})));
  cf.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const yr = addM(D.settle, 12, P(D.settle).d);
  return {w, tot, all, pos: held, missed, cash, inv, cf, y: av(p => p.y), dur: av(p => p.dur), life: av(p => p.life), rate: av(p => score(p.b.ratings)),
    inc12: cf.filter(f => f.date <= yr).reduce((a, f) => a + f.coupon, 0), cpn: cf.reduce((a, f) => a + f.coupon, 0), prin: cf.reduce((a, f) => a + f.principal, 0)};
}

const usd = v => "$" + Math.round(v).toLocaleString("en-US");
const short = v => v >= 1e9 ? `$${+(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${+(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${+(v / 1e3).toFixed(0)}K` : `$${Math.round(v)}`;
const label = b => b.sleeve === "frn" ? `${b.tsy ? "13-week T-bill" : "SOFR"} + ${b.spread.toFixed(2)}%` : `${+b.cpn.toFixed(3)}%`;

/* ── static frame ── */
root.innerHTML = `
<div class="bp-panel">
  <div class="bp-row">
    <label class="bp-f">Amount to invest<span class="bp-money">US$ <input id="bp-amt" type="text" inputmode="numeric" autocomplete="off"></span></label>
    ${KEYS.map(k => `<label class="bp-f"><span><i class="bp-key ${k}"></i>${SHORT[k]}</span><span><input type="number" min="0" max="100" step="5" data-w="${k}"> %</span></label>`).join("")}
    <button type="button" id="bp-reset">Reset to starting 13</button>
  </div>
  <div class="bp-row">
    <label class="bp-f bp-wide"><span>What if interest rates move? <b id="bp-shv"></b></span><input id="bp-shift" type="range" min="-200" max="200" step="25"></label>
    <label class="bp-f">Path of SOFR (sets floater coupons)<select id="bp-path"><option value="flat">Stays at today's ${D.sofr.toFixed(2)}%</option><option value="fwd">Follows the Treasury curve</option></select></label>
  </div>
</div>
<p class="bp-note">Based on market rates as of ${nice(D.asOf)}.${days(D.asOf, new Date().toISOString().slice(0, 10)) > 7 ? " <b>The daily update has stopped, so these figures are out of date.</b>" : ""}</p>
<div id="bp-kpi" class="bp-kpi" aria-live="polite"></div>
<ul id="bp-rules" class="bp-rules"></ul>
<h2 id="cash-flow">Forecast cash flow</h2>
<div class="bp-tools"><span class="bp-seg" role="group" aria-label="Period"><button type="button" data-view="year">By year</button><button type="button" data-view="month">Next 12 months</button></span>
<label><input type="checkbox" id="bp-princ"> Include principal repaid</label></div>
<div id="bp-chart" class="bp-chart"></div><p id="bp-cap" class="bp-note"></p>
<details class="bp-det"><summary>Show the numbers</summary><div class="bp-scroll" id="bp-ctab"></div></details>
<p class="bp-tools"><button type="button" id="bp-csv">Download every payment (CSV)</button></p>
<h2 id="pick">Pick your bonds</h2>
<p>Tick or untick any bond. Each group's weight is shared equally across its bonds; type a weight to override it. Amounts are then rounded to whole lots of $100,000 face value.</p>
<label class="bp-f bp-sort">Sort by<select id="bp-sort"><option value="new">Most recently issued</option><option value="yield">Highest yield</option><option value="mat">Soonest to mature</option><option value="size">Largest issue</option></select></label>
<div id="bp-pick"></div>`;

function renderPick(r) {
  const act = document.activeElement?.dataset?.id, kind = act && (document.activeElement.type === "checkbox" ? "cb" : "wt");
  const scroll = [...root.querySelectorAll("#bp-pick .bp-scroll")].map(e => e.scrollLeft);
  $("#bp-pick").innerHTML = KEYS.map(k => {
    const bs = D.bonds.filter(b => b.sleeve === k).sort((a, b) => ({new: b.issued.localeCompare(a.issued), yield: r.all[b.id].y - r.all[a.id].y, mat: a.mat.localeCompare(b.mat), size: b.size - a.size})[st.sort] || a.issuer.localeCompare(b.issuer) || a.mat.localeCompare(b.mat)), face = Object.fromEntries(r.pos.map(p => [p.b.id, p.face]));
    return `<h3><i class="bp-key ${k}"></i>${SL[k]} <small>${bs.filter(b => b.id in st.sel).length} picked of ${bs.length} · target ${+st.w[k]}%</small></h3>
<div class="bp-scroll"><table class="bp-t"><thead><tr><th><span class="bp-sr">Pick</span></th><th>Bond</th><th>Ratings<small>Moody's/S&amp;P/Fitch</small></th><th>Issued</th><th class="n">Issue size</th><th class="n">Est. price</th><th class="n">Est. yield</th><th class="n">Target %</th><th class="n">Face value</th></tr></thead><tbody>
${bs.map(b => { const v = r.all[b.id], on = b.id in st.sel; return `<tr class="${on ? "on" : ""}"><td><input type="checkbox" data-id="${b.id}" ${on ? "checked" : ""} aria-label="Include ${esc(b.issuer)} ${my(b.mat)}"></td>
<td><b>${esc(b.issuer)}</b> ${label(b)}<small>due ${nice(b.mat)} · <span class="bp-mob">${b.ratings} · issued ${nice(b.issued)} · ${short(b.size * 1e6)} · </span>${b.sleeve === "frn" ? (b.ncOk ? "not callable · " : "call terms not confirmed · ") : ""}${b.isin || "ISIN not confirmed"} · <a href="${b.src}" target="_blank" rel="noopener">source</a></small></td>
<td>${b.ratings}</td><td>${nice(b.issued)}</td><td class="n">${short(b.size * 1e6)}</td><td class="n">${v.clean.toFixed(2)}</td><td class="n">${v.y.toFixed(2)}%</td>
<td class="n">${on ? `<input type="number" min="0" max="100" step="0.5" data-id="${b.id}" value="${+(r.w[b.id] || 0).toFixed(2)}" class="${st.sel[b.id] != null ? "own" : ""}" aria-label="Weight of ${esc(b.issuer)} ${my(b.mat)}">` : ""}</td><td class="n">${on ? face[b.id] ? short(face[b.id]) : "none" : ""}</td></tr>`; }).join("")}</tbody></table></div>`; }).join("");
  root.querySelectorAll("#bp-pick .bp-scroll").forEach((e, i) => e.scrollLeft = scroll[i] || 0);
  if (act) root.querySelector(`#bp-pick input[data-id="${act}"][type=${kind === "cb" ? "checkbox" : "number"}]`)?.focus();
}

function buckets(r) {
  const s = P(D.settle), out = [];
  if (st.view === "year") { const last = r.cf.length ? P(r.cf.at(-1).date).y : s.y; for (let y = s.y; y <= last; y++) out.push({id: `${y}`, lab: `${y}`, long: `${y}`}); }
  else for (let i = 0; i <= 12; i++) { const d = addM(D.settle, i, 1); out.push({id: d.slice(0, 7), lab: MON[P(d).m - 1], long: my(d)}); }
  out.forEach(b => { b.v = {frn: 0, ig: 0, sov: 0}; b.p = 0; b.c = 0; });
  const ix = Object.fromEntries(out.map(b => [b.id, b])), n = st.view === "year" ? 4 : 7, end = addM(D.settle, 12, s.d);
  r.cf.forEach(f => { const b = ix[f.date.slice(0, n)]; if (!b || (st.view === "month" && f.date > end)) return; b.c += f.coupon; b.p += f.principal; b.v[f.k] += f.coupon + (st.princ ? f.principal : 0); });
  if (st.view === "year" && out.length && !out[0].c) out.shift();
  return out;
}
function renderChart(r) {
  const bk = buckets(r), box = $("#bp-chart"), W = Math.max(300, box.clientWidth || 700), H = 300, L = 52, B = 26, Tp = 22;
  const tot = b => KEYS.reduce((a, k) => a + b.v[k], 0), mx = Math.max(1, ...bk.map(tot));
  const raw = mx / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw) * mag, top = Math.ceil(mx / step) * step;
  const y = v => H - B - v / top * (H - B - Tp), bw = (W - L) / Math.max(1, bk.length), w = Math.min(44, bw * .66), g = [];
  for (let v = 0; v <= top + 1e-6; v += step) g.push(`<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`);
  bk.forEach((b, i) => {
    const x = L + bw * i + (bw - w) / 2, live = KEYS.filter(k => b.v[k] > 0); let acc = 0;
    live.forEach((k, j) => { const y1 = y(acc), y2 = y(acc += b.v[k]), gap = j ? 2 : 0, h = Math.max(.5, y1 - y2 - gap), rr = j === live.length - 1 ? Math.min(4, h, w / 2) : 0;
      g.push(`<path class="${k}" d="M${x},${y2 + h}V${y2 + rr}Q${x},${y2} ${x + rr},${y2}H${x + w - rr}Q${x + w},${y2} ${x + w},${y2 + rr}V${y2 + h}Z"/>`); });
    if (bw > 46 && tot(b) > 0) g.push(`<text class="val" x="${x + w / 2}" y="${y(tot(b)) - 6}" text-anchor="middle">${short(tot(b))}</text>`);
    g.push(`<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${bw < 34 && st.view === "year" ? "’" + b.lab.slice(2) : b.lab}</text><rect class="hit" data-i="${i}" x="${L + bw * i}" y="0" width="${bw}" height="${H}"/>`);
  });
  box.innerHTML = `<div class="bp-leg">${KEYS.map(k => `<span><i class="bp-key ${k}"></i>${SL[k]}</span>`).join("")}</div><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Forecast cash flow, ${st.view === "year" ? "by year" : "next 12 months"}">${g.join("")}</svg><div class="bp-tip" hidden></div>`;
  const tip = box.querySelector(".bp-tip");
  box.querySelectorAll(".hit").forEach(h => { const show = () => { const b = bk[+h.dataset.i]; tip.innerHTML = `<b>${b.long}</b>${KEYS.map(k => `<span><i class="bp-key ${k}"></i>${SHORT[k]}<em>${usd(b.v[k])}</em></span>`).join("")}<span class="sum">Coupons<em>${usd(b.c)}</em></span><span>Principal<em>${usd(b.p)}</em></span>`; tip.hidden = false; const x = L + bw * (+h.dataset.i + .5), tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - tw, x < W / 2 ? x + w / 2 + 8 : x - w / 2 - tw - 8)) + "px"; };
    h.addEventListener("pointerenter", show); h.addEventListener("click", show); h.addEventListener("pointerleave", () => tip.hidden = true); });
  $("#bp-cap").textContent = !r.pos.length ? "Pick at least one bond, with enough money for one lot, to see its cash flow." : `Held to maturity, all bonds together pay ${usd(r.cpn)} in coupons and return ${usd(r.prin)} of principal. Repaid principal is not reinvested. Floater coupons are projections; fixed coupons are contractual.`;
  const sum = k => bk.reduce((a, b) => a + b[k], 0);
  $("#bp-ctab").innerHTML = `<table class="bp-t"><thead><tr><th>${st.view === "year" ? "Year" : "Month"}</th><th class="n">Coupons</th><th class="n">Principal</th><th class="n">Total</th></tr></thead><tbody>${bk.map(b => `<tr><td>${b.long}</td><td class="n">${usd(b.c)}</td><td class="n">${usd(b.p)}</td><td class="n">${usd(b.c + b.p)}</td></tr>`).join("")}<tr class="tot"><td>Total</td><td class="n">${usd(sum("c"))}</td><td class="n">${usd(sum("p"))}</td><td class="n">${usd(sum("c") + sum("p"))}</td></tr></tbody></table>`;
}
let R;
function render(skipPick) {
  R = compute(); const n = R.pos.length, names = new Set(R.pos.map(p => p.b.issuer)).size, has = n > 0, sumW = KEYS.reduce((a, k) => a + +st.w[k], 0);
  $("#bp-kpi").innerHTML = [["Average yield", has ? R.y.toFixed(2) + "%" : "–", "weighted by market value"], ["Income, next 12 months", has ? usd(R.inc12) : "–", has ? `${(R.inc12 / R.inv * 100).toFixed(2)}% of the ${short(R.inv)} invested` : ""], ["Average duration", has ? R.dur.toFixed(1) + " yrs" : "–", has ? `a 1-point rise in rates costs about ${R.dur.toFixed(1)}%` : ""], ["Average rating", has ? SP[Math.round(R.rate)] : "–", has ? `average life ${R.life.toFixed(1)} years` : ""]]
    .map(([a, b, c]) => `<div><span>${a}</span><strong>${b}</strong><small>${c}</small></div>`).join("");
  const empty = KEYS.filter(k => +st.w[k] > 0 && !Object.keys(st.sel).some(i => byId[i].sleeve === k)), act = KEYS.map(k => Math.round(R.pos.filter(p => p.b.sleeve === k).reduce((a, p) => a + p.w, 0) * 100));
  const ok = (t, s) => `<li class="${t ? "ok" : "no"}"><b>${t ? "✓" : "✕"}</b> ${s}</li>`;
  $("#bp-rules").innerHTML = ok(n === 13 && names === 13, `${n} bond${n === 1 ? "" : "s"}, ${names} issuer${names === 1 ? "" : "s"} (target 13)`) + ok(act.every((x, i) => Math.abs(x - [30, 40, 30][i]) <= 1) && sumW === 100 && !empty.length, `${act.join(" / ")} split after rounding to lots (target 30 / 40 / 30)`) + `<li class="ok"><b>✓</b> USD, investment grade, no private placements, $100M+ issue size, issued since 22 June 2026</li>`
    + (has ? `<li class="ok"><b>✓</b> ${usd(R.cash)} left in cash after buying whole $100,000 lots</li>` : "")
    + (R.missed.length ? `<li class="no"><b>✕</b> Not enough money for one $100,000 lot of ${R.missed.map(p => esc(p.b.issuer)).join(", ")}</li>` : "")
    + (sumW !== 100 ? `<li class="no">Group weights add to ${sumW}%, so they are scaled to 100%.</li>` : "") + (empty.length ? `<li class="no">No bond picked in ${empty.map(k => SHORT[k].toLowerCase()).join(" or ")}; its weight goes to the other groups.</li>` : "");
  $("#bp-shv").textContent = st.shift ? `${st.shift > 0 ? "+" : "−"}${Math.abs(st.shift / 100).toFixed(2)} points` : "no change";
  root.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === st.view));
  if (!skipPick) renderPick(R); renderChart(R);
}
function sync() { $("#bp-amt").value = st.amt.toLocaleString("en-US"); KEYS.forEach(k => $(`[data-w=${k}]`).value = st.w[k]); $("#bp-shift").value = st.shift; $("#bp-path").value = st.path; $("#bp-princ").checked = st.princ; $("#bp-sort").value = st.sort; }
const upd = () => { save(); render(); };
root.addEventListener("input", e => { const t = e.target;
  if (t.id === "bp-amt") { const v = +t.value.replace(/\D/g, "").slice(0, 12); t.value = v ? v.toLocaleString("en-US") : ""; if (v >= 1000) { st.amt = v; upd(); } }
  else if (t.id === "bp-shift") { st.shift = +t.value; upd(); }
  else if (t.dataset.w) { st.w[t.dataset.w] = Math.min(100, Math.max(0, +t.value || 0)); upd(); } });
root.addEventListener("change", e => { const t = e.target;
  if (t.id === "bp-sort") { st.sort = t.value; renderPick(R); }
  else if (t.id === "bp-path") { st.path = t.value; upd(); } else if (t.id === "bp-princ") { st.princ = t.checked; render(true); }
  else if (t.id === "bp-amt" || t.dataset.w) sync();
  else if (t.dataset.id && t.type === "checkbox") { t.checked ? st.sel[t.dataset.id] = null : delete st.sel[t.dataset.id]; upd(); }
  else if (t.dataset.id) { st.sel[t.dataset.id] = t.value === "" ? null : Math.min(100, Math.max(0, +t.value)); upd(); } });
root.addEventListener("click", e => { const t = e.target;
  if (t.id === "bp-reset") { st = fresh(); sync(); upd(); } else if (t.dataset.view) { st.view = t.dataset.view; render(true); }
  else if (t.id === "bp-csv") { const q = s => `"${String(s).replace(/"/g, '""')}"`; const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([["Date,Issuer,ISIN,Group,Coupon USD,Principal USD", ...R.cf.map(f => [f.date, q(f.b.issuer), f.b.isin || "", q(SL[f.k]), f.coupon.toFixed(2), f.principal.toFixed(2)].join(","))].join("\n")], {type: "text/csv"})); a.download = "bond-cash-flows.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); } });
let rw = 0; new ResizeObserver(() => { const w = $("#bp-chart").clientWidth; if (w !== rw) { rw = w; renderChart(R); } }).observe($("#bp-chart"));
D.bonds.forEach(b => { const p = P(b.mat); b.eom = b.issuer === "US Treasury" && p.d === eom(p.y, p.m); });   // Treasuries maturing at month-end pay at month-end
window.BP = {compute: () => compute(), value, st: () => st};
load(); sync(); render();
})();
