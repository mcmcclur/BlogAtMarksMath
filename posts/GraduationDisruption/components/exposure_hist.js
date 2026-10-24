import {major_tooltip} from "./tooltip.js";
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

export const exposure_measures = new Map([
  ["GPT-4 Beta", "GPT4Beta"],
  ["Core task exposure", "CoreTaskExposure"],
  ["Observed task usage", "ObservedTaskUsage"],
  ["Share in top exposure quintile", "ShareTopExposureQuintile"]
]);

export function make_major_search(data, listId, {showLabel = true, nameKey = "FieldOfDegree"} = {}) {
  const form = document.createElement("form");
  const label = document.createElement("label");
  label.textContent = showLabel ? "Find a major " : "";
  const input = document.createElement("input");
  input.type = "search";
  input.setAttribute("aria-label", "Find a major");
  input.placeholder = "Find a major…";
  input.setAttribute("list", listId);
  input.style.cssText = "width: min(100%, 30rem); padding: 0.4rem; color: inherit; background: transparent; border: 1px solid #888; border-radius: 4px;";
  const suggestions = document.createElement("datalist");
  suggestions.id = listId;
  for (const d of [...data].sort((a, b) => a[nameKey].localeCompare(b[nameKey]))) {
    const option = document.createElement("option");
    option.value = d[nameKey];
    suggestions.append(option);
  }
  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = "Clear";
  clear.style.marginLeft = "0.5rem";
  clear.addEventListener("click", () => {
    input.value = "";
    form.value = "";
    form.dispatchEvent(new Event("input", {bubbles: true}));
    input.focus();
  });
  input.addEventListener("input", () => { form.value = input.value; });
  form.addEventListener("submit", event => event.preventDefault());
  label.append(input);
  form.append(label, suggestions, clear);
  form.value = "";
  return form;
}

export function find_major(data, query) {
  return data.find(d => d.FieldOfDegree.toLowerCase() === query.trim().toLowerCase());
}

export function make_search_status(data, query, kind = "histogram") {
  const selected = find_major(data, query);
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.textContent = selected
    ? `Highlighted: ${selected.FieldOfDegree}. Clear the search to restore all ${kind === "histogram" ? "colors" : "dots"}.`
    : query.trim()
      ? `Choose a matching degree field from the suggestions to highlight it in the ${kind}.`
      : `Search for a major to highlight it. All majors remain in the ${kind}.`;
  return status;
}

/** Build from CSV records and reactive control values (not input DOM nodes).
 * width is Quarto's reactive width, so the plot also updates on resize.
 */
export function make_exposure_hist(data, {
  exposure: exposure_hist_measure = "GPT4Beta",
  outcome: exposure_hist_outcome = "EmploymentCoefficient2024",
  search = "", width = 778, height = 460, legend = true,
  yAxis = undefined, xLabel = undefined, title = undefined,
  marginBottom = 55,
  animate = false
} = {}) {
  const selected_major = find_major(data, search);
  const exposure_hist_label = [...exposure_measures].find(([, key]) => key === exposure_hist_measure)[0]

  const exposure_hist_is_share = exposure_hist_measure === "ShareTopExposureQuintile"

  const exposure_hist_is_employment = exposure_hist_outcome === "EmploymentCoefficient2024"

  const exposure_hist_fields = (() => {
    const binWidth = exposure_hist_is_share ? 0.05 : 0.25;
    const counts = new Map();
    return [...data]
      .sort((a, b) => a[exposure_hist_outcome] - b[exposure_hist_outcome] || a.FieldOfDegreeCode - b.FieldOfDegreeCode)
      .map(d => {
        // Round away floating-point noise at exact bin boundaries.
        const bin = Math.floor(Number((d[exposure_hist_measure] / binWidth).toFixed(10)));
        const base = counts.get(bin) ?? 0;
        counts.set(bin, base + 1);
        const exposure = exposure_hist_is_share
          ? `${(100 * d[exposure_hist_measure]).toFixed(1)}%`
          : `${d[exposure_hist_measure].toFixed(2)} SD`;
        const coefficient = 100 * d[exposure_hist_outcome];
        const units = exposure_hist_is_employment ? "percentage points" : "log points × 100";
        return {
          FieldOfDegreeCode: d.FieldOfDegreeCode,
          x1: bin * binWidth,
          x2: (bin + 1) * binWidth,
          y1: base,
          y2: base + 1,
          coefficient,
          details: `${d.FieldOfDegree}\n${exposure_hist_label}: ${exposure}\n${exposure_hist_is_employment ? "Employment" : "Log earnings"}: ${coefficient.toFixed(1)} ${units}\n2018–2022 graduates: ${d.N2018to2022.toLocaleString("en-US")}`
        };
      });
  })();

  const chart = Plot.plot({
    width,
    height,
    title,
    marginLeft: 52,
    marginBottom,
    x: {
      label: xLabel === undefined
        ? (exposure_hist_is_share ? exposure_hist_label : `${exposure_hist_label} (standard deviations)`)
        : xLabel,
      tickFormat: exposure_hist_is_share ? ".0%" : ".2~f",
      ticks: width < 500 ? 5 : 10
    },
    y: {axis: yAxis, label: "Number of majors", grid: true, tickFormat: "d"},
    color: {
      type: "diverging",
      scheme: "rdbu",
      domain: [-d3.max(exposure_hist_fields, d => Math.abs(d.coefficient)), d3.max(exposure_hist_fields, d => Math.abs(d.coefficient))],
      pivot: 0,
      label: exposure_hist_is_employment
        ? "Employment coefficient (percentage points)"
        : "Earnings coefficient (log points × 100)",
      legend,
      tickFormat: ".1f"
    },
    marks: [
      Plot.rect(exposure_hist_fields, {
        x1: "x1", x2: "x2", y1: "y1", y2: "y2",
        fill: "coefficient",
        fillOpacity: d => !selected_major || d.FieldOfDegreeCode === selected_major.FieldOfDegreeCode ? 1 : 0.2,
        inset: 0.6,
        title: "details",
        tip: major_tooltip(exposure_hist_label)
      }),
      Plot.rect(exposure_hist_fields.filter(d => d.FieldOfDegreeCode === selected_major?.FieldOfDegreeCode), {
        x1: "x1", x2: "x2", y1: "y1", y2: "y2",
        fill: "none", stroke: "currentColor", strokeWidth: 2,
        inset: 0.6, pointerEvents: "none"
      }),
      Plot.ruleY([0])
    ]
  })
  if (animate) {
    // Fill each column bottom to top, moving from left to right.
    const rectangles = [...chart.querySelectorAll('g[aria-label="rect"] rect')]
      .sort((a, b) => +a.getAttribute("x") - +b.getAttribute("x")
        || +b.getAttribute("y") - +a.getAttribute("y"));
    d3.selectAll(rectangles)
      .attr("opacity", 0)
      .transition()
      .delay((d, i) => i * 18)
      .duration(150)
      .attr("opacity", 1);
  }
  return chart;
}
