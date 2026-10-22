import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import {pearson_correlation, with_correlation} from "./correlation.js";

/** Fed levels versus Census changes; comparison is employment or earnings. */
export function make_outcome_trend(data, {
  comparison: outcome_trend_comparison = "employment", width = 778
} = {}) {
  const outcome_trend_is_employment = outcome_trend_comparison === "employment"

  const outcome_trend_fields = data.map(d => {
    const outcome = outcome_trend_is_employment
      ? 100 - d["Unemployment Rate"]
      : d["Median Wage Early Career"];
    const trend = 100 * d[outcome_trend_is_employment ? "EmploymentCoefficient2024" : "LogEarningsCoefficient2024"];
    const se = 100 * d[outcome_trend_is_employment ? "EmploymentStandardError2024" : "LogEarningsStandardError2024"];
    const units = outcome_trend_is_employment ? "percentage points" : "log points × 100";
    return {
      ...d, outcome, trend,
      details: `${d.FedMajor}\nCensus field: ${d.FieldOfDegree}\n${outcome_trend_is_employment ? `Employment rate (100 − Fed unemployment): ${outcome.toFixed(1)}%` : `Fed median early-career wage: $${outcome.toLocaleString("en-US")}`}\nCensus ${outcome_trend_is_employment ? "employment" : "log earnings"} coefficient: ${trend.toFixed(1)} ${units}\nStandard error: ${se.toFixed(1)} ${units}\nGPT-4 Beta exposure: ${d.GPT4Beta.toFixed(2)} SD`
    };
  })

  const chart = Plot.plot({
    width,
    height: 480,
    marginLeft: 65,
    marginBottom: 55,
    x: {
      label: outcome_trend_is_employment ? "Employment rate (%)" : "Fed median early-career annual wage ($)",
      tickFormat: outcome_trend_is_employment ? ".1f" : "$,.0f",
      ticks: width < 500 ? 4 : 7,
      grid: true
    },
    y: {
      label: outcome_trend_is_employment
        ? "Census employment change (percentage points)"
        : "Census earnings change (log points × 100)",
      grid: true
    },
    color: {
      type: "linear",
      scheme: "ylorrd",
      domain: d3.extent(data, d => d.GPT4Beta),
      label: "GPT-4 Beta exposure (standard deviations)",
      legend: true
    },
    marks: [
      Plot.ruleY([0], {strokeDasharray: "4,4", strokeOpacity: 0.6}),
      Plot.dot(outcome_trend_fields, {
        x: "outcome", y: "trend", fill: "GPT4Beta",
        r: 5, stroke: "currentColor", strokeWidth: 0.5,
        title: "details", tip: {fontSize: 12, lineHeight: 1.3, textPadding: 10}
      })
    ]
  })
  const correlation = pearson_correlation(outcome_trend_fields, d => d.outcome, d => d.trend);
  return with_correlation(chart, correlation, outcome_trend_fields.length, {matched: true});
}
