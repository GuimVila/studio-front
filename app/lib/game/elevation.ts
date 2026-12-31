import survey from "./montseny.json";

// ICGC Terrain RGB (CC BY 4.0), resampled by scripts/montseny-dem.py.
// Decode once outside the tile loop. No elevation requests during play.
const { step, width, height } = survey;
const metres = new Uint16Array(width * height);
{
  const bytes = atob(survey.metres);
  if (bytes.length !== metres.length * 2) throw new Error("Incomplete Montseny elevation grid");
  for (let i = 0; i < metres.length; i++) {
    metres[i] = bytes.charCodeAt(2 * i) | (bytes.charCodeAt(2 * i + 1) << 8);
  }
}

// The north-west corner of the projection is (-1300,-1000). Edge tiles
// sometimes sample beyond the playable rectangle when computing normals.
export function terrainMetres(x: number, z: number) {
  const u = Math.max(0, Math.min(width - 1, (width - 1) / 2 + x / step));
  const v = Math.max(0, Math.min(height - 1, (height - 1) / 2 + z / step));
  const col = Math.min(width - 2, Math.floor(u));
  const row = Math.min(height - 2, Math.floor(v));
  const k = row * width + col, a = u - col, b = v - row;
  const north = metres[k]! * (1 - a) + metres[k + 1]! * a;
  const south = metres[k + width]! * (1 - a) + metres[k + width + 1]! * a;
  return north * (1 - b) + south * b;
}

// Positive on shaded north-facing slopes. Sample the survey, independent
// of small cuts made for tracks, village floors and river banks.
export function northAspect(x: number, z: number) {
  const rise = terrainMetres(x, z + step) - terrainMetres(x, z - step);
  return Math.max(-1, Math.min(1, rise / 72));
}
