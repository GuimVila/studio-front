import type { Clearing } from "./plantPatches";

// Use a small, single-channel occupancy map instead of looping over sixteen
// nearest buildings at every grass vertex. Rebuild only after edits or travel.
export const MASK_SIDE = 512;
export const MASK_SPAN = 128;

export function paintPlots(data: Uint8Array, x: number, z: number, boxes: Clearing[]) {
  const scale = MASK_SIDE / MASK_SPAN;
  data.fill(0);
  for (const [bx, bz, angle, hw, hd] of boxes) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const ex = Math.abs(c) * hw + Math.abs(s) * hd + 0.5,
      ez = Math.abs(s) * hw + Math.abs(c) * hd + 0.5;
    const minX = Math.max(0, Math.floor((bx - ex - x) * scale)),
      minZ = Math.max(0, Math.floor((bz - ez - z) * scale));
    const maxX = Math.min(MASK_SIDE, Math.ceil((bx + ex - x) * scale)),
      maxZ = Math.min(MASK_SIDE, Math.ceil((bz + ez - z) * scale));
    for (let j = minZ; j < maxZ; j++)
      for (let i = minX; i < maxX; i++) {
        const dx = x + (i + 0.5) / scale - bx,
          dz = z + (j + 0.5) / scale - bz;
        if (Math.abs(dx * c - dz * s) < hw + 0.23 && Math.abs(dx * s + dz * c) < hd + 0.23) data[j * MASK_SIDE + i] = 255;
      }
  }
}
