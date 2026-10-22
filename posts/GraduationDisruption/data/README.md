# AI exposure by field of degree

`ai_exposure_by_field_of_degree.csv` transcribes all 142 degree fields in Table A3 (printed pages 56-59; PDF pages 57-60) of Orr, Tucker, and Warren, *Graduating into Disruption: Labor Market Outcomes for AI-Exposed College Majors*, CES 26-56, September 2026.

Source: https://www2.census.gov/library/working-papers/2026/adrm/ces/CES-WP-26-56.pdf

The CSV preserves the table's order and published precision. Degree codes and names are separate columns. Thousands separators and standard-error parentheses are removed so numeric columns can be read as numbers. Decile headings, repeated headers, and page furniture are omitted. No decile column is included.

| Column | Meaning |
| --- | --- |
| FieldOfDegreeCode | Four-digit degree-field code printed in the table. |
| FieldOfDegree | Degree-field name as printed. |
| N2018to2022 | Number of graduates in the field between 2018 and 2022. Only fields with at least 1,000 graduates appear. |
| GPT4Beta | Eloundou et al. GPT-4 Beta exposure score. |
| CoreTaskExposure | Eisfeldt et al. core task exposure score. |
| ObservedTaskUsage | Handa et al. observed task-usage score. |
| ShareTopExposureQuintile | Share of the major's occupations in the top quintile of occupation-level GPT-4 Beta exposure, expressed as a fraction. |
| EmploymentCoefficient2024 | Major-specific, zero-centered 2024 event-study coefficient, with 2022 as reference year, for the employment rate. Units are proportions; multiply by 100 for percentage points. |
| EmploymentStandardError2024 | Standard error of the employment coefficient, clustered by major, in the same units. |
| LogEarningsCoefficient2024 | Major-specific, zero-centered 2024 event-study coefficient, with 2022 as reference year, for log full-quarter earnings from the dominant job. Units are log points, not dollars or exact percentage changes. |
| LogEarningsStandardError2024 | Standard error of the log-earnings coefficient, clustered by major, in the same units. |

The three exposure scores are each standardized to mean zero and variance one. The outcome coefficients and their standard errors come from the event study in Equation (2); they are not raw employment rates or earnings levels. Standard errors describe uncertainty in the coefficient estimates and are useful for confidence intervals.

Extraction was checked cell by cell against a second text extraction of all four table pages. Values retain the paper's rounding; no additional precision is implied.

## Candidate matches to the New York Fed majors

`fed_exposure_major_crosswalk.csv` reviews every entry in the supplied `College-labor-data.csv`: 73 majors and the separate Overall aggregate. It contains one row per proposed Fed-major/exposure-field pair, including the original degree-field code and name, match type, confidence, candidate count, and rationale. Empty codes explicitly identify Construction Services (no direct match in Table A3) and Overall (not a major).

This is a manually reviewed semantic crosswalk, not an official New York Fed code crosswalk. High confidence means a strong label-level correspondence; medium confidence generally identifies plausible components of a broader group whose exact membership has not been verified. Low confidence means candidates for review rather than an accepted join. There are 48 high-confidence majors, 20 medium-confidence majors, four low-confidence majors, and one unmatched major. Overall is separate from these 73.

The four low-confidence groups are Business Analytics, Interdisciplinary Studies, Miscellaneous Physical Sciences, and Miscellaneous Technologies. In particular, the Business Analytics label must not be assumed to mean the same thing as Management Information Systems and Statistics without the Fed's underlying classification.

Three exposure codes occur under more than one Fed label:

- `4801`, Philosophy and Religious Studies, is the available combined category for both Philosophy and Theology and Religion. It cannot supply independent exposure observations for the two Fed groups.
- `6212`, Management Information Systems and Statistics, is a candidate for both Information Systems & Management and Business Analytics.
- `5098`, Multi-disciplinary or General Science, is a tentative candidate for both Interdisciplinary Studies and Miscellaneous Physical Sciences.

No Fed outcomes, exposure scores, or coefficients have been averaged or assigned through these proposed links. Do not average group medians or interpret Table A3 graduate counts as weights representing the Fed population. Any later aggregation should resolve shared candidates, document grouping choices, and distinguish a constructed exposure proxy from an exact match. `2314`, Art and Music Education, is listed with the miscellaneous-education candidates rather than assuming it belongs to the Fed's Early Childhood or Secondary Education labels. Some fields in the Fed population may be absent from Table A3 because that table excludes majors with fewer than 1,000 graduates.

The crosswalk can be regenerated with `python3 posts/GraduationDisruption/components/match_majors.py` from the repository root. Both input CSV files are left unchanged.

`fed_exposure_matched_majors.csv` joins the 43 crosswalk entries marked `same_label` or `equivalent_label` to both source CSVs. Each row includes `FedMajor`, `MatchType`, all five Fed outcome columns, and all eleven exposure-table columns. Every Fed major and exposure code appears only once. Source values and column names are preserved, except the Fed's `Major` column is renamed `FedMajor`. Dollar amounts retain their original thousands separators inside quoted CSV fields; Fed rates and graduate-degree shares remain percentages. The sources describe different populations and measures, so the Fed levels are contextual comparisons rather than the baseline levels underlying the paper's coefficients.

Mathematics is included by an explicit user-selected exact label match to exposure code `3700` only. Applied Mathematics (`3701`) and Statistics (`3702`) are excluded from this match. This is a chosen comparison, not verification that the Fed category excludes those subfields. The combined file includes all four exposure measures: `GPT4Beta`, `CoreTaskExposure`, `ObservedTaskUsage`, and `ShareTopExposureQuintile`.
