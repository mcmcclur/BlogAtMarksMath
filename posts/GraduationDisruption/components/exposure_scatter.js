import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import {exposure_measures, find_major} from "./exposure_hist.js";
import {pearson_correlation, with_correlation} from "./correlation.js";

/** Exposure versus Census changes; search highlights without filtering the fit. */
export function make_exposure_scatter(data, {
  exposure: scatter_exposure = "GPT4Beta",
  outcome: scatter_outcome = "EmploymentCoefficient2024",
  search = "", width = 778
} = {}) {
  const scatter_selected = find_major(data, search);
  const scatter_exposure_label = [...exposure_measures].find(([, key]) => key === scatter_exposure)[0]

  const scatter_is_share = scatter_exposure === "ShareTopExposureQuintile"

  const scatter_is_employment = scatter_outcome === "EmploymentCoefficient2024"

  const scatter_fields = data.map(d => {
    const exposure = scatter_is_share
      ? `${(100 * d[scatter_exposure]).toFixed(1)}%`
      : `${d[scatter_exposure].toFixed(2)} SD`;
    const units = scatter_is_employment ? "percentage points" : "log points × 100";
    const se = 100 * d[scatter_is_employment ? "EmploymentStandardError2024" : "LogEarningsStandardError2024"];
    return {
      ...d,
      coefficient: 100 * d[scatter_outcome],
      details: `${d.FieldOfDegree}\nDegree code: ${d.FieldOfDegreeCode}\n${scatter_exposure_label}: ${exposure}\n${scatter_is_employment ? "Employment" : "Log earnings"}: ${(100 * d[scatter_outcome]).toFixed(1)} ${units}\nStandard error: ${se.toFixed(1)} ${units}\n2018–2022 graduates: ${d.N2018to2022.toLocaleString("en-US")}`
    };
  })

  const chart = Plot.plot({
    width,
    height: 480,
    marginLeft: 65,
    marginBottom: 55,
    x: {
      label: scatter_is_share ? scatter_exposure_label : `${scatter_exposure_label} (standard deviations)`,
      tickFormat: scatter_is_share ? ".0%" : ".2~f",
      ticks: width < 500 ? 5 : 10,
      grid: true
    },
    y: {
      label: scatter_is_employment
        ? "Employment coefficient (percentage points)"
        : "Earnings coefficient (log points × 100)",
      grid: true
    },
    marks: [
      Plot.ruleY([0], {strokeDasharray: "4,4", strokeOpacity: 0.6}),
      Plot.linearRegressionY(scatter_fields, {
        x: scatter_exposure,
        y: "coefficient",
        stroke: "currentColor",
        strokeWidth: 2,
        fill: "currentColor",
        fillOpacity: 0.12,
        ci: 0.95
      }),
      Plot.dot(scatter_fields, {
        x: scatter_exposure,
        y: "coefficient",
        r: 4.5,
        fill: "steelblue",
        fillOpacity: d => !scatter_selected || d.FieldOfDegreeCode === scatter_selected.FieldOfDegreeCode ? 0.85 : 0.15,
        title: "details",
        tip: {fontSize: 12, lineHeight: 1.3, textPadding: 10}
      }),
      Plot.dot(scatter_fields.filter(d => d.FieldOfDegreeCode === scatter_selected?.FieldOfDegreeCode), {
        x: scatter_exposure,
        y: "coefficient",
        r: 7,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        pointerEvents: "none"
      })
    ]
  })
  const correlation = pearson_correlation(scatter_fields, d => d[scatter_exposure], d => d.coefficient);
  return with_correlation(chart, correlation, scatter_fields.length, {regression: true, search: true});
}
