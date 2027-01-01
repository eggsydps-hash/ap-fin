/** Exact chart palette from PLAN.md Section 5. */
export const CHART_COLORS = [
  "#000000",
  "#FFA8E2",
  "#4490E2",
  "#0057FF",
  "#606060",
  "#EF4639",
  "#DCDCDC",
  "#009FC1",
] as const;

export function pickClientColor(index: number): string {
  const safeIndex = Math.abs(Math.trunc(index)) % CHART_COLORS.length;
  return CHART_COLORS[safeIndex] ?? "#000000";
}
