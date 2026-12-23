"""Build datasets/crude_oil/nuprc_terminals_monthly.csv: production by terminal, by month.

Run from anywhere:  python3 scripts/build_terminal_history.py [folder for downloads]
Needs:              pip install openpyxl pdfplumber

Only this script needs those packages, and only when NUPRC publishes new figures.
It takes the newest file for each year listed in nigeria_oil_releases.csv, from NUPRC
or, where NUPRC has removed it, from the Web Archive. A file is used only if its
checksum matches the one in that list.

One row per terminal per month, in thousand barrels a day (kbd). "Blend total" rows
are left out because they repeat the crude and condensate rows above them.

Every month is checked against the totals printed in the same file, nationally and for
each blend. The build stops if any is more than 0.5% out.
"""
import csv
import hashlib
import re
import sys
import tempfile
import urllib.request
from calendar import monthrange
from pathlib import Path

import openpyxl
import pdfplumber

OIL = Path(__file__).resolve().parent.parent / "datasets/crude_oil"
RELEASES = OIL / "dataminal/nigeria_oil_releases.csv"
OUT = OIL / "nuprc_terminals_monthly.csv"
TOLERANCE = .005
LIQUIDS = ["crude_kbd", "blended_condensate_kbd", "unblended_condensate_kbd"]

# Name in the files, without brackets or spaces: name to show
NAMES = {
    "BONNY": "Bonny", "BRASS": "Brass", "QUAIBOE": "Qua Iboe", "FORCADOS": "Forcados",
    "ESCRAVOS": "Escravos", "ODUDU": "Odudu (Amenam Blend)", "TULJA-OKWUIBOME": "Tulja-Okwuibome",
    "AJE": "Aje", "OKORO": "Okoro", "ASARAMATORU": "Asaramatoru", "OTAKPIPO": "Otakpipo",
    "ANTAN": "Antan", "OKONO": "Okono", "YOHO": "Yoho", "OKWORI": "Okwori", "EBOK": "Ebok",
    "AJAPA": "Ajapa", "ANAMBRABASIN": "Anambra Basin", "BONGA": "Bonga", "ERHA": "Erha",
    "USAN": "Usan", "EGINA": "Egina", "OYO": "Oyo / Obodo", "OYO/OBODO": "Oyo / Obodo", "ABO": "Abo",
    "PENNINGTON": "Pennington", "UKPOKITI": "Ukpokiti", "UGOOCHA": "Ugo Ocha (Jones Creek)",
    "SEAEAGLE": "Sea Eagle (EA)", "ANYALAMADU": "Anyala Madu (CJ Blend)", "NEMBE": "Nembe",
    "UTAPATE": "Utapate", "CAWTHORNE": "Cawthorne", "AGBAMI": "Agbami", "AKPO": "Akpo", "IMA": "Ima",
}


def squash(text):
    return re.sub(r"(?s)\(.*?(\)|$)|\s", "", str(text or "")).upper()


def newest_releases():
    best = {}
    with open(RELEASES, newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            rank = (r["last_month"], r["publication_date"])
            if not r["duplicate_of"] and (r["year"] not in best or rank > best[r["year"]][0]):
                best[r["year"]] = (rank, r)
    return [best[y][1] for y in sorted(best)]


def fetch(release, folder):
    path = folder / release["year"] / f"source.{release['source_format']}"
    path.parent.mkdir(parents=True, exist_ok=True)

    def matches(data):
        return hashlib.sha256(data).hexdigest() == release["file_sha256"]

    if path.exists() and matches(path.read_bytes()):
        return path
    for url in (release["download_url"], release["archive_url"]):
        if not url.startswith("https://"):
            continue
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            data = urllib.request.urlopen(request, timeout=60).read()
        except OSError:
            continue
        if matches(data):
            path.write_bytes(data)
            return path
    raise SystemExit(f"{release['year']}: no download matches the checksum in {RELEASES.name}")


def xlsx_rows(path):
    """[(terminal cell, liquid cell, [12 values])]"""
    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    return [(r[0], r[1], [float(v) if isinstance(v, (int, float)) else 0.0 for v in r[2:14]])
            for r in sheet.iter_rows(values_only=True, max_col=14)]


def pdf_rows(path):
    """The same, from the ruled table. Letters of the watermark behind it are ignored."""
    def value(cell):
        digits = re.sub(r"[^0-9.]", "", cell or "")
        return float(digits) if digits else 0.0

    out = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                out += [(r[0], r[1], [value(c) for c in r[2:14]]) for r in table if len(r) >= 14]
    return out


def parse(release, path):
    """({(terminal, liquid): values}, {liquid or 'total': values}), both in kbd"""
    raw = xlsx_rows(path) if path.suffix == ".xlsx" else pdf_rows(path)
    year = int(release["year"])
    daily = release["measure_basis"] == "daily_average_kbopd"

    def kbd(values):
        return [v if daily else v / monthrange(year, m)[1] / 1000 for m, v in enumerate(values, 1)]

    def terminal(n):
        """The name for row n. Spreadsheets put a blend's name on the first of its three
        rows and PDFs on the second, so look at all three."""
        first = {"CRUDEOIL": n, "CONDENSATE": n - 1, "BLENDTOTAL": n - 2}[kinds[n][1]]
        trio = range(first, first + 3)
        if first < 0 or [kinds[k][1] for k in trio if k < len(kinds)] != ["CRUDEOIL", "CONDENSATE", "BLENDTOTAL"]:
            trio = [n]  # not a blend
        labels = [k for k in trio if kinds[k][0]]
        if len(labels) != 1:
            raise SystemExit(f"{year}: expected one terminal name for row {n + 1}, found {len(labels)}")
        if kinds[labels[0]][0] not in NAMES:
            raise SystemExit(f"{year}: new terminal name {raw[labels[0]][0]!r}. Add it to NAMES")
        return NAMES[kinds[labels[0]][0]], len(trio) == 3

    terminals, blends, totals, in_totals = {}, {}, {}, False
    kinds = [(squash(a), squash(b)) for a, b, _ in raw]
    for n, (_, _, values) in enumerate(raw):
        label, kind = kinds[n]
        if label.startswith(("TOTALLIQUID", "DAILYAVERAGE")):
            if in_totals:  # barrels come first, then the same again as a daily average
                break
            in_totals = True
        if in_totals:
            key = {"CRUDEOIL": LIQUIDS[0], "BLENDEDCONDENSATE": LIQUIDS[1],
                   "UNBLENDEDCONDENSATE": LIQUIDS[2], "TOTAL": "total"}.get(kind)
            if key:
                totals[key] = kbd(values)
            continue
        if kind not in ("CRUDEOIL", "CONDENSATE", "BLENDTOTAL"):
            continue
        name, blend = terminal(n)
        if kind == "BLENDTOTAL":
            blends[name] = kbd(values)
            continue
        column = LIQUIDS[0] if kind == "CRUDEOIL" else LIQUIDS[1] if blend else LIQUIDS[2]
        if (name, column) in terminals:
            raise SystemExit(f"{year}: {name} {column} appears twice")
        terminals[name, column] = kbd(values)

    # The national totals would still match if two terminals were mixed up. This would not.
    for name, printed in blends.items():
        for m, total in enumerate(printed):
            added = terminals[name, LIQUIDS[0]][m] + terminals[name, LIQUIDS[1]][m]
            if abs(added - total) > max(.5, TOLERANCE * total):
                raise SystemExit(f"{year}-{m + 1:02d}: {name} adds up to {added:.2f}, file says {total:.2f}")
    return terminals, totals


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.mkdtemp())
    rows, worst = [], (0, "")
    for release in newest_releases():
        terminals, totals = parse(release, fetch(release, folder))
        if set(totals) != {*LIQUIDS, "total"}:
            raise SystemExit(f"{release['year']}: totals not found, only {sorted(totals)}")
        for m in range(int(release["last_month"][5:])):
            period = f"{release['year']}-{m + 1:02d}"
            for key, printed in totals.items():
                added = sum(v[m] for (_, k), v in terminals.items() if key in (k, "total"))
                # Compared with all liquids, so rounding in a small condensate figure can't fail it
                gap = abs(added - printed[m]) / totals["total"][m]
                worst = max(worst, (gap, f"{period} {key}: terminals {added:.1f}, printed {printed[m]:.1f}"))
                if gap > TOLERANCE:
                    raise SystemExit(f"{period} {key}: terminals add up to {added:.2f}, file says {printed[m]:.2f}")
            for name in sorted({t for t, _ in terminals}):
                parts = [round(terminals.get((name, k), [0] * 12)[m], 3) for k in LIQUIDS]
                rows.append([period, name, *parts, round(sum(parts), 3), release["release_id"]])
    with open(OUT, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["period", "terminal", *LIQUIDS, "total_kbd", "source_release"])
        w.writerows(rows)
    print(f"Wrote {OUT.name}: {len(rows)} rows, {rows[0][0]} to {rows[-1][0]}, "
          f"{len({r[1] for r in rows})} terminals. Largest gap from printed totals: {worst[0]:.3%} ({worst[1]})")


if __name__ == "__main__":
    main()
