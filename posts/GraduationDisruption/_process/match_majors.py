"""Build a reviewed candidate crosswalk, not an official NY Fed classification."""
import csv
import argparse
from pathlib import Path
from collections import Counter

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--data-dir", type=Path, default=Path(__file__).resolve().parents[1] / "data")
DATA = parser.parse_args().data_dir
with (DATA / "College-labor-data.csv").open(encoding="utf-8-sig", newline="") as f:
    fed = list(csv.DictReader(f))
with (DATA / "ai_exposure_by_field_of_degree.csv").open(newline="") as f:
    exposure = {r["FieldOfDegreeCode"]: r for r in csv.DictReader(f)}

# Fed label: (candidate codes, relationship, confidence, rationale).
# Exact/equivalent labels are resolved below; all other choices are explicit.
choices = {
    "Agriculture": ("1101 1102 1104 1199", "broader_group", "medium", "Agricultural fields; animal and plant sciences are listed separately by the Fed. Group membership inferred from labels."),
    "Animal and Plant Sciences": ("1103 1105", "broader_group", "high", "Combines Animal Sciences and Plant Science and Agronomy."),
    "Environmental Studies": ("1301 1302 1303", "broader_group", "medium", "Environmental science and related natural-resource fields; the exact Fed grouping is unverified."),
    "Ethnic Studies": ("1501", "partial_overlap", "high", "Exposure category also includes area, cultural, gender, and group studies."),
    "Information Systems & Management": ("2100 2101 2105 2106 2107 6212", "broader_group", "medium", "Candidate information-systems fields, excluding separately listed Computer Science. MIS and Statistics overlaps the Business Analytics candidate; verify the Fed code crosswalk before combining."),
    "Secondary Education": ("2309", "equivalent_label", "high", "Secondary Teacher Education; subject-specific teacher training is not assigned without the Fed grouping definitions."),
    "Special Education": ("2310", "equivalent_label", "high", "Special Needs Education."),
    "Miscellaneous Education": ("2301 2305 2306 2308 2311 2312 2313 2314 2399", "broader_group", "medium", "Candidate education fields outside the Fed's separately named general, early childhood, elementary, secondary, and special education categories."),
    "Industrial Engineering": ("2412", "equivalent_label", "high", "Industrial and Manufacturing Engineering."),
    "Miscellaneous Engineering": ("2402 2403 2404 2409 2410 2413 2418 2419 2499", "broader_group", "medium", "Candidate engineering fields outside the Fed's separately named engineering categories; excludes engineering technologies."),
    "Foreign Language": ("2601 2602 2603", "broader_group", "high", "Language and linguistics fields; grouping inferred from broad label."),
    "English Language": ("3301 3302", "broader_group", "medium", "English Language and Literature plus Composition and Speech; exact inclusion of the latter is unverified."),
    "Biochemistry": ("3601", "equivalent_label", "high", "Biochemical Sciences."),
    "Miscellaneous Biological Science": ("3603 3604 3605 3606 3608 3609 3611 3699", "broader_group", "medium", "Candidate biological subfields outside Biology and Biochemistry; animal and plant sciences have their own Fed category."),
    "Mathematics": ("3700", "same_label", "high", "User-selected exact label match to Mathematics only; excludes Applied Mathematics and Statistics. This does not establish the Fed category's underlying code coverage."),
    "Interdisciplinary Studies": ("3402 4001 4007 5098", "broader_group", "low", "Tentative humanities/interdisciplinary grouping. Multi-disciplinary or General Science could instead overlap Miscellaneous Physical Sciences; do not silently pool."),
    "Leisure and Hospitality": ("4101 6211", "broader_group", "medium", "Physical Fitness, Parks, Recreation, and Leisure plus Hospitality Management."),
    "Philosophy": ("4801", "partial_overlap", "high", "Exposure data combine Philosophy and Religious Studies; cannot isolate Philosophy."),
    "Theology and Religion": ("4801", "partial_overlap", "medium", "Nearest available category combines Philosophy and Religious Studies; theology-specific coverage is unverified. Shared with Philosophy, not a separate exposure observation."),
    "Earth Sciences": ("5004", "equivalent_label", "high", "Geology and Earth Science."),
    "Miscellaneous Physical Sciences": ("5002 5098", "partial_overlap", "low", "Atmospheric Sciences is a plausible component; Multi-disciplinary or General Science is broader and overlaps the Interdisciplinary Studies candidate. Other physical-science fields may be absent from Table A3."),
    "Psychology": ("5200 5299", "broader_group", "medium", "Psychology and Miscellaneous Psychology; exact Fed grouping is unverified."),
    "Criminal Justice": ("5301 5503", "broader_group", "medium", "Criminal Justice and Fire Protection plus Criminology; exact inclusion of Criminology is unverified."),
    "Public Policy and Law": ("3202 5401 5402", "broader_group", "medium", "Pre-Law and Legal Studies, Public Administration, and Public Policy."),
    "Social Services": ("5403 5404", "broader_group", "high", "Human Services and Community Organization plus Social Work."),
    "Anthropology": ("5502", "equivalent_label", "high", "Anthropology and Archeology."),
    "Political Science": ("5506", "equivalent_label", "high", "Political Science and Government."),
    "General Social Sciences": ("5500 5599", "broader_group", "medium", "General and Miscellaneous Social Sciences; exact Fed grouping is unverified."),
    "Construction Services": ("", "no_direct_match", "none", "No construction-services field in Table A3. Architecture and Civil Engineering are distinct majors and should not be substituted."),
    "Art History": ("6006", "equivalent_label", "high", "Art History and Criticism."),
    "Fine Arts": ("6000 6007 6099", "broader_group", "medium", "Fine Arts, Studio Arts, and Miscellaneous Fine Arts; exact Fed grouping is unverified."),
    "Performing Arts": ("6001 6002 6003 6005", "broader_group", "medium", "Drama, Music, Visual and Performing Arts, and Film/Video/Photographic Arts; film-category inclusion is unverified."),
    "Commercial Art & Graphic Design": ("6004", "equivalent_label", "high", "Commercial Art and Graphic Design."),
    "Health Services": ("6100 6102 6103 6104 6106 6110 6199", "broader_group", "medium", "Candidate general and miscellaneous health-service fields, excluding the Fed's separately named medical technicians, nursing, pharmacy, and therapy categories."),
    "Medical Technicians": ("6105", "equivalent_label", "high", "Medical Technologies Technicians."),
    "Pharmacy": ("6108", "equivalent_label", "high", "Pharmacy, Pharmaceutical Sciences, and Admin."),
    "Treatment Therapy": ("6109", "equivalent_label", "high", "Treatment Therapy Professions."),
    "Business Management": ("6203 6209 6210 6299", "broader_group", "medium", "Candidate management-related fields: Business Management and Administration, Human Resources, International Business, and Miscellaneous Business. Exact Fed grouping is unverified."),
    "Business Analytics": ("6204 6212", "tentative_proxy", "low", "Operations/Logistics/E-Commerce and MIS/Statistics are plausible candidates, not a verified equivalence to the Fed's Business Analytics category. MIS/Statistics also appears under Information Systems & Management."),
    "Finance": ("6207 6202", "broader_group", "medium", "Finance plus Actuarial Science; exact inclusion of Actuarial Science is unverified."),
    "Economics": ("5501 6205", "broader_group", "medium", "Economics and Business Economics; exact Fed grouping is unverified."),
    "International Affairs": ("5505", "equivalent_label", "high", "International Relations; does not automatically include International Business or interdisciplinary international studies."),
    "Engineering Technologies": ("2500 2501 2502 2503 2504 2599", "broader_group", "medium", "All available engineering-technology fields; exact Fed grouping is unverified."),
    "Miscellaneous Technologies": ("2001 5901", "tentative_proxy", "low", "Communication Technologies and Transportation Sciences and Technologies are plausible candidates. No direct miscellaneous-technologies category exists in Table A3."),
    "Overall": ("", "aggregate_not_major", "none", "Fed aggregate; no single degree-field match. Do not treat as another major."),
}

names = {r["FieldOfDegree"]: code for code, r in exposure.items()}
rows = []
for f in fed:
    major = f["Major"]
    if major in choices:
        codes, relationship, confidence, note = choices[major]
        codes = codes.split()
    else:
        assert major in names, f"Unreviewed major: {major}"
        codes = [names[major]]
        relationship, confidence, note = "same_label", "high", "Same field name in both files; label match rather than verified source-code equivalence."
    for code in codes or [""]:
        assert not code or code in exposure
        rows.append({"FedMajor": major, "ExposureFieldCode": code,
                     "ExposureField": exposure[code]["FieldOfDegree"] if code else "",
                     "MatchType": relationship, "Confidence": confidence,
                     "CandidateCount": len(codes), "Notes": note})

assert len(fed) == len({r["Major"] for r in fed}) == 74
assert {r["FedMajor"] for r in rows} == {r["Major"] for r in fed}
with (DATA / "fed_exposure_major_crosswalk.csv").open("w", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)

# Keep the conservative join reproducible alongside the reviewed crosswalk.
fed_by_name = {r["Major"]: r for r in fed}
matched = []
for mapping in rows:
    if mapping["MatchType"] not in {"same_label", "equivalent_label"}:
        continue
    f = fed_by_name[mapping["FedMajor"]]
    matched.append({
        "FedMajor": f["Major"], "MatchType": mapping["MatchType"],
        **{key: value for key, value in f.items() if key != "Major"},
        **exposure[mapping["ExposureFieldCode"]],
    })
assert len(matched) == 43
assert len({r["FedMajor"] for r in matched}) == len(matched)
assert len({r["FieldOfDegreeCode"] for r in matched}) == len(matched)
assert next(r for r in matched if r["FedMajor"] == "Mathematics")["FieldOfDegreeCode"] == "3700"
with (DATA / "fed_exposure_matched_majors.csv").open("w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=list(matched[0]))
    writer.writeheader()
    writer.writerows(matched)
uses = Counter(r["ExposureFieldCode"] for r in rows if r["ExposureFieldCode"])
print(f"Reviewed {len(fed)-1} majors plus Overall; {len(rows)} crosswalk rows.")
print("Shared candidate codes:", {c: n for c, n in uses.items() if n > 1})
print("Low-confidence categories:", sorted({r["FedMajor"] for r in rows if r["Confidence"] == "low"}))
