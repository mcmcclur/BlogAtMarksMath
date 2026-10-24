import {major_tooltip} from "./tooltip.js";
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import {exposure_measures, find_major} from "./exposure_hist.js";
import {pearson_correlation} from "./correlation.js";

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
    return {
      ...d,
      coefficient: 100 * d[scatter_outcome],
      details: `${d.FieldOfDegree}\n${scatter_exposure_label}: ${exposure}\n${scatter_is_employment ? "Employment Δ" : "Log earnings Δ"}: ${(100 * d[scatter_outcome]).toFixed(1)} ${units}\n2018–2022 graduates: ${d.N2018to2022.toLocaleString("en-US")}`
    };
  })

  const correlation = pearson_correlation(scatter_fields, d => d[scatter_exposure], d => d.coefficient);
  const chart = Plot.plot({
    width,
    height: 480,
    marginLeft: 65,
    marginBottom: 55,
    x: {
      label: scatter_exposure_label,
      tickFormat: scatter_is_share ? ".0%" : ".2~f",
      ticks: width < 500 ? 5 : 10,
      grid: true
    },
    y: {
      label: scatter_is_employment
        ? "Employment Δ"
        : "Log earnings Δ",
      grid: true
    },
    color: {
      type: "log",
      domain: d3.extent(data, d => d.N2018to2022),
      range: [d3.interpolateBlues(0.35), d3.interpolateBlues(0.9)],
      label: "# Graduates",
      tickFormat: ",~s",
      tickSize: 0,
      legend: true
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
        fill: "N2018to2022",
        stroke: "currentColor",
        strokeOpacity: 0.4,
        strokeWidth: 0.5,
        fillOpacity: d => !scatter_selected || d.FieldOfDegreeCode === scatter_selected.FieldOfDegreeCode ? 0.85 : 0.15,
        title: "details",
        tip: major_tooltip(scatter_exposure_label)
      }),
      Plot.dot(scatter_fields.filter(d => d.FieldOfDegreeCode === scatter_selected?.FieldOfDegreeCode), {
        x: scatter_exposure,
        y: "coefficient",
        r: 7,
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        pointerEvents: "none"
      }),
      Plot.text([`Correlation: ${Number.isFinite(correlation) ? correlation.toFixed(3) : "undefined"}`], {
        frameAnchor: "top-right",
        dx: -8, dy: 10,
        fontSize: 12,
        fontWeight: "normal",
        textAnchor: "end",
        fill: "currentColor",
        stroke: "var(--bs-body-bg)",
        strokeWidth: 4,
        pointerEvents: "none"
      })
    ]
  })
  return chart;
}
