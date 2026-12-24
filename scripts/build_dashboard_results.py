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
    connections    {id: [{title, detail, periods: [before, now], values: [[before, now]]} or None]}, None
                   where the claim does not hold or there is no earlier period
  gas_years  [{year, from, to, period, total, change, against}], one per end month: gas produced
             in bcf from January to the latest month published by then, against the same
             months a year earlier. from and to are positions in months
  connections  {page: [{id, basis, doubt, rows, series}]}, what stays the same
             for each connection. Its rows are in the order of values
  alerts     [[{title, detail, urgent, chart, ...}]], one list per month, most serious first.
             Some also have action, a next step
  news       [{date, publisher, topic, title, url, collected}], newest first
  docs       {sources, examples, comparisons, care}: the figures on the Documentation page
  terminals  {source, monthly: {terminal: values}}, crude and condensate in kbd, one value
             per month. Terminals with no output in any month are left out

Every figure covers the whole chosen period, except gas_years. Up to one year is compared with the
same months a year earlier; longer periods with the equal period just before.
Averages are weighted by days in the month.
"""
import base64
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
add("gas_volume", "Gas produced", "bcf",  # billion cubic feet in the month, not a daily rate
    [None if val("gas", i) is None else val("gas", i) * days[i] / 1000 for i in range(n)], GAS, decimals=1)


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
        note(i, ["gas", "gas_volume", "associated", "nonassociated", "gas_exports", "domestic",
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


# --- Connections ----------------------------------------------------------
# Claims that join two or more measures. ADR's own analysis, not the publishers'.
# Each is tested again for every period, and left out where the figures don't support it.
CONNECTION_MONTHS = 12    # shorter periods are too noisy for these claims
MOVED = 3                 # %, the smallest change worth explaining
CLEAR_SHARE = 50          # %, how much of a change must be accounted for
FIRM = "Strong: every part comes from one set of figures that adds up"
connections = {
    "oil": [
        {"id": "refined_at_home", "series": ["crude", "refinery", "imports", "exports"],
         "basis": "Moderate: the volumes fit, but JODI does not assess the refining and export figures",
         "doubt": "Exports falling while home refining stays flat",
         "rows": [["Crude production", "kbd", 0], ["Local crude refined", "kbd", 0], ["Crude exports", "kbd", 0]]},
        {"id": "price_and_volume", "series": ["exports", "price", "value"],
         "basis": "Moderate: the split is exact, but JODI does not assess the export volumes",
         "doubt": "Cargo records showing different export volumes",
         "rows": [["Average price", "US$/bbl", 0], ["Crude exports", "kbd", 0], ["Export value", "US$bn", 1]]},
    ],
    "gas_view": [
        {"id": "export_gas", "series": ["gas", "gas_exports", "domestic", "field_use"],
         "basis": FIRM, "doubt": "NUPRC revising its provisional months",
         "rows": [["Gas output", "mmscfd", 0], ["Gas exports", "mmscfd", 0], ["Sold in Nigeria", "mmscfd", 0],
                  ["Used in the fields", "mmscfd", 0]]},
        {"id": "flaring_and_oil", "series": ["flared", "associated"],
         "basis": "Moderate: NUPRC does not say how much flared gas came from oil wells. This compares it with all gas from oil wells",
         "doubt": "Site figures showing the change came from gas fields",
         "rows": [["Gas from oil wells", "mmscfd", 0], ["Gas flared", "mmscfd", 0], ["Flared ÷ oil well gas", "%", 1]]},
    ],
}


def connections_for(w):
    lag = max(12, w)

    def figures(i):
        """Averages for the period ending at month i"""
        a = {k: month_avg(k, i, w) for k in ("crude", "refinery", "imports", "exports", "gas", "gas_exports",
                                             "domestic", "field_use", "flared", "associated")}
        a["home"] = a["refinery"] - a["imports"]
        a["value"] = sum(val("value", j) for j in window(i, w))
        a["barrels"] = sum(val("exports", j) * days[j] for j in window(i, w)) / 1e6  # billion
        a["price"] = a["value"] / a["barrels"]
        return a

    def moved(then, now, key):
        return 100 * (now[key] / then[key] - 1)

    def refined_at_home(a, b):
        fall = a["exports"] - b["exports"]
        # Extra crude refined at home, less what higher production supplied
        diverted = b["home"] - a["home"] - max(0, b["crude"] - a["crude"])
        if moved(a, b, "exports") > -MOVED or 100 * diverted / fall < CLEAR_SHARE:
            return None
        share = 100 * diverted / fall
        return ("Nigeria is exporting less crude because more is refined at home",
                f"Local refining accounts for {f'about {share:.0f}%' if share < 99.5 else 'all'} of the fall in exports",
                [(x["crude"], x["home"], x["exports"]) for x in (a, b)])

    def price_and_volume(a, b):
        # Each effect uses the average of the other measure, so the two add up exactly
        volume = (b["barrels"] - a["barrels"]) * (a["price"] + b["price"]) / 2
        price = (b["price"] - a["price"]) * (a["barrels"] + b["barrels"]) / 2
        if volume * price >= 0 or min(abs(volume), abs(price)) < MOVED / 100 * a["value"]:
            return None
        gained = b["value"] > a["value"]
        title = {(True, True): "Higher oil prices hid a fall in export volume",
                 (True, False): "Fewer barrels cost more than higher oil prices brought in",
                 (False, True): "More barrels made up for lower oil prices",
                 (False, False): "More barrels only softened the fall in oil prices"}[price > 0, gained]
        gain, loss = max(price, volume), -min(price, volume)
        up, down = ("Price", "lower volume") if price > 0 else ("Volume", "lower prices")
        return (title, f"{up} added ${gain:.1f}bn, while {down} took away ${loss:.1f}bn",
                [(x["price"], x["exports"], x["value"]) for x in (a, b)])

    def export_gas(a, b):
        extra, output = b["gas_exports"] - a["gas_exports"], b["gas"] - a["gas"]
        if moved(a, b, "gas_exports") < MOVED:
            return None
        share = 100 * max(0, output) / extra
        if share < CLEAR_SHARE:
            title = "Extra gas exports came from other uses, not from new output"
            detail = (f"New output covers only {share:.0f}% of the extra exports" if output > 0
                      else "Output fell, so all the extra exports came from other uses")
        else:
            title = "New gas output made room for more exports"
            detail = f"It covers {f'{share:.0f}%' if share < 99.5 else 'all'} of the extra exports"
        return title, detail, [(x["gas"], x["gas_exports"], x["domestic"], x["field_use"]) for x in (a, b)]

    def flaring_and_oil(a, b):
        rate = [100 * x["flared"] / x["associated"] for x in (a, b)]
        flared, supply = moved(a, b, "flared"), moved(a, b, "associated")
        if flared <= -MOVED and rate[1] >= rate[0]:
            title = "Flaring fell because oil wells gave less gas, not because more was captured"
            detail = f"Gas from oil wells fell {-supply:.0f}%, and flaring fell only {-flared:.0f}%"
        elif flared >= MOVED and supply <= 0:
            title = "Flaring rose even though oil wells gave no more gas"
            detail = "A larger share of the gas from oil wells is being burned"
        else:
            return None
        return title, detail, [(x["associated"], x["flared"], r) for x, r in zip((a, b), rate)]

    def at(rule, needs, i):
        while i >= 0 and val(needs, i) is None:  # gas is published later than oil
            i -= 1
        if w < CONNECTION_MONTHS or i - lag - w + 1 < 0:
            return None
        found = rule(figures(i - lag), figures(i))
        if not found:
            return None
        title, detail, (before, now) = found
        return {"title": title, "detail": detail, "periods": [month_span(i - lag, w), month_span(i, w)],
                "values": [[round(x, 2), round(y, 2)] for x, y in zip(before, now)]}

    rules = {"refined_at_home": (refined_at_home, "crude"), "price_and_volume": (price_and_volume, "crude"),
             "export_gas": (export_gas, "gas"), "flaring_and_oil": (flaring_and_oil, "gas")}
    return {k: [at(rule, needs, i) for i in range(n)] for k, (rule, needs) in rules.items()}


# --- Everything that depends on the chosen period -------------------------
GAS_USES = ["gas_exports", "domestic", "field_use", "flared", "shrinkage"]


def results_for(w):
    """Cards and splits for periods of w months, at every end month."""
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

    return {"cards": cards, "gas_split": gas_split, "liquids_split": liquids_split,
            "connections": connections_for(w),
            "terminals": [None if i < EARLIEST else terminal_split(i) for i in range(n)]}


periods = [{"months": w or n, "label": label, "compare": compare, **results_for(w or n)}
           for w, label, compare in PERIODS]


# --- Gas in the year so far -------------------------------------------------
def gas_year(i):
    while i >= 0 and val("gas_volume", i) is None:  # gas is published later than oil
        i -= 1
    if i < 0:
        return None
    count = int(months[i][5:])  # months since the start of the year

    def total(end):
        k = range(end - count + 1, end + 1)
        return None if k[0] < 0 or any(val("gas_volume", j) is None for j in k) else sum(val("gas_volume", j) for j in k)

    def span(end):
        return name(months[end]) if count == 1 else month_span(end, count)

    now, then = total(i), total(i - 12)
    last_year = int(months[i][:4]) - 1
    against = (str(last_year) if count == 12 else
               f"the same {'month' if count == 1 else 'months'} in {last_year}")
    if now is None:
        raise ValueError(f"{months[i][:4]}: a month of gas output is missing before {name(months[i])}")
    return {"year": months[i][:4], "from": i - count + 1, "to": i, "period": span(i), "total": round(now, 4),
            "change": change(now, then, "ratio"), "against": None if then is None else against}


gas_years = [gas_year(i) for i in range(n)]


# --- Alerts ---------------------------------------------------------------
# Fixed rules, checked for every month against the average of the 3 months before.
# Each alert says what happened and what it means. Only those with a specific question to
# ask get an action.
BIG_LOSS_BN = 0.25        # US$bn in one month: urgent at or above this
EXPORT_DROP = 10          # %
OUTPUT_DROP = 5           # %, national crude production
REFINERY_DROP = 15        # %
GAS_DROP = 10             # %, gas output and domestic sales
FLARING_RISE = 5          # %
PRICE_MOVE = 20           # %
TERMINAL_DROP = (20, 5)   # %, and kbd
IMPORTS_MIN = (50, 10)    # kbd, and % of refinery intake
BALANCE_KBD = 100         # crude stored, or missing from the reported figures, worth mentioning
STOCK_CHANGE = column("crude_stock_change_kbd")  # added to stocks; negative when drawn down


def alerts_for(i):
    found = []

    def alert(size, title, detail, chart, urgent=False, **extra):
        found.append({"size": size, "title": title, "detail": detail, "chart": chart, "urgent": urgent, **extra})

    def worth(kbd):
        """US$bn for one month of this many kbd at the Bonny Light price"""
        return kbd * days[i] * val("price", i) / 1e6

    def money(bn):
        return f"${bn:.2f}bn" if bn >= 0.995 else f"${1000 * bn:,.0f}m"

    def move(key):
        """This month, the 3 months before, and the change in %. None where data is missing"""
        now, before = val(key, i), month_avg(key, i - 1, 3)
        return (now, before, 100 * (now / before - 1)) if now is not None and before else None

    crude, exports, refinery = move("crude"), move("exports"), move("refinery")
    if crude and crude[2] <= -OUTPUT_DROP:
        lost = worth(crude[1] - crude[0])
        alert(lost, f"Crude output fell {-crude[2]:.0f}% to {crude[0]:,.0f} kbd",
              f"About {money(lost)} of oil less than at the earlier pace",
              "liquids", lost >= BIG_LOSS_BN, action="Ask NUPRC which fields are down and when they return")
    if exports and exports[2] <= -EXPORT_DROP:
        lost = worth(exports[1] - exports[0])
        stored = STOCK_CHANGE[i]
        missing = val("crude", i) + val("imports", i) - val("refinery", i) - val("exports", i) - stored
        why = (f"About {money(lost)} less in sales. {missing:,.0f} kbd unexplained" if missing >= BALANCE_KBD
               else f"About {money(lost)} less in sales. {stored:,.0f} kbd went into storage" if stored >= BALANCE_KBD
               else f"About {money(lost)} less in sales than at the earlier pace")
        alert(lost, f"Crude exports fell {-exports[2]:.0f}% to {exports[0]:,.0f} kbd", why,
              "earnings", lost >= BIG_LOSS_BN, action="Ask NNPC for delayed cargoes and stock levels")
    if refinery and refinery[1] >= SMALL_BASE_KBD and refinery[2] <= -REFINERY_DROP:
        alert(worth(refinery[1] - refinery[0]), f"Refinery intake fell {-refinery[2]:.0f}% to {refinery[0]:,.0f} kbd",
              "Less fuel made at home can mean more fuel imports",
              "refining")
    imports = val("imports", i)
    if imports >= IMPORTS_MIN[0] and 100 * imports / val("refinery", i) >= IMPORTS_MIN[1] and val("exports", i) > imports:
        alert(worth(imports), f"Refineries imported {imports:,.0f} kbd of crude",
              f"{100 * imports / val('refinery', i):.0f}% of what they used, costing about {money(worth(imports))}",
              "refining")

    for t, v in terminals.items():
        label = t.split(" (")[0].split(" / ")[0]
        active = [j for j in range(max(0, i - 12), i) if v[j] > 0]
        if v[i] == 0 and active and sum(v[j] for j in active[-3:]) / len(active[-3:]) >= 1:
            before = sum(v[j] for j in active[-3:]) / len(active[-3:])
            alert(worth(before), f"{label}: no output since {name(months[active[-1]])}",
                  f"It produced about {before:,.0f} kbd before it stopped",
                  "terminals", before >= 2 * TERMINAL_DROP[1], action="Get the cause and a restart date from the operator")
        elif i >= 3 and v[i] > 0:
            k = window(i - 1, 3)
            before = sum(v[j] * days[j] for j in k) / sum(days[j] for j in k)
            lost, pct = before - v[i], 100 * (1 - v[i] / before) if before else 0
            if pct >= TERMINAL_DROP[0] and lost >= TERMINAL_DROP[1]:
                ask = {"action": "Ask the operator for a repair date"} if pct >= 50 else {}
                alert(worth(lost), f"{label} output fell {pct:.0f}% to {v[i]:,.0f} kbd",
                      f"{lost:,.0f} kbd lost, worth about {money(worth(lost))}",
                      "terminals", pct >= 50, **ask)

    price = move("price")
    if price and abs(price[2]) >= PRICE_MOVE:
        up = price[2] > 0
        alert(0.2, f"Oil price {'up' if up else 'down'} {abs(price[2]):.0f}% to ${price[0]:.0f} a barrel",
              "Lifts export income and fuel costs" if up else "Export income falls unless volumes rise",
              "earnings", not up,
              **({} if up else {"action": "Recheck the budget's oil price"}))

    flared, gas, domestic = move("flared"), move("gas"), move("domestic")
    if flared and flared[2] >= FLARING_RISE:
        alert(0.1, f"Gas flaring rose {flared[2]:.0f}% to {flared[0]:,.0f} mmscfd",
              f"{val('flared_share', i):.1f}% of all gas produced was burned off",
              "flaring")
    if gas and gas[2] <= -GAS_DROP:
        alert(0.15, f"Gas output fell {-gas[2]:.0f}% to {gas[0]:,.0f} mmscfd", "Exports and power supply both need it",
              "gas_sources")
    if domestic and domestic[2] <= -GAS_DROP:
        alert(0.18, f"Gas sold in Nigeria fell {-domestic[2]:.0f}%", "Power stations and factories may run short",
              "gas_uses", action="Check supply to power stations with the grid operator")
    if val("gas", i) is None:
        last = max(j for j in range(i) if val("gas", j) is not None)
        alert(0.01, f"No gas figures since {name(months[last])}", "Flaring and gas supply can't be checked yet", "gas_uses")

    found.sort(key=lambda a: (not a["urgent"], -a["size"]))
    return [{k: v for k, v in a.items() if k != "size"} for a in found]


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
               and k not in ("exports_3m", "flared_share", "gas_volume", "liquids", "condensate")]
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
    "gas_years": gas_years,
    "connections": connections,
    "alerts": [alerts_for(i) for i in range(n)],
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
        ('<script src="search.js"></script>', "search.js", "script"),
        ('<script src="dashboard.js"></script>', "dashboard.js", "script")]:
    if tag not in page:
        raise ValueError(f"index.html no longer contains {tag}")
    body = (OUT.parent / file).read_text(encoding="utf-8").replace("</script", "<\\/script")
    page = page.replace(tag, f"<{wrap}>\n{body}</{wrap}>")
logo = "assets/euporia-logo.png"
if f'src="{logo}"' not in page:
    raise ValueError(f"index.html no longer contains {logo}")
page = page.replace(f'src="{logo}"', "src=\"data:image/png;base64,"
                    + base64.b64encode((OUT.parent / logo).read_bytes()).decode() + '"')
SHARE = OUT.parent / "nigeria-oil-gas-dashboard.html"
SHARE.write_text(page, encoding="utf-8")

print(f"Wrote {OUT.relative_to(ROOT)}: {n} months ({months[0]} to {months[-1]}), "
      f"{len(series)} series, {len(periods)} period lengths, {len(terminals)} terminals.")
print(f"Wrote {SHARE.relative_to(ROOT)}")
