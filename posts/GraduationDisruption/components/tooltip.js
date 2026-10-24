/** Style Plot's native tooltip, including major names that wrap onto two lines.
 * firstDetail is the label following the name in the tooltip's title text.
 */
export function major_tooltip(firstDetail) {
  return {
    fontSize: 12, lineHeight: 1.3, textPadding: 10,
    render(index, scales, values, dimensions, context, next) {
      const tip = next(index, scales, values, dimensions, context);
      let heading = true;
      for (const span of tip.querySelectorAll("text > tspan")) {
        const text = span.textContent.replace(/\u200b/g, "");
        // The prefix fits on the first line even if the full label wraps.
        if (text.startsWith(firstDetail.slice(0, 16))) heading = false;
        span.setAttribute("font-weight", heading ? "700" : "400");
      }
      return tip;
    }
  };
}
