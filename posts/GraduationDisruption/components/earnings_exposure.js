import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import {exposure_measures} from "./exposure_hist.js";
import {pearson_correlation, with_correlation} from "./correlation.js";

/** Fed wages versus a selected exposure measure, with an equal-major fit. */
export function make_earnings_exposure(data, {
  exposure: earnings_exposure_measure = "GPT4Beta", width = 778
} = {}) {
  const earnings_exposure_label = [...exposure_measures].find(([, key]) => key === earnings_exposure_measure)[0]

  const earnings_exposure_is_share = earnings_exposure_measure === "ShareTopExposureQuintile"

  const earnings_exposure_fields = data.map(d => ({
    ...d,
    details: `${d.FedMajor}\nCensus field: ${d.FieldOfDegree}\nFed median early-career annual wage: $${d["Median Wage Early Career"].toLocaleString("en-US")}\n${earnings_exposure_label}: ${earnings_exposure_is_share ? `${(100 * d[earnings_exposure_measure]).toFixed(1)}%` : `${d[earnings_exposure_measure].toFixed(2)} SD`}`
  }))

  const chart = Plot.plot({
    width,
    height: 480,
    marginLeft: 65,
    marginBottom: 55,
    x: {
      label: "Fed median early-career annual wage ($)",
      tickFormat: "$,.0f",
      ticks: width < 500 ? 4 : 7,
      grid: true
    },
    y: {
      label: earnings_exposure_is_share
        ? earnings_exposure_label
        : `${earnings_exposure_label} (standard deviations)`,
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
        fillOpacity: 0.85,
        title: "details",
        tip: {fontSize: 12, lineHeight: 1.3, textPadding: 10}
      })
    ]
  })
  const correlation = pearson_correlation(earnings_exposure_fields, d => d["Median Wage Early Career"], d => d[earnings_exposure_measure]);
  return with_correlation(chart, correlation, earnings_exposure_fields.length, {matched: true, regression: true});
}
