/**
 * Chart palette (validated for colour-vision deficiency on white: plum,
 * magenta, amber, blue, green pass adjacent-pair separation). Categorical order is fixed so the same series keeps the
 * same colour across pages. Plum and magenta lead (brand), then hues chosen
 * to stay distinguishable next to them.
 */
export const CHART = {
  plum: "#7B3375",
  magenta: "#D6338F",
  amber: "#C98A00",
  blue: "#2A5DB0",
  green: "#12805C",
  teal: "#0F7C8A",
  rose: "#E26A9A",
  slate: "#8A7B86",
  grid: "#EFE6EC",
  axis: "#8C7D88",
};

export const CATEGORICAL = [
  CHART.plum,
  CHART.magenta,
  CHART.amber,
  CHART.blue,
  CHART.green,
  CHART.teal,
  CHART.rose,
  CHART.slate,
];

/** Status colours for good / watch / bad series. */
export const STATUS_COLORS = {
  good: "#12805C",
  watch: "#E0A100",
  bad: "#C4320A",
  neutral: "#B9AAB4",
};

export const axisProps = {
  tick: { fill: CHART.axis, fontSize: 12 },
  axisLine: false,
  tickLine: false,
} as const;
