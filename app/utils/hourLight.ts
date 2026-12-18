// The light of the hour in the studio (Riells i Viabrea): dawn, day, dusk and night.
// The home's door shows it whole; every other page takes it as a faint tint of its background.
type HourLight = { from: number; bg: string; sun: string; tint: string };

const HOUR_LIGHT: HourLight[] = [
  { from: 0, bg: "#0d0e14", sun: "rgb(60 70 120 / 0.35)", tint: "#6f7fd0" },
  { from: 6, bg: "#1b1820", sun: "rgb(214 128 92 / 0.7)", tint: "#d6805c" },
  { from: 9, bg: "#2a2a30", sun: "rgb(240 214 170 / 0.25)", tint: "#e8c48a" },
  { from: 14, bg: "#2c2b2f", sun: "rgb(240 224 196 / 0.22)", tint: "#e8cfa0" },
  { from: 19, bg: "#1e1618", sun: "rgb(226 120 60 / 0.75)", tint: "#e2783c" },
  { from: 21, bg: "#111219", sun: "rgb(90 80 140 / 0.35)", tint: "#8a7fd0" },
];

/** The hour (0–23) at the studio right now. */
export function studioHour(now = new Date()): number {
  return Number(now.toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false })) % 24;
}

/** The CSS custom properties for one hour; they live on <html> (see plugins/hour-light.client.ts). */
export function hourLightVars(hour: number): Record<string, string> {
  const light = [...HOUR_LIGHT].reverse().find((l) => l.from <= hour) ?? HOUR_LIGHT[0]!;
  return {
    "--hour-bg": light.bg,
    "--hour-sun": light.sun,
    "--hour-tint": light.tint,
    "--hour-x": `${10 + (80 * hour) / 24}%`,
  };
}
