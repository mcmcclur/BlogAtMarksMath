"""Score saved forecasts on the identical subset of called, matched districts."""
import csv
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
with (ROOT / '_process/house_2026_comparison.csv').open() as f:
    forecasts = list(csv.DictReader(f))
# Preserve raw prices and normalize the two party prices for every available race.
for forecast in forecasts:
    d, r = (forecast[f'polymarket_{party}_pct'] for party in ('D', 'R'))
    for party in ('D', 'R'):
        forecast[f'polymarket_normalized_{party}_pct'] = ''
    if d != '' and r != '':
        total = float(d) + float(r)
        assert total > 0
        for party, value in [('D', d), ('R', r)]:
            forecast[f'polymarket_normalized_{party}_pct'] = 100 * float(value) / total
        assert math.isclose(sum(forecast[f'polymarket_normalized_{party}_pct'] for party in ('D', 'R')), 100)
with (ROOT / 'data/house_2026_comparison_normalized.csv').open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=list(forecasts[0]))
    writer.writeheader()
    writer.writerows(forecasts)
MODELS = ('silver', 'polymarket', 'polymarket_normalized')
with (ROOT / '_process/house_2026_called_outcomes.csv').open() as f:
    outcomes = {r['district_id']: r for r in csv.DictReader(f)}
scored, excluded = [], []
for r in forecasts:
    if r['district_id'] not in outcomes:
        continue
    if any(r[f'{model}_{party}_pct'] == '' for model in ('silver', 'polymarket') for party in ('D', 'R')):
        excluded.append(r['district_id'])
        continue
    outcome = outcomes[r['district_id']]
    row = {k: r[k] for k in ('district', 'code', 'district_id')}
    for party in ('D', 'R'):
        y = int(outcome[f'outcome_{party}'])
        row[f'outcome_{party}'] = y
        for model in MODELS:
            p = float(r[f'{model}_{party}_pct']) / 100
            assert 0 <= p <= 1
            row[f'{model}_{party}_probability'] = p
            row[f'{model}_{party}_squared_error'] = (p-y)**2
            # Branch on the observed outcome to avoid 0 * log(0). No clipping.
            actual_probability = p if y else 1-p
            row[f'{model}_{party}_log_loss'] = -math.log(actual_probability) if actual_probability > 0 else math.inf
    scored.append(row)
assert len({r['district_id'] for r in scored}) == len(scored)
summary = []
for model in MODELS:
    d = sum(r[f'{model}_D_squared_error'] for r in scored) / len(scored)
    r = sum(r[f'{model}_R_squared_error'] for r in scored) / len(scored)
    summary.append(dict(model=model, races=len(scored), brier_D=d, brier_R=r, mean_party_brier=(d+r)/2))
log_summary = []
for model in MODELS:
    losses = {party: sum(row[f'{model}_{party}_log_loss'] for row in scored) / len(scored) for party in ('D', 'R')}
    log_summary.append(dict(model=model, races=len(scored), log_loss_D=losses['D'], log_loss_R=losses['R'], mean_party_log_loss=(losses['D']+losses['R'])/2, infinite_D_losses=sum(math.isinf(row[f'{model}_D_log_loss']) for row in scored)))
for path, rows in [(ROOT / '_process/house_2026_logloss_summary.csv', log_summary),
                   (ROOT / 'data/house_2026_brier_by_district.csv', scored),
                   (ROOT / '_process/house_2026_brier_summary.csv', summary)]:
    with path.open('w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
print('Called races excluded for missing forecasts:', ', '.join(excluded))
for row in summary:
    print(row)

for row in log_summary:
    print(row)
