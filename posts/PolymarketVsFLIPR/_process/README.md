# House probability comparison

Run `python posts/PolySilver/_process/prepare_comparison.py` from the repository root. Uses Python's standard library and the two saved source files; no downloads.

Outputs:

- `_process/polymarket_house_2026.csv`: compact party probabilities, with column names comparable to Silver's CSV.
- `_process/house_2026_comparison.csv`: Silver and Polymarket D/R win probabilities and their differences for all 435 districts.

All probabilities are percentages (0–100). Differences are percentage points, Polymarket minus Silver. Positive D differences mean Polymarket gives Democrats a higher chance than Silver does. These are win probabilities, not vote shares.

Polymarket values are the `Yes` entries in each party market's `outcomePrices`, multiplied by 100. They are retained independently without normalization, so D and R need not sum to 100. These are quoted market prices interpreted as probabilities, not a fitted election model. Missing districts have blank prices and differences, with status `missing`: CA-22, CA-27, CA-40, ME-02. At-large districts use Polymarket's `-AL` identifiers; Silver's FIPS codes are preserved, including leading zeros.

Polymarket snapshot retrieval: 2026-11-03 09:31:18–09:34:18 UTC. Individual markets may have earlier update times. The Silver file contains no timestamp or model-version metadata. Its `winner_Dparty` and `winner_Rparty` columns are used directly. Confirm the original download was Deluxe before labeling the comparison definitively as FLIPR Deluxe; the script cannot infer this from these columns.

Silver describes Deluxe as the default model in his methodology: https://www.natesilver.net/p/flipr-midterms-model-methodology .

Both CSVs include Silver’s candidate-name columns `name_D1` through `name_D4` and `name_R1` through `name_R4`, preserving multiple candidates and blank slots exactly as supplied. Names come from the Silver snapshot, not Polymarket market labels.

## Source provenance (no refresh)

- Silver's user-supplied download page: https://www.natesilver.net/p/nate-silver-2026-midterm-election-house-model . The exact CSV download URL and download time are not recorded in this folder.
- Polymarket: `_process/polymarket_house_2026.json` records retrieval on November 3, 2026, 09:31:18–09:34:18 UTC. Event page URLs can be reconstructed from saved `slug` values, e.g. https://polymarket.com/event/al-01-house-election-winner . The original download code and exact API request URLs are not preserved in this folder; event page URLs do not establish the original request URLs.
- Poliwave: https://www.poliwave.com/us/live/midterms-2026/house , captured November 4, 2026, 10:27:39.624 UTC. `_process/poliwave_house_2026_snapshot.json` retains this source and exact district URLs; `prepare_outcomes.py` carries district URLs into the output CSVs.

`prepare_comparison.py` and `prepare_outcomes.py` transform saved snapshots, rather than fetching them. Subsequent Poliwave acquisition is preserved in `update_poliwave.py`. `GeoProcess.ipynb` downloads map boundaries, not forecasts or results. The original forecast/result acquisition blocks are not present in this folder. Preserve the existing snapshots to keep the forecast comparison at its original time; Silver's timestamp still needs confirmation from the original download.

## Refresh Poliwave results

Run `python posts/PolySilver/_process/update_poliwave.py` (requires Python Playwright and its Chromium browser). The script opens the exact source URL above, expands “Show all 435”, saves the table with its retrieval time, validates every district and call indicator, then rebuilds outcomes and scores. Existing snapshots and CSVs are copied to `_process/history/` first. Forecast downloads are never refreshed.

Direct HTTP downloads returned an access error on November 4. That update used the in-app browser to run the same DOM extraction preserved as `EXTRACT` in the Python script. The raw table is saved as `poliwave_house_2026_table_capture.json`; reproduce its processing without network access with `python posts/PolySilver/_process/update_poliwave.py --capture posts/PolySilver/_process/poliwave_house_2026_table_capture.json`. The live Python browser acquisition path has not been run in this environment.

The refreshed snapshot has 395 called races (241 D, 154 R), leaving 40 uncalled. Scores use 392 races with both forecasts. The original 336-call snapshot and previous CSVs are retained in `history/20261104T225845754759Z/`.

## November 23 results update

`house_2026_reported_calls.json` records 12 winners supplied by the author on November 23, 2026. Run `python posts/PolymarketVsFLIPR/_process/prepare_outcomes.py` and then `python posts/PolymarketVsFLIPR/_process/score_forecasts.py` to combine these calls with the saved November 7 Poliwave snapshot and rebuild the scores. The author supplied calls fill districts that are uncalled in the snapshot. Their CSV rows have blank source URLs and retrieval timestamps because they were supplied directly. The previous outcomes and scores are in `history/20261123-author-calls/`.

## District map

`GeoProcess.ipynb` now clips TIGER districts to the `GEOID == "US"` feature in the locally supplied Census `cb_2025_us_nation_5m.zip` (1:5,000,000), replacing the Natural Earth mask. Clipped pieces are reunited by district code. It preserves exterior boundaries during simplification and checks all 435 district identifiers, valid geometry, and containment after the TopoJSON round trip. Outputs are `_process/house_districts_2026.topojson` and `.topojson.gz`; the browser-facing `.json` file in `data/` is unchanged.

On this machine, use the `hf` Python environment and its PROJ database (`PROJ_DATA=/Users/mcmcclur/miniforge3/envs/hf/share/proj`). The inherited setting points at the base environment's incompatible database. Remote PROJ grid downloads are disabled in the notebook because they caused coordinate-transform failures.
