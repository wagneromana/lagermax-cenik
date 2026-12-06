#!/usr/bin/env python3
"""Převede list 'New Rate book format' z ceníku Lagermax (xlsx) do JSON.

Použití (každý rok po dodání nového ceníku):
    pip3 install openpyxl
    python3 scripts/extract_tariff.py scripts/cennik-2026.xlsx src/data/tariff.json

U každé hodnoty se uloží i odkaz na buňku v Excelu, aby šel výpočet zkontrolovat.
"""
import json, re, sys, warnings
from datetime import datetime
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

warnings.filterwarnings("ignore")
src, dst = sys.argv[1], sys.argv[2]
wb = load_workbook(src, data_only=True)
SHEET = "New Rate book format"
ws = wb[SHEET]


def iso(v):
    return v.strftime("%Y-%m-%d") if isinstance(v, datetime) else v


def parse_lane(top):
    """top = řádek s 'From Country'; vrací lane se všemi pásmy."""
    frm, to = ws.cell(top + 1, 1).value, ws.cell(top + 1, 4).value
    hdr = top + 2
    bands = []  # (sloupec, km)
    for c in range(2, ws.max_column + 1):
        v = ws.cell(hdr, c).value
        if v is None or ws.cell(hdr + 1, c).value is None:
            continue
        bands.append((c, int(re.match(r"\s*(\d+)\s*km", str(v)).group(1))))
    rows = []
    r = hdr + 1
    while ws.cell(r, 1).value is not None:
        label = re.sub(r"\s+", " ", str(ws.cell(r, 1).value)).strip()
        rows.append((r, label))
        r += 1
    out = {"from": frm, "to": to, "headerRow": hdr,
           "distanceBands": [{"maxKm": km, "col": get_column_letter(c)} for c, km in bands],
           "rows": []}
    for r, label in rows:
        kind, wmin, wmax = "weight", None, None
        low = label.lower()
        if low.startswith("min"):
            kind = "min"
        elif low.startswith("alternativ"):
            kind = "max"
        else:
            nums = [int(n.replace(".", "")) for n in re.findall(r"\d[\d.]*", label)]
            if low.startswith("from"):
                wmin, wmax = nums[0], None
            else:
                wmin, wmax = nums[0], nums[1]
        out["rows"].append({
            "row": r, "label": label, "kind": kind, "weightFrom": wmin, "weightTo": wmax,
            "values": [ws.cell(r, c).value for c, _ in bands],
        })
    return out


lanes = []
for r in range(1, ws.max_row + 1):
    if ws.cell(r, 1).value == "From Country":
        lanes.append(parse_lane(r))

bulk = {}
for c in range(2, ws.max_column):
    v = ws.cell(7, c).value
    if isinstance(v, str) and v.startswith("kg per"):
        for k in (1, 2, 3):  # číslo je v některé z následujících buněk (sloučené buňky)
            n = ws.cell(7, c + k).value
            if isinstance(n, (int, float)):
                bulk[v] = {"value": n, "cell": ws.cell(7, c + k).coordinate}
                break

extras = []
for r in range(46, ws.max_row + 1):
    name = ws.cell(r, 4).value
    if name and "to be added" not in str(name):
        extras.append({"row": r, "applicable": ws.cell(r, 1).value, "name": name,
                       "unit": ws.cell(r, 7).value, "amount": ws.cell(r, 11).value})

data = {
    "source": {"file": src.split("/")[-1], "sheet": SHEET},
    "payer": {"country": ws["B1"].value, "forwarder": ws["K1"].value},
    "validFrom": iso(ws["B3"].value), "validTo": iso(ws["E3"].value),
    "createdBy": ws["B5"].value, "createdOn": iso(ws["E5"].value),
    "bulkiness": bulk, "lanes": lanes, "extraCharges": extras,
}
json.dump(data, open(dst, "w"), ensure_ascii=False, indent=1)
print("OK", dst, [(l["from"], l["to"], len(l["rows"])) for l in lanes], bulk)
