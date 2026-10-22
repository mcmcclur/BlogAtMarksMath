"""Rebuild all four CSVs from the saved Census PDF and Fed workbook.

Requires Python 3 (standard library only) and Poppler's pdftotext on PATH.
Run with --check to compare regenerated files without modifying data outputs.
"""
import argparse
import csv
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import posixpath
import re
import shutil
import subprocess
import sys
import tempfile
from xml.etree import ElementTree as ET
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data"
PAPER = HERE / "sources" / "CES-WP-26-56.pdf"
OUTPUTS = ["College-labor-data.csv", "ai_exposure_by_field_of_degree.csv",
           "fed_exposure_major_crosswalk.csv", "fed_exposure_matched_majors.csv"]
FED_COLUMNS = ["Major", "Unemployment Rate", "Underemployment Rate",
               "Median Wage Early Career", "Median Wage Mid-Career", "Share with Graduate Degree"]
EXPOSURE_COLUMNS = ["FieldOfDegreeCode", "FieldOfDegree", "N2018to2022", "GPT4Beta",
                    "CoreTaskExposure", "ObservedTaskUsage", "ShareTopExposureQuintile",
                    "EmploymentCoefficient2024", "EmploymentStandardError2024",
                    "LogEarningsCoefficient2024", "LogEarningsStandardError2024"]


def write_csv(path, columns, rows):
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)


def extract_fed(destination):
    """Read workbook values directly; reproduce displayed one-decimal rates.

    The XLSX is a ZIP of XML files. We need only stored cell values, not an
    Excel application or third-party workbook writer. Wages are integer dollars.
    """
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with ZipFile(HERE / "sources" / "College-labor-data.xlsx") as z:
        shared = ["".join(node.itertext()) for node in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        workbook = ET.fromstring(z.read("xl/workbook.xml"))
        sheet = next(s for s in workbook.find("s:sheets", ns) if s.get("name") == "outcomes by major")
        rid = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        relations = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in relations if r.get("Id") == rid)
        path = target.lstrip("/") if target.startswith("/") else posixpath.normpath("xl/" + target)
        sheet_rows = ET.fromstring(z.read(path)).findall("s:sheetData/s:row", ns)
        result, started = [], False
        for row in sheet_rows:
            cells = {}
            for cell in row:
                col = re.sub(r"\d", "", cell.get("r"))
                raw = cell.findtext("s:v", default="", namespaces=ns)
                if cell.get("t") == "s" and raw:
                    raw = shared[int(raw)]
                elif cell.get("t") == "inlineStr":
                    raw = "".join(cell.find("s:is", ns).itertext())
                cells[col] = raw
            values = [cells.get(c, "") for c in "ABCDEF"]
            if values == FED_COLUMNS:
                started = True
                continue
            if not started:
                continue
            if not values[0] or not all(values[1:]):
                if result:
                    break
                continue
            for i in range(1, 6):
                number = Decimal(values[i].replace(",", ""))
                if i in (3, 4):
                    assert number == number.to_integral_value(), values
                    values[i] = str(int(number))
                else:
                    # Preserve the published display precision of the user's CSV.
                    values[i] = str(number.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))
                    assert 0 <= number <= 100
            result.append(dict(zip(FED_COLUMNS, values)))
        assert len(result) == 74 and result[-1]["Major"] == "Overall"
        assert len({r["Major"] for r in result}) == len(result)
    write_csv(destination / OUTPUTS[0], FED_COLUMNS, result)


def extract_exposure(destination):
    """Extract Table A3 from PDF pages 57–60 (printed pages 56–59)."""
    command = ["pdftotext", "-f", "57", "-l", "60", "-layout", str(PAPER), "-"]
    text = subprocess.run(command, check=True, capture_output=True, text=True).stdout
    pattern = re.compile(r"^\s*(\d{4}): (.*?)\s{2,}([\d,]+)\s+(.+)$")
    rows = []
    for line in text.splitlines():
        match = pattern.match(line)
        if not match:
            assert not re.match(r"^\s*\d{4}:", line), f"Unparsed degree row: {line}"
            continue
        code, name, count, tail = match.groups()
        numbers = re.findall(r"-?\d+\.\d+", tail)
        assert len(numbers) == 8 and re.fullmatch(
            r"\s*-?\d+\.\d+\s+-?\d+\.\d+\s+-?\d+\.\d+\s+\d+\.\d+"
            r"\s+-?\d+\.\d+\s+\(\d+\.\d+\)\s+-?\d+\.\d+\s+\(\d+\.\d+\)\s*", tail
        ), line
        rows.append(dict(zip(EXPOSURE_COLUMNS, [code, name, str(int(count.replace(",", ""))), *numbers])))
    assert len(rows) == len({r["FieldOfDegreeCode"] for r in rows}) == 142
    assert all(int(r["N2018to2022"]) >= 1000 and 0 <= float(r["ShareTopExposureQuintile"]) <= 1
               and float(r["EmploymentStandardError2024"]) > 0
               and float(r["LogEarningsStandardError2024"]) > 0 for r in rows)
    assert all(float(a["GPT4Beta"]) >= float(b["GPT4Beta"]) for a, b in zip(rows, rows[1:]))
    write_csv(destination / OUTPUTS[1], EXPOSURE_COLUMNS, rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify existing CSVs; do not overwrite them")
    args = parser.parse_args()
    if not shutil.which("pdftotext"):
        parser.error("pdftotext is required; install Poppler (on macOS: brew install poppler)")
    with tempfile.TemporaryDirectory(prefix="graduation-data-") as directory:
        generated = Path(directory)
        extract_fed(generated)
        extract_exposure(generated)
        subprocess.run([sys.executable, str(HERE / "match_majors.py"), "--data-dir", directory], check=True)
        # Validate the entire build before replacing any outputs.
        for name in OUTPUTS:
            assert (generated / name).is_file()
        if args.check:
            mismatches = [name for name in OUTPUTS if not (DATA / name).exists()
                          or (DATA / name).read_bytes() != (generated / name).read_bytes()]
            if mismatches:
                parser.exit(1, "CSV rebuild differs: " + ", ".join(mismatches) + "\n")
            print("All four CSVs exactly match a fresh build from the source PDF and workbook.")
        else:
            for name in OUTPUTS:
                shutil.copyfile(generated / name, DATA / name)
            print("Rebuilt all four CSVs; numeric fields use plain digits without thousands separators.")


if __name__ == "__main__":
    main()
