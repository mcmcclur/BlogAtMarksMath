"""Create compact House probability CSVs from the saved source snapshots."""
# Source page for the user-downloaded Silver CSV:
# https://www.natesilver.net/p/nate-silver-2026-midterm-election-house-model
# Saved Polymarket snapshot: _process/polymarket_house_2026.json
# Retrieved 2026-11-03 09:31:18–09:34:18 UTC; never refresh for this comparison.
# Event URLs can be reconstructed from each saved event's slug, for example:
# https://polymarket.com/event/al-01-house-election-winner
# The original download block and exact API request URLs were not saved here.
# This script only transforms local files; it does not download predictions.
import csv
import json
from pathlib import Path
from decimal import Decimal

ROOT = Path(__file__).resolve().parents[1]
PROCESS = ROOT / '_process'
# Postal abbreviations in ascending state FIPS order (DC excluded).
FIPS = dict(zip(
    '01 02 04 05 06 08 09 10 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56'.split(),
    'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()))


def write_csv(path, rows):
    with path.open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def main():
    snapshot = json.loads((PROCESS / 'polymarket_house_2026.json').read_text())
    with (PROCESS / 'silver_house_2026.csv').open(newline='') as stream:
        silver = list(csv.DictReader(stream))
    compact, comparison = [], []
    for row in silver:
        code = row['code'].zfill(4)
        seat = f'{int(code[2:]):02d}' if int(code[2:]) else 'AL'
        district = f'{FIPS[code[:2]]}-{seat}'
        events = snapshot['markets'].get(district, [])
        prices = {}
        for event in events:
            for market in event['markets']:
                for party, label in [('D', 'Democratic Party'), ('R', 'Republican Party')]:
                    if label not in market['question']:
                        continue
                    if party in prices:
                        raise ValueError(f'Duplicate {party} market: {district}')
                    outcomes = market['outcomes']
                    values = market['outcomePrices']
                    outcomes = json.loads(outcomes) if isinstance(outcomes, str) else outcomes
                    values = json.loads(values) if isinstance(values, str) else values
                    probability = Decimal(str(values[outcomes.index('Yes')]))
                    if not 0 <= probability <= 1:
                        raise ValueError(f'Invalid probability: {district}')
                    prices[party] = probability * 100
        if events and set(prices) != {'D', 'R'}:
            raise ValueError(f'Incomplete party markets: {district}')
        names = {f'name_{party}{i}': row[f'name_{party}{i}']
                 for party in ['D', 'R'] for i in range(1, 5)}
        status = 'available' if prices else 'missing'
        compact.append(dict(district=row['district'], code=code, district_id=district,
                            winner_Dparty=prices.get('D', ''), winner_Rparty=prices.get('R', ''),
                            **names, status=status))
        result = dict(district=row['district'], code=code, district_id=district)
        result.update(names)
        for party in ['D', 'R']:
            s = Decimal(row[f'winner_{party}party'])
            if not 0 <= s <= 100:
                raise ValueError(f'Invalid Silver probability: {district}')
            p = prices.get(party)
            result[f'silver_{party}_pct'] = s
            result[f'polymarket_{party}_pct'] = p if p is not None else ''
            result[f'polymarket_minus_silver_{party}_pp'] = p - s if p is not None else ''
        result['polymarket_status'] = status
        comparison.append(result)
    assert len(comparison) == 435
    assert len({r['district_id'] for r in comparison}) == 435
    unmatched = set(snapshot['markets']) - {r['district_id'] for r in comparison}
    if unmatched:
        raise ValueError(f'Unmatched Polymarket districts: {unmatched}')
    write_csv(PROCESS / 'polymarket_house_2026.csv', compact)
    write_csv(PROCESS / 'house_2026_comparison.csv', comparison)
    print(f'Wrote {len(comparison)} districts; {sum(r["polymarket_status"] == "available" for r in comparison)} with Polymarket prices.')


if __name__ == '__main__':
    main()
