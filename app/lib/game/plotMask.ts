import type { Clearing } from "./plantPatches";

// Use a small, single-channel occupancy map instead of looping over sixteen
// nearest buildings at every grass vertex. Rebuild only after edits or travel.
export const MASK_SIDE = 512;
export const MASK_SPAN = 128;

export function paintPlots(data: Uint8Array, x: number, z: number, boxes: Clearing[]) {
  const scale = MASK_SIDE / MASK_SPAN;
  data.fill(0);
  let occupied = false;
  for (const [bx, bz, angle, hw, hd] of boxes) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const ex = Math.abs(c) * hw + Math.abs(s) * hd + 0.5,
      ez = Math.abs(s) * hw + Math.abs(c) * hd + 0.5;
    const minX = Math.max(0, Math.floor((bx - ex - x) * scale)),
      minZ = Math.max(0, Math.floor((bz - ez - z) * scale));
    const maxX = Math.min(MASK_SIDE, Math.ceil((bx + ex - x) * scale)),
      maxZ = Math.min(MASK_SIDE, Math.ceil((bz + ez - z) * scale));
    if (minX >= maxX || minZ >= maxZ) continue;
    for (let j = minZ; j < maxZ; j++)
      for (let i = minX; i < maxX; i++) {
        const dx = x + (i + 0.5) / scale - bx,
          dz = z + (j + 0.5) / scale - bz;
        if (Math.abs(dx * c - dz * s) < hw + 0.23 && Math.abs(dx * s + dz * c) < hd + 0.23) {
          data[j * MASK_SIDE + i] = 255;
          occupied = true;
        }
      }
  }
  return occupied;
}

// A 90 m meadow can move 12 m before it needs another survey. Anchor
// compact clusters to the buildings themselves. A blank border keeps
// clamped texture samples outside the window clear. For a larger village
// centre on the player instead, so the clipped edges are out of range.
export function plotWindow(pixels: Uint8Array) {
  const half = MASK_SPAN / 2;
  let plots: Clearing[] = [], cached: Clearing[] = [];
  let cx = Infinity, cz = Infinity;
  const state = {
    x: 0, z: 0, active: false,
    clear(boxes: Clearing[]) {
      plots = boxes;
      cached = [];
      cx = cz = Infinity;
      state.active = false;
    },
    // Return true only if a new image needs to be uploaded.
    follow(x: number, z: number) {
      if (!plots.length || (Math.abs(x-cx) <= 12 && Math.abs(z-cz) <= 12)) return false;
      cx = Math.round(x);
      cz = Math.round(z);
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      const nearby: Clearing[] = [];
      for (const box of plots) {
        const [bx,bz,,w,d] = box;
        const reach = w + d + 1; // either projection, plus rounding and border
        if (Math.abs(bx-cx) > half+reach || Math.abs(bz-cz) > half+reach) continue;
        left = Math.min(left,bx-reach);
        right = Math.max(right,bx+reach);
        top = Math.min(top,bz-reach);
        bottom = Math.max(bottom,bz+reach);
        nearby.push(box);
      }
      state.active = nearby.length > 0;
      if (!state.active) return false;
      if (nearby.every(box => cached.includes(box))) return false;
      const fits = right-left <= MASK_SPAN && bottom-top <= MASK_SPAN;
      state.x = (fits ? Math.round((left+right)*.5) : cx) - half;
      state.z = (fits ? Math.round((top+bottom)*.5) : cz) - half;
      state.active = paintPlots(pixels,state.x,state.z,nearby);
      cached = fits && state.active ? nearby : [];
      return state.active;
    },
  };
  return state;
}
