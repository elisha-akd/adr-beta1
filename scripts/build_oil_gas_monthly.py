"""Build datasets/nigeria_oil_gas_monthly.csv from the source files.

Run from anywhere:  python3 scripts/build_oil_gas_monthly.py
Needs only Python 3. Column choices are explained in
docs/ADR demo1 dataset outline.docx.

The table runs to the latest month covered by oil, price and JODI. Gas is
published later, so its columns are blank after the last month in the gas file.
"""
import csv
from calendar import monthrange
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "datasets"
OUT = DATA / "nigeria_oil_gas_monthly.csv"
START = "2021-01"
MISMATCH_LIMIT_KBD = 150


def read(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def by_period(rows, source):
    out = {}
    for r in rows:
        key = r["period"][:7]
        if key in out:
            raise ValueError(f"{source}: {key} appears twice")
        out[key] = r
    return out


def shift(period, months):
    n = int(period[:4]) * 12 + int(period[5:7]) - 1 + months
    return f"{n // 12}-{n % 12 + 1:02d}"


def days(period):
    return monthrange(int(period[:4]), int(period[5:7]))[1]


# --- Load ---------------------------------------------------------------
oil = by_period(read(DATA / "crude_oil/dataminal/nigeria_oil_monthly.csv"), "oil")
gas = by_period(read(DATA / "natural_gas/nigeria-gas-production-monthly.csv"), "gas")
price_rows = by_period(
    read(DATA / "crude_oil/dataminal/bonny-light-crude-oil-price-monthly.csv"), "price")

# JODI: {(unit, flow): {period: value}}, crude oil only
jodi = {}
for path in sorted((DATA / "crude_oil/JODI").glob("nigeria_jodi_primary_*.csv")):
    for r in read(path):
        if r["REF_AREA"] != "NG" or r["ENERGY_PRODUCT"] != "CRUDEOIL":
            continue
        try:
            value = float(r["OBS_VALUE"])
        except ValueError:  # "-", "x" and ".." mean no usable number
            continue
        series = jodi.setdefault((r["UNIT_MEASURE"], r["FLOW_BREAKDOWN"]), {})
        if r["TIME_PERIOD"] in series:
            raise ValueError(f"JODI: {r['TIME_PERIOD']} appears twice")
        series[r["TIME_PERIOD"]] = value

exports = jodi["KBD", "TOTEXPSB"]
refinery = jodi["KBD", "REFINOBS"]
imports = jodi["KBD", "TOTIMPSB"]

# --- Price: published, or recovered from the year-on-year change --------
price = {p: float(r["bonny_light_usd_per_barrel"]) for p, r in price_rows.items()}
recovered = {}
for p, r in price_rows.items():
    earlier = shift(p, -12)
    if earlier not in price and r["price_yoy_pct"]:
        recovered[earlier] = round(price[p] / (1 + float(r["price_yoy_pct"]) / 100), 2)


# --- Export check -------------------------------------------------------
def stock_change(p):
    """Barrels a day (thousands) added to crude stocks in the month. Negative means drawn down."""
    return (jodi["KBBL", "CLOSTLV"][p] - jodi["KBBL", "CLOSTLV"][shift(p, -1)]) / days(p)


def export_mismatch(p):
    """Barrels a day (thousands) that JODI's own figures leave unexplained."""
    v = {f: jodi["KBBL", f][p]
         for f in ("INDPROD", "TOTIMPSB", "REFINOBS", "TOTEXPSB")}
    return (v["INDPROD"] + v["TOTIMPSB"] - v["REFINOBS"] - v["TOTEXPSB"]) / days(p) - stock_change(p)


# --- Join ---------------------------------------------------------------
end = min(max(oil), max(price), max(exports), max(refinery), max(imports))
last_gas = max(gas)
periods = [START]
while periods[-1] < end:
    periods.append(shift(periods[-1], 1))


def flag(x):
    return "true" if x else "false"


table = []
for p in periods:
    # A gap in any source stops the build with a KeyError. The only blanks
    # allowed are gas months later than the end of the gas file.
    o = oil[p]
    g = gas[p] if p <= last_gas else None

    def kbd(col):
        return round(float(o[col]) / 1000, 3)

    def mmscfd(col):
        return round(float(g[col]) / days(p), 3) if g else ""

    table.append({
        "period": p,
        "crude_production_kbd": kbd("crude_oil_bopd"),
        "blended_condensate_kbd": kbd("blended_condensate_bopd"),
        "unblended_condensate_kbd": kbd("unblended_condensate_bopd"),
        "condensate_production_kbd": kbd("condensate_bopd"),
        "total_liquids_production_kbd": kbd("total_bopd"),
        "terminals_producing": int(o["terminals_producing"]),
        "bonny_light_usd_bbl": price[p] if p in price else recovered[p],
        "crude_exports_kbd": exports[p],
        "crude_exports_3m_avg_kbd": round(
            sum(exports[shift(p, -i)] for i in range(3)) / 3, 1),
        "refinery_intake_kbd": refinery[p],
        "crude_imports_kbd": imports[p],
        "crude_stock_change_kbd": round(stock_change(p), 1),
        "gas_production_mmscfd": (
            round(float(g["production_mmscf_per_day"]), 3) if g else ""),
        "associated_gas_mmscfd": mmscfd("associated_gas_mmscf"),
        "non_associated_gas_mmscfd": mmscfd("non_associated_gas_mmscf"),
        "gas_field_use_mmscfd": mmscfd("field_use_mmscf"),
        "gas_domestic_sales_mmscfd": mmscfd("domestic_sales_mmscf"),
        "gas_exports_mmscfd": mmscfd("export_sales_mmscf"),
        "gas_flared_mmscfd": mmscfd("total_flared_mmscf"),
        "gas_shrinkage_mmscfd": mmscfd("shrinkage_mmscf"),
        "price_recovered_flag": flag(p not in price),
        "export_mismatch_flag": flag(abs(export_mismatch(p)) > MISMATCH_LIMIT_KBD),
        "gas_provisional_flag": g["is_provisional"] if g else "",
        "gas_quality_flag": g["quality_flag"] if g else "not_published",
    })

with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(table[0]), lineterminator="\n")
    w.writeheader()
    w.writerows(table)

print(f"Wrote {OUT.name}: {len(table)} months ({periods[0]} to {periods[-1]}), "
      f"{len(table[0])} columns. Gas data ends {min(last_gas, end)}.")
