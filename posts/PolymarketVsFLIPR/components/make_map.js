import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm";
import {computePosition, offset, flip, shift, arrow} from "https://cdn.jsdelivr.net/npm/@floating-ui/dom@1.7.4/+esm";

const MODES = new Set(["winner", "polymarket", "silver", "comparison"]);
const number = value => value === "" || value == null ? NaN : Number(value);
const key = row => String(row.code).padStart(4, "0");
const percent = value => Number.isFinite(value) ? d3.format(".1%")(value) : "Unavailable";

/**
 * Build a standalone map.
 * forecasts: rows of house_2026_comparison_normalized.csv (keep code as text).
 * outcomes: rows of house_2026_outcomes.csv, including uncalled races.
 * Residuals use Democratic win probability minus the binary Democratic outcome.
 * comparison = FLIPR mean-party squared error minus Polymarket's: positive
 * favors Polymarket. Normalized Polymarket prices match the score comparison.
 * Pass polymarketModel: "polymarket" to use raw party prices instead.
 */
export function make_map({topology, forecasts, outcomes, mode = "winner",
  width = 960, height = 610, polymarketModel = "polymarket_normalized",
  invalidation} = {}) {
  if (!MODES.has(mode)) throw new Error(`Unknown shading mode: ${mode}`);
  if (!["polymarket", "polymarket_normalized"].includes(polymarketModel)) {
    throw new Error("Unknown Polymarket probability columns");
  }
  const districts = topojson.feature(topology, topology.objects.districts);
  // GeoPandas exports planar counterclockwise exteriors; D3's spherical
  // convention uses clockwise exteriors for polygons smaller than a hemisphere.
  // Correct each polygon separately, including islands in MultiPolygons.
  for (const feature of districts.features) {
    const polygons = feature.geometry.type === "Polygon"
      ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    for (const rings of polygons) {
      if (d3.geoArea({type: "Polygon", coordinates: rings}) > 2 * Math.PI) {
        rings.forEach(ring => ring.reverse());
      }
    }
  }
  const forecastByCode = new Map(forecasts.map(row => [key(row), row]));
  const outcomeByCode = new Map(outcomes.map(row => [key(row), row]));
  const rows = new Map(districts.features.map(feature => {
    const code = key(feature.properties);
    const forecast = forecastByCode.get(code);
    const outcome = outcomeByCode.get(code);
    const called = number(outcome?.called) === 1 && ["D", "R"].includes(outcome?.winner_party);
    const y = called ? number(outcome.outcome_D) : NaN;
    const silver = ["D", "R"].map(party => number(forecast?.[`silver_${party}_pct`]) / 100);
    const poly = ["D", "R"].map(party => number(forecast?.[`${polymarketModel}_${party}_pct`]) / 100);
    const valid = values => values.every(p => Number.isFinite(p) && p >= 0 && p <= 1);
    const error = probs => valid(probs) && called
      ? ((probs[0] - y) ** 2 + (probs[1] - (1 - y)) ** 2) / 2 : NaN;
    const silverError = error(silver), polyError = error(poly);
    const difference = silverError - polyError;
    return [code, {forecast, outcome, called, y, silver, poly, silverError, polyError, difference}];
  }));

  const container = document.createElement("div");
  container.className = "polysilver-map";
  const legend = d3.select(container).append("div").attr("class", "polysilver-legend");
  const noData = "#aaaeb5";
  const redBlue = d3.scaleDiverging([-1, 0, 1], d3.interpolateRdBu).clamp(true);
  const comparisonColors = d3.schemeBrBG[7];
  const comparisonBands = d3.scaleThreshold([0.001, 0.01, 0.05], [0, 1, 2, 3]);
  const comparisonColor = difference =>
    comparisonColors[3 + Math.sign(difference) * comparisonBands(Math.abs(difference))];
  const value = row => mode === "comparison" ? row.difference
    : row.called ? (mode === "silver" ? row.silver[0] : row.poly[0]) - row.y : NaN;
  const fill = feature => {
    const row = rows.get(key(feature.properties));
    if (mode === "winner") return row.called ? (row.y === 1 ? "#2166ac" : "#b2182b") : noData;
    const v = value(row);
    return Number.isFinite(v) ? (mode === "comparison" ? comparisonColor(v) : redBlue(v)) : noData;
  };
  if (mode === "winner") {
    for (const [color, text] of [["#2166ac", "Democratic winner"], ["#b2182b", "Republican winner"]]) {
      legend.append("span").attr("class", "polysilver-key").append("i").style("background", color);
      legend.append("span").text(text);
    }
  } else if (mode === "comparison") {
    const table = legend.append("div").attr("class", "polysilver-legend-table-wrap")
      .append("table").attr("class", "polysilver-legend-table")
      .attr("aria-label", "Forecast error difference legend").append("tbody");
    const legendRows = [
      ["FLIPR closer", [["≤−0.050", 0], ["−0.050 to −0.010", 1], ["−0.010 to −0.001", 2]]],
      ["Polymarket closer", [["0.001 to 0.010", 4], ["0.010 to 0.050", 5], ["≥0.050", 6]]],
      ["Prediction tossup", [["Within 0.001", 3], ["Undeclared", null], ["", null]]]
    ];
    for (const [heading, cells] of legendRows) {
      const row = table.append("tr");
      row.append("th").attr("scope", "row").text(heading);
      for (const [label, index] of cells) {
        const cell = row.append("td");
        if (!label) continue;
        const swatch = cell.append("span").attr("class", "polysilver-key");
        swatch.append("i").attr("aria-hidden", "true")
          .style("background", index === null ? noData : comparisonColors[index]);
        swatch.append("span").text(label);
      }
    }
  } else {
    const scale = legend.append("div").attr("class", "polysilver-scale");
    scale.append("div").attr("class", "polysilver-gradient")
      .style("background", `linear-gradient(to right, ${d3.range(21).map(i => redBlue(-1 + i / 10)).join(",")})`);
    const labels = scale.append("div").attr("class", "polysilver-scale-labels");
    for (const x of [-1, 0, 1]) labels.append("span").text(d3.format(".0%")(x));
    legend.append("div").attr("class", "polysilver-scale-caption")
      .text("Red: Republican lean relative to outcome · Blue: Democratic lean relative to outcome");
  }
  if (mode !== "comparison") {
    const missing = legend.append("div").attr("class", "polysilver-missing");
    missing.append("i").style("background", noData);
    missing.append("span").text(mode === "winner" ? "Not called" : "Not called or forecast unavailable");
  }

  const projection = d3.geoAlbersUsa().fitExtent([[12, 12], [width - 12, height - 12]], districts);
  const path = d3.geoPath(projection);
  const stateBorders = topojson.mesh(topology, topology.objects.districts,
    (a, b) => a !== b && key(a.properties).slice(0, 2) !== key(b.properties).slice(0, 2));
  const nationBorder = topojson.mesh(topology, topology.objects.districts, (a, b) => a === b);
  const viewport = d3.select(container).append("div").attr("class", "polysilver-viewport");
  const svg = viewport.append("svg").attr("viewBox", [0, 0, width, height])
    .attr("role", "group").attr("aria-label", "2026 US House districts. Focus or hover over a district for details.");
  const map = svg.append("g");
  // Raising a district stays within this layer, below state/nation outlines.
  const districtLayer = map.append("g").attr("class", "polysilver-districts");
  const tooltip = d3.select(container).append("div").attr("class", "polysilver-tooltip")
    .attr("role", "tooltip").attr("hidden", true);
  const tooltipArrow = tooltip.append("svg").attr("class", "polysilver-tooltip-arrow")
    .attr("viewBox", "0 0 12 7").attr("aria-hidden", "true");
  tooltipArrow.append("path").attr("d", "M0.5 0 L6 6 L11.5 0");
  let active = null, positionVersion = 0;
  let hoverTimer;
  let pointerPosition;
  function rememberPointer(event) {
    pointerPosition = {x: event.clientX, y: event.clientY};
  }
  function hide() {
    clearTimeout(hoverTimer);
    districtLayer.selectAll(".polysilver-district").attr("stroke-width", 0.4);
    active = null;
    positionVersion++;
    tooltip.attr("hidden", true);
  }
  function describe(feature) {
    const row = rows.get(key(feature.properties));
    const title = row.forecast?.district_id || feature.properties.district_id;
    const lines = [title, row.called ? `Winner: ${row.y === 1 ? "Democratic" : "Republican"}` : "Not yet called",
      `FLIPR Democratic win probability: ${percent(row.silver[0])}`,
      `Polymarket Democratic win probability: ${percent(row.poly[0])}`];
    if (row.called) {
      if (mode === "silver" || mode === "polymarket") {
        lines.push(`Forecast − outcome: ${Number.isFinite(value(row)) ? d3.format("+.1f")(100 * value(row)) + " percentage points" : "Unavailable"}`);
      }
      if (mode === "comparison" && Number.isFinite(row.difference)) {
        lines.push(`FLIPR squared error: ${d3.format(".4f")(row.silverError)}`,
          `Polymarket squared error: ${d3.format(".4f")(row.polyError)}`,
          `FLIPR − Polymarket error: ${d3.format("+.4f")(row.difference)}`);
      }
    }
    return lines;
  }
  function show(event, feature) {
    clearTimeout(hoverTimer);
    // Match the reference: reset other widths, thicken this district, then raise.
    // Stroke color stays the same before, during, and after interaction.
    districtLayer.selectAll(".polysilver-district").attr("stroke-width", 0.4);
    d3.select(event.currentTarget).attr("stroke-width", 2).raise();
    active = event.currentTarget;
    const version = ++positionVersion;
    if (event.type === "pointerenter") {
      rememberPointer(event);
      tooltip.attr("hidden", true);
      hoverTimer = setTimeout(() => showTooltip(feature, version, pointerPosition), 300);
    } else {
      const point = event.type === "pointerdown" || (event.type === "click" && event.detail > 0)
        ? {x: event.clientX, y: event.clientY} : null;
      showTooltip(feature, version, point);
    }
  }
  async function showTooltip(feature, version, point) {
    tooltip.selectAll("div").data(describe(feature)).join("div").text(d => d);
    tooltip.attr("hidden", null);
    const reference = point ? {
      contextElement: active,
      getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0)
    } : active;
    const {x, y, placement, middlewareData} = await computePosition(reference, tooltip.node(), {
      strategy: "fixed", placement: "top", middleware: [offset(point ? 16 : 8), flip(), shift({padding: 10}), arrow({element: tooltipArrow.node(), padding: 6})]
    });
    if (version !== positionVersion || !active) return;
    tooltip.style("left", `${x}px`).style("top", `${y}px`);
    tooltip.attr("data-placement", placement);
    tooltipArrow.style("left", `${middlewareData.arrow.x}px`);
  }
  const districtPaths = districtLayer.selectAll(".polysilver-district").data(districts.features).join("path")
    .attr("class", "polysilver-district")
    .attr("d", path).attr("fill", fill).attr("stroke", "#000").attr("stroke-width", 0.4)
    .attr("vector-effect", "non-scaling-stroke").attr("tabindex", 0)
    .attr("aria-label", feature => describe(feature).join(". "))
    .on("pointerenter", show).on("pointermove", rememberPointer).on("pointerdown", show).on("pointerleave", hide).on("focus", show).on("blur", hide)
    .on("click", show).on("keydown", event => { if (event.key === "Escape") hide(); });
  for (const [name, geometry, strokeWidth] of [
    ["state", stateBorders, 1],
    ["nation", nationBorder, 2]
  ]) {
    map.append("path").datum(geometry).attr("class", `polysilver-${name}-boundary`)
      .attr("d", path).attr("fill", "none").attr("stroke", "#000")
      .attr("stroke-width", strokeWidth).attr("stroke-linejoin", "round")
      .attr("vector-effect", "non-scaling-stroke")
      .attr("pointer-events", "none").attr("aria-hidden", "true");
  }
  // D3 handles wheel, pinch, double-click, and drag gestures.
  const zoom = d3.zoom().scaleExtent([1, 8]).extent([[0, 0], [width, height]])
    .translateExtent([[0, 0], [width, height]]).duration(350)
    .on("zoom", event => { hide(); map.attr("transform", event.transform); });
  svg.call(zoom);
  const controls = viewport.append("div").attr("class", "polysilver-zoom")
    .attr("role", "group").attr("aria-label", "Map zoom");
  for (const [symbol, label, factor] of [["+", "Zoom in", 1.6], ["−", "Zoom out", 1 / 1.6]]) {
    const button = controls.append("button").attr("type", "button")
      .attr("aria-label", label).attr("title", label)
      .on("click", () => svg.transition().duration(350).call(zoom.scaleBy, factor));
    const icon = button.append("svg").attr("viewBox", "0 0 16 16")
      .attr("aria-hidden", "true").attr("focusable", "false")
      .attr("fill", "none").attr("stroke", "currentColor")
      .attr("stroke-width", 1.8).attr("stroke-linecap", "round");
    icon.append("line").attr("x1", 3).attr("x2", 13).attr("y1", 8).attr("y2", 8);
    if (symbol === "+") icon.append("line").attr("x1", 8).attr("x2", 8).attr("y1", 3).attr("y2", 13);
  }
  window.addEventListener("scroll", hide, true);
  window.addEventListener("resize", hide);
  container.dispose = () => {
    svg.interrupt();
    hide(); window.removeEventListener("scroll", hide, true); window.removeEventListener("resize", hide);
  };
  if (invalidation) invalidation.then(container.dispose);
  return container;
}
