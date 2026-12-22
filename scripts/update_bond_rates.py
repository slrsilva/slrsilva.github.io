"""Refresh the daily rates behind writing/2026-12-22-bond-portfolio (free sources, standard library only).

Reads bonds.js, writes market.js to the page source and to its published copy in docs/.
Any missing, stale or odd-looking input stops the run and leaves the old file in place.
"""
import csv, datetime as D, io, json, pathlib, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = "writing/2026-12-22-bond-portfolio"
TENORS = ["1 Mo", "1.5 Month", "2 Mo", "3 Mo", "4 Mo", "6 Mo", "1 Yr", "2 Yr", "3 Yr", "5 Yr", "7 Yr", "10 Yr", "20 Yr", "30 Yr"]
OAS = {"AAA": "BAMLC0A1CAAA", "AA": "BAMLC0A2CAA", "A": "BAMLC0A3CA", "BBB": "BAMLC0A4CBBB"}

def get(url):
    for n in range(3):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return r.read().decode()
        except OSError as e:
            err = e; time.sleep(3 * (n + 1))
    raise SystemExit(f"Could not download {url}: {err}")

def treasury(year):
    url = f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{year}/all?type=daily_treasury_yield_curve&field_tdr_date_value={year}&_format=csv"
    rows = [r for r in csv.DictReader(io.StringIO(get(url))) if r.get("Date")]
    return {D.datetime.strptime(r["Date"], "%m/%d/%Y").date(): [float(r[t]) for t in TENORS] for r in rows if all(r.get(t) for t in TENORS)}

def fred(series, start="2026-06-01"):
    rows = list(csv.reader(io.StringIO(get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series}&cosd={start}"))))[1:]
    return {D.date.fromisoformat(r[0]): float(r[1]) for r in rows if len(r) > 1 and r[1] not in ("", ".")}

def on(series, day):                      # value on that day, or the last one before it
    return series[max(d for d in series if d <= day)]

def settle(day):                          # trade the next business day, settle the one after
    n = 0
    while n < 2:
        day += D.timedelta(1)
        n += day.weekday() < 5 and (day.month, day.day) not in ((1, 1), (7, 4), (12, 25))
    return day

def check(ok, why):
    if not ok: raise SystemExit("Stopped, nothing changed: " + why)

def load(path): return json.loads(re.search(r"= (\{.*\});", path.read_text(), re.S).group(1))

def main():
    today, src = D.date.today(), ROOT / PAGE
    bonds = load(src / "bonds.js")["bonds"]
    with ThreadPoolExecutor(6) as ex:
        curve_f = ex.submit(lambda: treasury(today.year) or treasury(today.year - 1))
        s, s90 = ex.submit(fred, "SOFR"), ex.submit(fred, "SOFR90DAYAVG")
        oas_f = {k: ex.submit(fred, v) for k, v in OAS.items()}
        curve, sofr, sofr90, oas = curve_f.result(), s.result(), s90.result(), {k: f.result() for k, f in oas_f.items()}
    day = max(curve); c = curve[day]
    check((today - day).days <= 7, f"newest Treasury curve is {day}")
    for name, x in {"SOFR": sofr, "SOFR average": sofr90, **oas}.items():
        check(x and (day - max(x)).days <= 7, f"{name} is out of date")
    now, avg = on(sofr, max(sofr)), on(sofr90, max(sofr90))
    check(all(-1 < v < 20 for v in c + [now, avg]), "a rate is outside -1% to 20%")
    check(all(0 < max(x.values()) < 10 for x in oas.values()), "a credit spread is outside 0 to 10 points")
    old_file = src / "market.js"
    if old_file.exists():
        old = load(old_file)
        check(day.isoformat() >= old["asOf"], "Treasury curve is older than the one already published")
        gap = max(abs(a - b) for a, b in zip(c, old["curve"]))
        check(gap < 1.5, f"a Treasury yield moved {gap:.2f} points since the last update")
    out = {
        "asOf": day.isoformat(), "settle": settle(day).isoformat(), "curve": c, "sofr": now, "sofr90": round(avg, 2),
        "tsyBasis": round(c[3] * 360 / 365 - now, 2),          # 13-week bill rate less SOFR
        "spreadAsOf": min(max(x) for x in oas.values()).isoformat(),
        "dOas": {b["id"]: round(on(oas[b["bucket"]], max(oas[b["bucket"]])) - on(oas[b["bucket"]], D.date.fromisoformat(b["priced"])), 2) for b in bonds if b.get("bucket")},
    }
    text = "// Written by scripts/update_bond_rates.py from US Treasury and FRED data\nwindow.BOND_MARKET = " + json.dumps(out, indent=1) + ";\n"
    for p in (src, ROOT / "docs" / PAGE): (p / "market.js").write_text(text)
    print(f"Rates as of {day}, settling {out['settle']}: 10-year {c[11]}%, SOFR {now}%")

if __name__ == "__main__": main()
