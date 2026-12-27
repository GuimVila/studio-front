// A world grid follows the camera. Each cell has its own seeds so overlap
// is identical when approaching a patch from another direction.
export type Clearing = [number, number, number, number, number];
export type Habitat = {
  pathDistance: (x: number, z: number) => number;
  riverDistance: (x: number, z: number) => number;
  woodedAt: (x: number, z: number) => number;
  builtNear: (x: number, z: number) => boolean;
  waterSurfaceAt: (x: number, z: number) => number | null;
  surfaceHeight: (x: number, z: number) => number;
};
export const plants = [
  "fern_02",
  "periwinkle_plant",
  "nettle_plant",
  "weed_plant_02",
  "shrub_03",
  "dandelion_01",
  "dead_tree_trunk",
] as const;
export type Plant = (typeof plants)[number];
export type Sprout = {
  kind: Plant;
  x: number;
  z: number;
  y: number;
  turn: number;
  scale: number;
  variant: number;
  tint: number;
  distance: number;
};
const rand = (i: number, j: number, k: number) => {
  let n = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(k, 2246822507);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export function cleared(x: number, z: number, boxes: Clearing[], margin = 0.13) {
  return boxes.some(([bx, bz, turn, w, d]) => {
    const a = x - bx,
      b = z - bz,
      c = Math.cos(turn),
      s = Math.sin(turn);
    return Math.abs(a * c - b * s) < w + margin && Math.abs(a * s + b * c) < d + margin;
  });
}

const plantSize: Record<Plant, number> = {
  fern_02: 1.81,
  periwinkle_plant: 1.45,
  nettle_plant: 2.54,
  shrub_03: 1.63,
  dead_tree_trunk: 0.84,
  dandelion_01: 2.08,
  weed_plant_02: 2.08,
};

function species(shade: boolean, bank: boolean, pick: number, winter: boolean): Plant {
  if (shade) {
    if (pick < 0.047) return "dead_tree_trunk";
    if (pick < 0.43) return "fern_02";
    if (pick < 0.67) return "periwinkle_plant";
    if (pick < 0.86) return "nettle_plant";
    return "shrub_03";
  }
  if (bank) return pick < 0.6 ? "nettle_plant" : "fern_02";
  if (pick < 0.28) return "shrub_03";
  if (pick < 0.54) return "weed_plant_02";
  return pick < (winter ? 0.64 : 0.84) ? "dandelion_01" : "periwinkle_plant";
}

export function plantPatches(h: Habitat, x: number, z: number, radius: number, boxes: Clearing[], winter: boolean) {
  const found: Sprout[] = [];
  const pitch = 2.22,
    span = Math.ceil((radius + 1.4) / pitch),
    u = Math.round(x / pitch),
    v = Math.round(z / pitch);
  for (let i = u - span; i <= u + span; i++)
    for (let j = v - span; j <= v + span; j++) {
      const cx = (i + rand(i, j, 0) - 0.5) * pitch,
        cz = (j + rand(i, j, 1) - 0.5) * pitch;
      if ((cx - x) ** 2 + (cz - z) ** 2 > (radius + 1.4) ** 2) continue;
      const wood = h.woodedAt(cx, cz),
        bank = h.riverDistance(cx, cz) < 8;
      const shade = wood > 0.45,
        moisture = 0.5 + 0.24 * Math.cos(cx * 0.51 + Math.sin(cz * 0.44)) + 0.23 * Math.sin(cz * 0.57 + cx * 0.19);
      if (rand(i, j, 2) > 0.28 + moisture * 0.56) continue;
      const pick = rand(i, j, 3);
      const kind = species(shade, bank, pick, winter);
      const log = kind === "dead_tree_trunk";
      const count = log ? 1 : 1 + Math.floor(rand(i, j, 4) * (kind === "fern_02" ? 3 : 5));
      const s = plantSize[kind];
      for (let n = 0; n < count; n++) {
        const a = rand(i, j, 6 + n) * Math.PI * 2,
          r = n ? 0.25 + rand(i, j, 12 + n) * 0.94 : 0;
        const px = cx + r * Math.cos(a),
          pz = cz + r * Math.sin(a),
          distance = Math.hypot(x - px, z - pz);
        if (
          distance >= radius ||
          h.pathDistance(px, pz) < (log ? 4.4 : 2.27) ||
          h.builtNear(px, pz) ||
          cleared(px, pz, boxes, log ? 1.52 : 0.2)
        )
          continue;
        const level = h.waterSurfaceAt(px, pz),
          py = h.surfaceHeight(px, pz);
        if (py > 84 || (level !== null && py <= level + 0.06)) continue;
        const seed = rand(i, j, 23 + n);
        found.push({
          kind,
          x: px,
          z: pz,
          y: py,
          scale: s * (0.67 + 0.72 * seed),
          turn: rand(i, j, 31 + n) * Math.PI * 2,
          variant: rand(i, j, 38 + n),
          tint: rand(i, j, 44 + n),
          distance,
        });
      }
    }
  found.sort((a, b) => a.distance - b.distance);
  return found;
}
