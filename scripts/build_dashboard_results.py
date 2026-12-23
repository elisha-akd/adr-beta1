"""Build dashboard/results.js, the only data file the dashboard reads.

Also writes dashboard/nigeria-oil-gas-dashboard.html, the whole dashboard in one
file for sharing. Edit index.html, style.css and dashboard.js, not that copy.

Run from anywhere:  python3 scripts/build_dashboard_results.py
Needs only Python 3. If the source files have changed, first run
scripts/build_oil_gas_monthly.py and scripts/build_terminal_history.py.

This is the "compute" step of the prototype. A model can replace or extend it,
as long as it writes the same structure:

  months     every month in the joined table, oldest first
  sources    {id: {publisher, dataset, note}}
  series     {id: {label, unit, decimals, sources, values}}, one value per month
  notes      {month: {series id: text}}, data caveats for single months
  periods    [{months, label, compare, cards, gas_split, liquids_split, insights}],
             one per length of period (3 months, 1 year ...). Inside each, every list
             has one entry per possible end month:
    cards          [{id, title, unit, ..., by_month}]
    gas_split, liquids_split  [{period, total, parts: [{series, value, share}]}]
    terminals      [[average for each terminal]], in the order of terminals.monthly
    insights       [{oil_period, gas_period, items: [{title, detail, change, chart}]}]
  news       [{date, publisher, topic, title, url, collected}], newest first
  docs       {sources, examples, comparisons, care}: the figures on the Documentation page
  terminals  {source, monthly: {terminal: values}}, crude and condensate in kbd, one value
             per month. Terminals with no output in any month are left out

Every figure covers the whole chosen period. Up to one year is compared with the
same months a year earlier; longer periods with the equal period just before.
Averages are weighted by days in the month.
"""
import csv
import json
from calendar import month_abbr, monthrange
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TABLE = ROOT / "datasets/nigeria_oil_gas_monthly.csv"
TERMINALS = ROOT / "datasets/crude_oil/nuprc_terminals_monthly.csv"
NEWS = ROOT / "datasets/news/headlines.csv"
OUT = ROOT / "dashboard/results.js"
EARLIEST = 2  # first end month offered, so the shortest period is always complete
PERIODS = [(3, "3M", "a year before"), (12, "1Y", "the year before"),
           (24, "2Y", "the 2 years before"), (36, "3Y", "the 3 years before"),
           (None, "All", None)]
SMALL_BASE_KBD = 50  # below this, a percentage change is too large to be useful


def read(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


rows = read(TABLE)
months = [r["period"] for r in rows]
days = [monthrange(int(m[:4]), int(m[5:]))[1] for m in months]


def column(name):
    return [float(r[name]) if r[name] else None for r in rows]


def name(m):
    return f"{month_abbr[int(m[5:])]} {m[:4]}"


def window(i, w):
    """The w months ending at month i, or fewer where the data starts later."""
    return range(max(0, i - w + 1), i + 1)


def month_span(i, w):
    """The months covered, such as 'Aug–Oct 2026'."""
    a, b = months[window(i, w)[0]], months[i]
    first = month_abbr[int(a[5:])] if a[:4] == b[:4] else name(a)
    return f"{first}–{name(b)}"


# --- Series ---------------------------------------------------------------
NUPRC = "Nigerian Upstream Petroleum Regulatory Commission (NUPRC)"
OIL, GAS, JODI, CBN = "nuprc_oil", "nuprc_gas", "jodi", "cbn"
sources = {
    OIL: {"publisher": NUPRC, "dataset": "Monthly oil production by terminal", "note": "",
          "url": "https://www.nuprc.gov.ng"},
    GAS: {"publisher": NUPRC, "dataset": "Monthly gas production and use",
          "note": "Usually published later than oil", "url": "https://www.nuprc.gov.ng"},
    JODI: {"publisher": "Joint Organisations Data Initiative (JODI)",
           "dataset": "JODI-Oil World Database, crude oil",
           "note": "JODI lists its Nigerian figures for these flows as not assessed",
           "url": "https://www.jodidata.org/oil/"},
    CBN: {"publisher": "Central Bank of Nigeria", "dataset": "Crude oil prices, Bonny Light", "note": "",
          "url": "https://www.cbn.gov.ng/rates/crudeoil.html"},
}
series = {}


def add(key, label, unit, values, *used, decimals=0):
    series[key] = {"label": label, "unit": unit, "decimals": decimals,
                   "sources": list(used), "values": values}


for key, col, label in [
        ("crude", "crude_production_kbd", "Crude oil"),
        ("unblended", "unblended_condensate_kbd", "Unblended condensate"),
        ("blended", "blended_condensate_kbd", "Blended condensate")]:
    add(key, label, "kbd", column(col), OIL)
add("condensate", "Condensate", "kbd", column("condensate_production_kbd"), OIL)
add("liquids", "Total liquids", "kbd", column("total_liquids_production_kbd"), OIL)
for key, col, label in [
        ("refinery", "refinery_intake_kbd", "Refinery intake"),
        ("imports", "crude_imports_kbd", "Crude imports"),
        ("exports", "crude_exports_kbd", "Crude exports")]:
    add(key, label, "kbd", column(col), JODI)
add("price", "Bonny Light price", "US$/bbl", column("bonny_light_usd_bbl"), CBN, decimals=2)
for key, col, label in [
        ("gas", "gas_production_mmscfd", "Gas output"),
        ("nonassociated", "non_associated_gas_mmscfd", "Non-associated gas"),
        ("associated", "associated_gas_mmscfd", "Associated gas"),
        ("gas_exports", "gas_exports_mmscfd", "Gas exports"),
        ("domestic", "gas_domestic_sales_mmscfd", "Domestic sales"),
        ("field_use", "gas_field_use_mmscfd", "Field use"),
        ("flared", "gas_flared_mmscfd", "Flared"),
        ("shrinkage", "gas_shrinkage_mmscfd", "Shrinkage")]:
    add(key, label, "mmscfd", column(col), GAS)


def val(key, i):
    return series[key]["values"][i]


def month_avg(key, i, w):
    """Day-weighted average of the w months ending at month i, or None."""
    k = window(i, w)
    if i < EARLIEST or any(val(key, j) is None for j in k):
        return None
    return sum(val(key, j) * days[j] for j in k) / sum(days[j] for j in k)


n = len(months)
add("exports_3m", "3-month average", "kbd", [month_avg("exports", i, 3) for i in range(n)], JODI)
add("value", "Export value", "US$bn",
    [val("exports", i) * days[i] * val("price", i) / 1e6 for i in range(n)],
    JODI, CBN, decimals=2)
add("flared_share", "Flared share", "%",
    [None if val("gas", i) is None else 100 * val("flared", i) / val("gas", i)
     for i in range(n)], GAS, decimals=1)


# Production by terminal: crude and condensate together, which adds up to total liquids
by_terminal = {}
for r in read(TERMINALS):
    if r["period"] in months:
        by_terminal.setdefault(r["terminal"], {})[r["period"]] = float(r["total_kbd"])
# A terminal missing from an earlier year's file had not started yet
terminals = {t: [v.get(m, 0) for m in months] for t, v in sorted(by_terminal.items()) if any(v.values())}
for i, m in enumerate(months):
    if abs(sum(v[i] for v in terminals.values()) - val("liquids", i)) > 0.5:
        raise ValueError(f"{m}: terminals do not add up to total liquids. Run scripts/build_terminal_history.py")


# Cautions shown beside the figures they affect
series["value"]["caveat"] = "Export value is an estimate, not government revenue"
for k in ("exports", "refinery", "imports"):
    series[k]["caveat"] = ("Production, imports, refining, exports and stocks "
                           "don't fully balance in the source data")

# --- Notes ----------------------------------------------------------------
notes = {}


def note(i, keys, text):
    for k in keys:
        notes.setdefault(months[i], {})[k] = text


for i, r in enumerate(rows):
    if r["export_mismatch_flag"].lower() == "true":
        note(i, ["exports", "value"], "Reported figures for this month don't fully balance")
    if r["gas_provisional_flag"].lower() == "true":
        note(i, ["gas", "associated", "nonassociated", "gas_exports", "domestic",
                 "field_use", "flared", "shrinkage", "flared_share"],
             "Provisional: NUPRC may revise this month")


# --- Change on an earlier period -------------------------------------------
def change(now, then, kind):
    if now is None or then is None:
        return None
    if kind == "points":
        return {"amount": round(now - then, 2), "unit": "pp"}
    if kind == "volume" and then < SMALL_BASE_KBD:
        return {"amount": round(now - then), "unit": "kbd"}
    return {"amount": round(100 * (now / then - 1), 1), "unit": "%"}


# --- Everything that depends on the chosen period -------------------------
GAS_USES = ["gas_exports", "domestic", "field_use", "flared", "shrinkage"]


def results_for(w):
    """Cards, splits and insights for periods of w months, at every end month."""
    lag = max(12, w)  # how far back the comparison is, so the two never overlap

    def has_earlier(i):
        return i - lag - w + 1 >= 0

    def avg(key, i):
        return month_avg(key, i, w)

    def span(i):
        return month_span(i, w)

    def value_sum(i):
        return None if i < EARLIEST else sum(val("value", j) for j in window(i, w))

    def flared_share(i):
        f, g = avg("flared", i), avg("gas", i)
        return None if f is None or g is None else 100 * f / g

    def card(key, title, unit, decimals, spark, chart, fn, kind):
        out = []
        for i in range(n):
            end = i
            while end >= 0 and fn(end) is None:  # gas is published later than oil
                end -= 1
            if end < 0:
                out.append(None)
                continue
            then = fn(end - lag) if has_earlier(end) else None
            out.append({"value": round(fn(end), 4), "period": span(end),
                        "change": change(fn(end), then, kind)})
        return {"id": key, "title": title, "unit": unit, "decimals": decimals,
                "spark": spark, "chart": chart,
                "by_month": out}

    cards = [
        card("crude", "Crude production", "kbd", 0, "crude", "liquids", lambda i: avg("crude", i), "volume"),
        card("exports", "Crude exports", "kbd", 0, "exports", "earnings", lambda i: avg("exports", i), "volume"),
        card("refinery", "Refinery intake", "kbd", 0, "refinery", "refining", lambda i: avg("refinery", i), "volume"),
        card("value", "Export value", "US$bn", 2, "value", "earnings", value_sum, "ratio"),
        card("gas", "Gas output", "mmscfd", 0, "gas", "gas_sources", lambda i: avg("gas", i), "ratio"),
        card("flared_share", "Gas flared", "%", 1, "flared_share", "flaring", flared_share, "points"),
    ]

    # Splits: parts that add up to a published total

    def split(i, total, keys):
        while i >= 0 and avg(total, i) is None:
            i -= 1
        if i < 0:
            return None
        parts = {k: avg(k, i) for k in keys}
        whole = sum(parts.values())
        if abs(whole / avg(total, i) - 1) > 0.005:
            raise ValueError(f"{months[i]}: parts do not add up to {total}")
        return {"period": span(i), "total": round(avg(total, i), 4), "parts": [
            {"series": k, "value": round(v, 4), "share": round(100 * v / whole, 4)}
            for k, v in parts.items()]}

    gas_split = [split(i, "gas", GAS_USES) for i in range(n)]
    liquids_split = [split(i, "liquids", ["crude", "unblended", "blended"]) for i in range(n)]

    def terminal_split(i):
        k = window(i, w)
        return [round(sum(v[j] * days[j] for j in k) / sum(days[j] for j in k), 2) for v in terminals.values()]

    # Insights: fixed rules, no hand-written conclusions
    def insight(title, key, i, unit, detail, chart, fn=None):
        """One row: '<title> rose to <value>', with the change on the earlier period."""
        fn = fn or (lambda j: avg(key, j))
        now, then = fn(i), fn(i - lag) if has_earlier(i) else None
        ch = change(now, then, "volume" if unit == "kbd" else "ratio")
        verb = ("were" if title.endswith(("exports", "imports", "sales")) else "was") if ch is None else (
            "rose to" if ch["amount"] > 0 else "fell to" if ch["amount"] < 0 else "held at")
        amount = f"${now:.2f}bn" if unit == "US$bn" else f"{now:,.0f} {unit}"
        return {"title": f"{title} {verb} {amount}", "detail": detail, "change": ch, "chart": chart}

    # Details stay under about 38 characters, so each one fits on a single line
    def share(key, whole, i, text, d=0):
        """'37% of gas output, was 33%', where 'was' is the earlier period. {} in text is the share"""
        out = text.format(f"{100 * avg(key, i) / avg(whole, i):.{d}f}%")
        if has_earlier(i):
            out += f", was {100 * avg(key, i - lag) / avg(whole, i - lag):.{d}f}%"
        return out

    def moved(pct):
        return "unchanged" if abs(pct) < 0.05 else f"{'up' if pct > 0 else 'down'} {abs(pct):.1f}%"

    def value_detail(i):
        def volume(j):
            return sum(val("exports", k) * days[k] for k in window(j, w)) / 1e6
        price = value_sum(i) / volume(i)
        if not has_earlier(i):
            return f"Average price ${price:.2f} a barrel"
        before = value_sum(i - lag) / volume(i - lag)
        return (f"Volume {moved(100 * (avg("exports", i) / avg("exports", i - lag) - 1))}, "
                f"price {moved(100 * (price / before - 1))}")

    def refinery_detail(i):
        past = [avg("refinery", j) for j in range(w - 1, i)]  # full periods only
        if w <= 12 and len(past) >= 24 and avg("refinery", i) > max(past):
            return f"Highest average since {name(months[0])}"
        return share("refinery", "crude", i, "Equals {} of production")

    def insights(i):
        if i < EARLIEST:
            return None
        g = i
        while avg("gas", g) is None:  # gas is published later than oil
            g -= 1
        top = max((k for k in GAS_USES if k != "shrinkage"), key=lambda k: avg(k, g))
        source = max(("nonassociated", "associated"), key=lambda k: avg(k, g))
        if avg("imports", i) < 0.5:
            imports = {"title": "No crude imports reported", "chart": "refining",
                       "detail": f"Refineries took in {avg('refinery', i):,.0f} kbd",
                       "change": change(0, avg("imports", i - lag), "volume")
                       if has_earlier(i) and avg("imports", i - lag) >= 0.5 else None}
        else:
            imports = insight("Crude imports", "imports", i, "kbd",
                              share("imports", "refinery", i, "Equals {} of refinery intake"), "refining")
        return {"oil_period": span(i), "gas_period": span(g), "items": [
            insight("Export value", None, i, "US$bn", value_detail(i), "earnings", value_sum),
            insight("Crude exports", "exports", i, "kbd",
                    share("exports", "crude", i, "Equals {} of production"), "earnings"),
            insight("Refinery intake", "refinery", i, "kbd", refinery_detail(i), "refining"),
            imports,
            insight("Condensate", "condensate", i, "kbd",
                    share("condensate", "liquids", i, "{} of total liquids", 1), "liquids"),
            insight(series[top]["label"], top, g, "mmscfd",
                    share(top, "gas", g, "Largest use of gas: {}"), "gas_uses"),
            insight(series[source]["label"], source, g, "mmscfd",
                    share(source, "gas", g, "Largest source of gas: {}"), "gas_sources"),
            insight("Flaring", "flared", g, "mmscfd",
                    share("flared", "gas", g, "{} of gas output", 1), "flaring"),
        ]}

    return {"cards": cards, "gas_split": gas_split, "liquids_split": liquids_split,
            "terminals": [None if i < EARLIEST else terminal_split(i) for i in range(n)],
            "insights": [insights(i) for i in range(n)]}


periods = [{"months": w or n, "label": label, "compare": compare, **results_for(w or n)}
           for w, label, compare in PERIODS]


# --- News: a saved list, not used in any calculation ----------------------
news = sorted(read(NEWS), key=lambda r: r["date"], reverse=True)
for r in news:
    if not r["url"].startswith("https://"):
        raise ValueError(f"News link must start with https://: {r['url']}")


# --- Documentation page ---------------------------------------------------
def month_ranges(picked):
    """[0, 1, 2, 6] becomes 'Jan–Mar 2021, Jul 2021'."""
    runs = []
    for i in picked:
        if runs and i == runs[-1][-1] + 1 and months[i][:4] == months[runs[-1][0]][:4]:
            runs[-1].append(i)
        else:
            runs.append([i])
    return ", ".join(name(months[r[0]]) if len(r) == 1 else month_span(r[-1], len(r)) for r in runs)


def where(flag, wanted="true"):
    return [i for i, r in enumerate(rows) if wanted in r[flag].lower()]


def doc_sources():
    out = []
    for key, src in sources.items():
        own = [x for k, x in series.items() if x["sources"] == [key]
               and k not in ("exports_3m", "flared_share", "liquids", "condensate")]
        filled = [i for i in range(n) if own[0]["values"][i] is not None]
        out.append({"id": key, "supplies": [x["label"] for x in own], "unit": own[0]["unit"],
                    "covers": f"{name(months[filled[0]])} to {name(months[filled[-1]])}"})
    return out


def doc_examples():
    """Real figures for the latest month and three months that have gas data."""
    i = max(k for k in range(n) if val("gas", k) is not None)
    w3, total_days = window(i, 3), sum(days[k] for k in window(i, 3))
    exported = sum(val("exports", k) * days[k] for k in w3) / 1000  # million barrels
    produced = sum(val("crude", k) * days[k] for k in w3) / 1000
    worth = sum(val("value", k) for k in w3)
    month, quarter = name(months[i]), month_span(i, 3)
    return [
        {"title": "Average for a period", "when": f"Crude production, {quarter}", "terms": [
            ["Barrels produced", f"{produced:,.1f} million"], "÷", ["Days", f"{total_days}"], "=",
            ["Average", f"{month_avg('crude', i, 3):,.0f} kbd"]],
         "note": "Dividing by days, not months, means a 31-day month counts for more than a 28-day one."},
        {"title": "Export value", "when": month, "terms": [
            ["Crude exports", f"{val('exports', i):,.0f} kbd"], "×", ["Days", f"{days[i]}"], "×",
            ["Bonny Light", f"${val('price', i):.2f}"], "=", ["Export value", f"${val('value', i):.2f}bn"]],
         "note": "An estimate, not government revenue. It prices every barrel as Bonny Light, "
                 "but cargoes sell at different prices, and companies own part of the oil."},
        {"title": "Average price", "when": quarter, "terms": [
            ["Export value", f"${worth:.2f}bn"], "÷", ["Barrels exported", f"{exported:,.1f} million"], "=",
            ["Average price", f"${1000 * worth / exported:.2f}"]],
         "note": "Months with more exports count for more, so this can differ from a simple average of monthly prices."},
        {"title": "Flared share", "when": month, "terms": [
            ["Flared", f"{val('flared', i):,.0f} mmscfd"], "÷", ["Gas output", f"{val('gas', i):,.0f} mmscfd"], "=",
            ["Flared share", f"{val('flared_share', i):.1f}%"]],
         "note": "Over a longer period, total gas flared is divided by total gas output."},
    ]


def doc_comparisons():
    out = []
    for w, label, compare in PERIODS:
        w = w or n
        before = n - 1 - max(12, w)
        ok = compare and before - w + 1 >= 0
        out.append({"label": label, "shows": month_span(n - 1, w), "against": month_span(before, w) if ok else None,
                    "why": "Same months, a year before" if ok and w <= 12 else "The period just before" if ok
                    else "This is all the data" if w == n else f"Needs {2 * w} months of data; there are {n}"})
    return out


def doc_care():
    every = [
        {"issue": "Crude figures don't fully balance", "affects": "Exports, imports, refinery intake",
         "meaning": "Production plus imports should equal refining, exports and the change in stocks. "
                    "In JODI's figures the gap averages about 65 kbd."},
        {"issue": "Not assessed by JODI", "affects": "Exports, imports, refinery intake",
         "meaning": "JODI publishes these Nigerian figures without rating how reliable they are."},
        {"issue": "Figures can be revised", "affects": "All measures",
         "meaning": "Past periods show the figures as they stand now, which may differ from those first published."},
    ]
    some = [
        ("Exports don't fit", where("export_mismatch_flag"), "Exports, export value", True,
         "Reported exports are more than 150 kbd away from what production, refining and stocks suggest."),
        ("Provisional gas figures", where("gas_provisional_flag"), "All gas measures", True,
         "NUPRC may still revise these months."),
        ("Gas not published yet", where("gas_quality_flag", "not_published"), "All gas measures", False,
         "Charts leave a gap. Gas cards use the latest months available and show their dates."),
        ("Gas parts don't add up exactly", where("gas_quality_flag", "not_sum"), "Gas by source, gas by use", False,
         "The parts miss total output by about 2 mmscfd at most."),
        ("Prices worked out, not published", where("price_recovered_flag"), "Price, export value", False,
         "Calculated from the next year's price and its published yearly change. "
         "The method matched every month where both could be checked."),
    ]
    return {"every": every, "some": [
        {"issue": a, "months": month_ranges(m), "affects": b, "marked": mark, "meaning": c}
        for a, m, b, mark, c in some if m]}


docs = {"sources": doc_sources(), "examples": doc_examples(),
        "comparisons": doc_comparisons(), "care": doc_care()}


# --- Write ----------------------------------------------------------------
for s in series.values():
    s["values"] = [None if v is None else round(v, 4) for v in s["values"]]

results = {
    "engine": "Fixed rules",
    "months": months,
    "sources": sources,
    "series": series,
    "notes": notes,
    "periods": periods,
    "news": news,
    "docs": docs,
    "terminals": {"source": OIL, "monthly": terminals},
}
OUT.parent.mkdir(exist_ok=True)
OUT.write_text("window.RESULTS = " + json.dumps(results, ensure_ascii=False, separators=(",", ":"))
               + ";\n", encoding="utf-8")

# One-file copy for sharing: the page with its styles and scripts placed inside
page = (OUT.parent / "index.html").read_text(encoding="utf-8")
for tag, file, wrap in [
        ('<link rel="stylesheet" href="style.css">', "style.css", "style"),
        ('<script src="results.js"></script>', "results.js", "script"),
        ('<script src="docs.js"></script>', "docs.js", "script"),
        ('<script src="ask.js"></script>', "ask.js", "script"),
        ('<script src="dashboard.js"></script>', "dashboard.js", "script")]:
    if tag not in page:
        raise ValueError(f"index.html no longer contains {tag}")
    body = (OUT.parent / file).read_text(encoding="utf-8").replace("</script", "<\\/script")
    page = page.replace(tag, f"<{wrap}>\n{body}</{wrap}>")
SHARE = OUT.parent / "nigeria-oil-gas-dashboard.html"
SHARE.write_text(page, encoding="utf-8")

print(f"Wrote {OUT.relative_to(ROOT)}: {n} months ({months[0]} to {months[-1]}), "
      f"{len(series)} series, {len(periods)} period lengths, {len(terminals)} terminals.")
print(f"Wrote {SHARE.relative_to(ROOT)}")
