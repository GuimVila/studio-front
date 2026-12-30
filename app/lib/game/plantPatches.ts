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
// One landscape field for the terrain and the plants. Broken strips of
// upland soil peter out on exposed crests. The low valley stays unchanged.
export function heathCover(x: number, z: number, y: number) {
  if (y <= 33 || y >= 91) return 0;
  const band = Math.min(1, (y - 33) / 17, (91 - y) / 10);
  const relief = .67 + .31 * Math.sin(x * .093 + z * .041 + 1.2 * Math.sin(z * .12))
    + .22 * Math.sin(z * .24 - x * .154) + .18 * Math.sin(z * .53 + x * .3);
  return band * Math.min(1, Math.max(0, relief));
}

export type Heath = "heather" | "broom";
export type Sprout = {
  heath?: Heath;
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
      b = z - bz;
    if(Math.abs(a)>w+d+margin*2 || Math.abs(b)>w+d+margin*2) return false;
    const c = Math.cos(turn),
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

const pitch = 2.22;
type Patch = { i: number; j: number; plants: Sprout[] };

// Only the terrain and season determine what can grow in a cell. Keep
// player distance and the clearings around new buildings out of this step.
function grow(h: Habitat, i: number, j: number, cx: number, cz: number, winter: boolean) {
  const found: Sprout[] = [];
  const moisture = 0.5 + 0.24 * Math.cos(cx * 0.51 + Math.sin(cz * 0.44)) + 0.23 * Math.sin(cz * 0.57 + cx * 0.19);
  if (rand(i, j, 2) > 0.28 + moisture * 0.56) return found;
  const shade = h.woodedAt(cx, cz) > 0.45, bank = h.riverDistance(cx, cz) < 8;
  const kind = species(shade, bank, rand(i, j, 3), winter);
  const log = kind === "dead_tree_trunk";
  const count = log ? 1 : 1 + Math.floor(rand(i, j, 4) * (kind === "fern_02" ? 3 : 5));
  const s = plantSize[kind];
  for (let n = 0; n < count; n++) {
    const a = rand(i, j, 6 + n) * Math.PI * 2,
      r = n ? 0.25 + rand(i, j, 12 + n) * 0.94 : 0;
    const px = cx + r * Math.cos(a), pz = cz + r * Math.sin(a);
    if (h.pathDistance(px, pz) < (log ? 4.4 : 2.27) || h.builtNear(px, pz)) continue;
    const level = h.waterSurfaceAt(px, pz), py = h.surfaceHeight(px, pz);
    if (level !== null && py <= level + 0.06) continue;
    const cover = !shade && !bank && py > 48 ? heathCover(px,pz,py) : 0;
    let heath: Heath | undefined;
    if (cover > .1 && rand(i,j,55+n) < cover * .89) {
      // Neighbouring shoots belong to the same stand. Rounded broom
      // dominates exposed high slopes, heather the lower sheltered land.
      const ridge = (py - 67) * .044 + .39 * Math.sin(cx * .14 - cz * .072);
      heath = rand(i,j,53) < ridge ? "broom" : "heather";
    }
    if (!heath && py > 84) continue;
    const seed = rand(i, j, 23 + n);
    found.push({
      kind, heath, x: px, z: pz, y: py,
      scale: (heath ? .66 + cover * .49 : s) * (0.67 + 0.72 * seed),
      turn: rand(i, j, 31 + n) * Math.PI * 2,
      variant: rand(i, j, 38 + n),
      tint: rand(i, j, 44 + n),
      distance: 0,
    });
  }
  return found;
}

// A fixed-size ring follows the player. A slot belongs to a world cell
// only while both of its coordinates match, even across a train ride.
// Returned distances are scratch values for the current placement pass.
export function plantWindow(h: Habitat, winter: boolean) {
  let side = 0;
  let cells: (Patch | undefined)[] = [];
  return (x: number, z: number, radius: number, boxes: Clearing[]) => {
    const found: Sprout[] = [];
    const span = Math.ceil((radius + 1.4) / pitch);
    const u = Math.round(x / pitch), v = Math.round(z / pitch);
    if (side !== 2 * span + 1) {
      side = 2 * span + 1;
      cells = new Array(side * side);
    }
    for (let i = u - span; i <= u + span; i++)
      for (let j = v - span; j <= v + span; j++) {
        const cx = (i + rand(i, j, 0) - 0.5) * pitch,
          cz = (j + rand(i, j, 1) - 0.5) * pitch;
        if ((cx - x) ** 2 + (cz - z) ** 2 > (radius + 1.4) ** 2) continue;
        const slot = ((i % side + side) % side) * side + (j % side + side) % side;
        let patch = cells[slot];
        if (!patch || patch.i !== i || patch.j !== j) {
          patch = { i, j, plants: grow(h, i, j, cx, cz, winter) };
          cells[slot] = patch;
        }
        for (const p of patch.plants) {
          const distance = Math.hypot(x - p.x, z - p.z);
          if (distance >= radius || cleared(p.x, p.z, boxes, p.kind === "dead_tree_trunk" ? 1.92 : Math.max(.56,p.scale*.42))) continue;
          p.distance = distance;
          found.push(p);
        }
      }
    found.sort((a, b) => a.distance - b.distance);
    return found;
  };
}

export function plantPatches(h: Habitat, x: number, z: number, radius: number, boxes: Clearing[], winter: boolean) {
  return plantWindow(h, winter)(x, z, radius, boxes);
}

// Patches are sorted by distance. If the meadow fills a batch, taper
// against the next plant instead of removing a full-size shrub on a turn.
export function heathEdges(patch: Sprout[], radius: number, capacity: number) {
  let heather = 0, broom = 0;
  const edge = { heather: radius, broom: radius };
  for (const p of patch) {
    if (p.heath === "heather" && heather++ === capacity) edge.heather = p.distance;
    if (p.heath === "broom" && broom++ === capacity) edge.broom = p.distance;
  }
  return edge;
}
