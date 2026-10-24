import {major_tooltip} from "./tooltip.js";
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import {exposure_measures} from "./exposure_hist.js";
import {pearson_correlation} from "./correlation.js";

/** Fed wages versus a selected exposure measure, with an equal-major fit. */
export function make_earnings_exposure(data, {
  exposure: earnings_exposure_measure = "GPT4Beta", search = "", width = 778
} = {}) {
  const selected = data.find(d => d.FedMajor.toLowerCase() === search.trim().toLowerCase());
  const earnings_exposure_label = [...exposure_measures].find(([, key]) => key === earnings_exposure_measure)[0]

  const earnings_exposure_is_share = earnings_exposure_measure === "ShareTopExposureQuintile"

  const earnings_exposure_fields = data.map(d => ({
    ...d,
    details: `${d.FedMajor}\nCensus field: ${d.FieldOfDegree}\nFed median early-career annual wage: $${d["Median Wage Early Career"].toLocaleString("en-US")}\n${earnings_exposure_label}: ${earnings_exposure_is_share ? `${(100 * d[earnings_exposure_measure]).toFixed(1)}%` : `${d[earnings_exposure_measure].toFixed(2)} SD`}`
  }))

  const correlation = pearson_correlation(earnings_exposure_fields, d => d["Median Wage Early Career"], d => d[earnings_exposure_measure]);
  const chart = Plot.plot({
    width,
    height: 480,
    marginLeft: 65,
    marginBottom: 55,
    x: {
      label: "Median early-career wages",
      tickFormat: "$,.0f",
      ticks: width < 500 ? 4 : 7,
      grid: true
    },
    y: {
      label: earnings_exposure_label,
      tickFormat: earnings_exposure_is_share ? ".0%" : ".1f",
      grid: true
    },
    marks: [
      Plot.linearRegressionY(earnings_exposure_fields, {
        x: "Median Wage Early Career",
        y: earnings_exposure_measure,
        stroke: "currentColor", strokeWidth: 2,
        fill: "currentColor", fillOpacity: 0.12,
        ci: 0.95
      }),
      Plot.dot(earnings_exposure_fields, {
        x: "Median Wage Early Career",
        y: earnings_exposure_measure,
        r: 5,
        fill: "steelblue",
        stroke: "currentColor",
        strokeOpacity: 0.4,
        strokeWidth: 0.5,
        fillOpacity: d => !selected || d.FedMajor === selected.FedMajor ? 0.85 : 0.15,
        title: "details",
        tip: major_tooltip("Census field:")
      }),
      Plot.dot(earnings_exposure_fields.filter(d => d.FedMajor === selected?.FedMajor), {
        x: "Median Wage Early Career", y: earnings_exposure_measure,
        r: 7, fill: "none", stroke: "currentColor", strokeWidth: 2,
        pointerEvents: "none"
      }),
      Plot.text([`Correlation: ${Number.isFinite(correlation) ? correlation.toFixed(3) : "undefined"}`], {
        frameAnchor: "top-left", dx: 8, dy: 10,
        fontSize: 12, fontWeight: "normal", textAnchor: "start",
        fill: "currentColor", stroke: "var(--bs-body-bg)", strokeWidth: 4,
        pointerEvents: "none"
      })
    ]
  })
  return chart;
}
