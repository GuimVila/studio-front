// The same left-hand side of the door at the village mills and the
// larger landmark mill. Leave the doorstep free for the article.
export const sheaves = { x: -3.12, z: 2.98, radius: 0.77 };
type Point = { x: number; y: number; z: number };
export function besideSheaves(player: Point, mill: Point, scale = 1) {
  const x = player.x - mill.x - sheaves.x * scale;
  const z = player.z - mill.z - sheaves.z * scale;
  return Math.abs(player.y - mill.y) < 1.15 && x * x + z * z < (sheaves.radius * scale + 1.65) ** 2;
}

export function learnOven(grain: { oven: boolean; wheat: number }) {
  if (grain.oven) return false;
  grain.oven = true;
  grain.wheat += 2;
  return true;
}

// The crust is golden for a full second. Leaving cancels before any
// wheat changes hands. Waiting for the end guarantees two loaves.
export const bakingSeconds = 4;
export const goldenFrom = 0.56,
  goldenUntil = 0.83;
export function golden(t: number) {
  return t >= goldenFrom && t <= goldenUntil;
}
export function collectBread(grain: { wheat: number }, pantry: { bread: number }, t: number) {
  if (!(grain.wheat >= 2 && t >= goldenFrom && t <= 1)) return 0;
  const count = golden(t) ? 3 : 2;
  grain.wheat -= 2;
  pantry.bread += count;
  return count;
}
