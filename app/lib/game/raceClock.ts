// Round once before separating minutes and seconds. A time of 59.96 s
// belongs to the next minute at the resolution shown by the race HUD.
export function clock(seconds: number) {
  const ticks = Math.max(0, Math.round(seconds * 10));
  const minutes = Math.floor(ticks / 600);
  const rest = Math.floor((ticks % 600) / 10);
  return minutes + ":" + String(rest).padStart(2, "0") + "," + (ticks % 10);
}

export function signed(seconds: number) {
  const tenths = Math.round(Math.abs(seconds) * 10);
  const sign = !tenths ? "" : seconds < 0 ? "−" : "+";
  return sign + Math.floor(tenths / 10) + "," + (tenths % 10) + " s";
}
