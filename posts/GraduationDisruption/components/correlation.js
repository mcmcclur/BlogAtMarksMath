// Correlations are descriptive and give each major equal weight.
export function pearson_correlation(data, x, y) {
  const xs = data.map(x);
  const ys = data.map(y);
  const meanX = xs.reduce((a, b) => a + b, 0) / data.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / data.length;
  let cross = 0, xx = 0, yy = 0;
  for (let i = 0; i < data.length; i++) {
    const dx = xs[i] - meanX, dy = ys[i] - meanY;
    cross += dx * dy; xx += dx * dx; yy += dy * dy;
  }
  return xx > 0 && yy > 0 ? cross / Math.sqrt(xx * yy) : NaN;
}

export function with_correlation(chart, correlation, count, {matched = false, regression = false, search = false, compact = false, below = false} = {}) {
    const container = document.createElement("div");
    const summary = document.createElement("p");
    const value = document.createElement("strong");
    value.textContent = `${compact ? "Correlation" : "Pearson’s r"}: ${Number.isFinite(correlation) ? correlation.toFixed(3) : "undefined"}`;
    summary.append(value);
    if (!compact) {
      summary.append(` · ${count} ${matched ? "matched " : ""}majors, equally weighted.`);
      if (regression) summary.append(" The line is a least-squares fit; shading shows its 95% confidence band.");
      if (search) summary.append(" Search highlights a major without changing the fit or correlation.");
    }
    container.append(...(below ? [chart, summary] : [summary, chart]));
    return container;
}
