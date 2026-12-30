export type OutsideLight = { sun: number; dusk: number; cloud: number };

// Static views are refreshed on entry, waking and significant lighting changes.
// Never issue two extra outdoor passes on every indoor frame.
export function needsOutsideView(last: OutsideLight | null, sun: number, dusk: number, cloud: number) {
  return !last || Math.abs(last.sun - sun) > .22 || Math.abs(last.dusk - dusk) > .35 ||
    Math.abs(last.cloud - cloud) > .36 || (last.sun > .02) !== (sun > .02);
}

// The window is in the west wall, not at the entrance. Aim from the
// outer edge of the building, clear of the farmhouse's attached shed.
export function windowX(x: number, walls: readonly (readonly [number, number, number])[]) {
  let edge = 0;
  for (const [cx, , radius] of walls) edge = Math.min(edge, cx - radius);
  return x + edge - .2;
}
