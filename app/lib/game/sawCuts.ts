// Each stroke crosses the entire board in both directions. Use the same
// displayed sample to draw the tooth and grade a press, even at low FPS.
export const sawMarks = [0.24, 0.52, 0.8] as const;
export const sawWindow = [0.11, 0.09, 0.075] as const;
export const sawPeriod = 3900;

export function sawPosition(elapsedMs: number) {
  const phase = (elapsedMs % sawPeriod) / sawPeriod;
  return 1 - Math.abs(phase * 2 - 1);
}

export function gradeCut(index: number, position: number) {
  const mark = sawMarks[index],
    width = sawWindow[index];
  if (mark === undefined || !width || !Number.isFinite(position)) return 0;
  const delta = Math.abs(position - mark);
  return delta > width + 1e-8 ? 0 : Math.round(100 - (50 * delta) / width);
}

export function sawRecord(value: unknown) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 150 &&
    value <= 300
    ? value
    : 0;
}
