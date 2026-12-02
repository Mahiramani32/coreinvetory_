// Colors used by the charts. Keep these in sync with the CSS variables at the top of index.css.
export const palette = {
  hull: "#0b1a20",
  deck: "#112730",
  shelf: "#183440",
  seam: "#2a4855",
  seamSoft: "#1c3641",
  chalk: "#ece8da",
  dust: "#92a9b1",
  faint: "#7a9299",
  tape: "#6cb4ff",
  tapeDim: "#2f5670",
  ok: "#5ad4a2",
  low: "#f2b134",
  out: "#ff6b6b",
};

export const tooltipStyle = {
  contentStyle: {
    background: palette.shelf,
    border: `1px solid ${palette.seam}`,
    borderRadius: 8,
    color: palette.chalk,
    fontSize: 14,
  },
  labelStyle: { color: palette.dust, marginBottom: 4 },
  itemStyle: { color: palette.chalk },
};

export const axisProps = {
  stroke: palette.seam,
  tick: { fill: palette.dust, fontSize: 12 },
  tickLine: false,
};
