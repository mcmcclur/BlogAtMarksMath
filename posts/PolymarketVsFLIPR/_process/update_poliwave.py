"""Refresh results (never forecasts), retaining previous files in history/.

Usage: python posts/PolySilver/_process/update_poliwave.py [--capture FILE]
Live mode requires Playwright: pip install playwright; playwright install chromium.
--capture processes a previously saved browser table capture without network access.
"""
import argparse
import csv
import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

PROCESS = Path(__file__).resolve().parent
SOURCE = 'https://www.poliwave.com/us/live/midterms-2026/house'
# This DOM extraction was also used for the November 4 browser capture.
EXTRACT = """() => ({source:location.href,retrieved_at:new Date().toISOString(),
rows:Array.from(document.querySelectorAll('table.rrt-table tbody tr')).map(tr=>({
cells:Array.from(tr.querySelectorAll('th,td')).map(td=>td.textContent),
url:tr.querySelector('a')?.href}))})"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path)
    args = parser.parse_args()
    if args.capture:
        raw = json.loads(args.capture.read_text())
    else:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_page()
            page.goto(SOURCE)
            page.get_by_role('button', name='Show all 435', exact=True).click()
            page.wait_for_function("document.querySelectorAll('table.rrt-table tbody tr').length === 435")
            raw = page.evaluate(EXTRACT)
            browser.close()
    old = json.loads((PROCESS / 'poliwave_house_2026_snapshot.json').read_text())
    by_url = {r['url']: r for r in old['rows']}
    rows = []
    for item in raw['rows']:
        previous = by_url[item['url']]
        cells = item['cells']
        if len(cells) != 7:
            raise ValueError('Unexpected table columns')
        called = 'Poliwave call' in cells[5]
        if called != ('Elected' in cells[0]):
            raise ValueError(f"Inconsistent call status: {item['url']}")
        if called and not cells[5].startswith(('Democratic Party ', 'Republican Party ')):
            raise ValueError(f"Unsupported called party: {item['url']}")
        rows.append(dict(district=previous['district'], district_id=previous['district_id'],
                         url=item['url'], called=called, result=cells[5]))
    if len(rows) != 435 or len({r['district_id'] for r in rows}) != 435:
        raise ValueError('Expected 435 unique districts; keeping existing results')
    if raw['source'] != SOURCE:
        raise ValueError('Unexpected source URL')
    # Preserve all existing results and scores before rebuilding them.
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    archive = PROCESS / 'history' / stamp
    archive.mkdir(parents=True)
    for path in [PROCESS / 'poliwave_house_2026_snapshot.json',
                 PROCESS / 'poliwave_house_2026_table_capture.json',
                 *(PROCESS.parent / 'data').glob('*.csv'),
                 *PROCESS.glob('house_2026_*.csv'),
                 *PROCESS.glob('house_districts_2026.topojson*')]:
        if path.exists():
            shutil.copy2(path, archive / path.name)
    (PROCESS / 'poliwave_house_2026_table_capture.json').write_text(json.dumps(raw, indent=2) + '\n')
    snapshot = dict(source=SOURCE, retrieved_at=raw['retrieved_at'], rows=rows)
    (PROCESS / 'poliwave_house_2026_snapshot.json').write_text(json.dumps(snapshot, indent=2) + '\n')
    for script in ['prepare_outcomes.py', 'score_forecasts.py']:
        subprocess.run([sys.executable, str(PROCESS / script)], check=True)
    print(f'Previous files preserved in {archive}')


if __name__ == '__main__':
    main()
