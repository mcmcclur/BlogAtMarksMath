"""Convert the saved Poliwave rendered-table snapshot to compatible outcomes."""
# Rendered table source, recorded in the saved snapshot:
# https://www.poliwave.com/us/live/midterms-2026/house
# Retrieved 2026-11-04T10:27:39.624Z (results, after the prediction snapshot).
# Exact district URLs are retained in snapshot rows and output source_url fields:
# https://www.poliwave.com/us/live/midterms-2026/house/alabama-01
# Refresh acquisition code is preserved in update_poliwave.py; this script reads local data only.
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
snapshot = json.loads((ROOT / '_process/poliwave_house_2026_snapshot.json').read_text())
with (ROOT / '_process/house_2026_comparison.csv').open() as f:
    comparison = list(csv.DictReader(f))
source = {r['district_id']: r for r in snapshot['rows']}
assert len(source) == 435
assert set(source) == {r['district_id'] for r in comparison}
fields = ['district', 'code', 'district_id', 'called', 'winner_party', 'outcome_D', 'outcome_R', 'source_url', 'retrieved_at']
rows = []
for district in comparison:
    result = source[district['district_id']]
    called = result['called']
    party = ''
    if called:
        if result['result'].startswith('Democratic Party '):
            party = 'D'
        elif result['result'].startswith('Republican Party '):
            party = 'R'
        else:
            raise ValueError(result)
    rows.append({**{k: district[k] for k in fields[:3]}, 'called': int(called), 'winner_party': party,
                 'outcome_D': int(party == 'D') if called else '',
                 'outcome_R': int(party == 'R') if called else '',
                 'source_url': result['url'], 'retrieved_at': snapshot['retrieved_at']})
assert sum(r['called'] for r in rows) == sum(r['outcome_D'] == 1 or r['outcome_R'] == 1 for r in rows)
for path, selected in [(ROOT / 'data/house_2026_outcomes.csv', rows),
                       (ROOT / '_process/house_2026_called_outcomes.csv', [r for r in rows if r['called']])]:
    with path.open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(selected)
print(f"Validated {len(rows)} matching districts: {sum(r['called'] for r in rows)} called "
      f"({sum(r['outcome_D'] == 1 for r in rows)} D, {sum(r['outcome_R'] == 1 for r in rows)} R).")
