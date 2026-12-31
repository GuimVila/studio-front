import * as T from "three";
import type { Clearing } from "./plantPatches";
import type { Textile } from "./weaves";
import type { BuildMaterials } from "./building";

// Keep one drawable per material and building stage. All the joinery, individual
// stones and boards of a stage can then share its animation and ghost material.
class Batch {
  private grain: boolean;
  constructor(grain = false) { this.grain = grain; }
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  add(g: T.BufferGeometry, x: number, y: number, z: number, shade = 1, tint = 0xffffff) {
    const base = this.positions.length / 3;
    const c = new T.Color(tint).multiplyScalar(shade);
    const p = g.getAttribute("position"),
      n = g.getAttribute("normal"),
      uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z);
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.uvs.push(uv.getX(i), uv.getY(i));
      this.colors.push(c.r, c.g, c.b);
    }
    const idx = g.index;
    for (let i = 0; i < (idx?.count ?? p.count); i++) this.indices.push(base + (idx ? idx.getX(i) : i));
    g.dispose();
  }

  block(w: number, h: number, d: number, x: number, y: number, z: number, shade = 1, r = 0.012, tint = 0xffffff, seed = 0) {
    // Chamfer the edges with a constant radius independent of beam length.
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3);
    const p = g.getAttribute("position"),
      normal = g.getAttribute("normal"),
      uv = g.getAttribute("uv");
    const a = new T.Vector3(),
      b = new T.Vector3(),
      size = new T.Vector3(w, h, d).multiplyScalar(0.5);
    r = Math.min(r, w * 0.23, h * 0.23, d * 0.23);
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i);
      for (const k of ["x", "y", "z"] as const) {
        const sign = Math.sign(a[k]),
          inset = Math.abs(a[k]) < size[k] * 0.6;
        b[k] = sign * (size[k] - r);
        a[k] = inset ? 0 : sign;
      }
      a.normalize();
      const xx = b.x + r * a.x,
        yy = b.y + r * a.y,
        zz = b.z + r * a.z;
      // The projections keep a real scale across short joints and long boards.
      uv.setXY(
        i,
        (Math.abs(normal.getX(i)) > 0.5 ? zz : xx) * 0.5 + x * 0.29 + seed,
        (Math.abs(normal.getY(i)) > 0.5 ? zz : yy) * 0.5 + z * 0.37 + seed * 0.57,
      );
      if (this.grain) {
        // Nine strips of wood in the source map. Keep each rail or board
        // inside one strip, even after turning or moving the furniture.
        const plank = Math.floor(Math.abs(13*x + 7*y + 23*z + seed*37)) % 9;
        const across = w>=h && w>=d ? (Math.abs(normal.getY(i))>.5 ? zz : yy)
          : h>=d ? (Math.abs(normal.getX(i))>.5 ? zz : xx) : (Math.abs(normal.getY(i))>.5 ? xx : yy);
        const length = w>=h && w>=d ? xx : h>=d ? yy : zz;
        uv.setXY(i, (plank+.5)/9 + across*.32, length*.43 + seed + .21*plank);
      }
      p.setXYZ(i, xx, yy, zz);
      normal.setXYZ(i, a.x, a.y, a.z);
    }
    this.add(g, x, y, z, shade, tint);
  }

  mesh(material: T.Material) {
    const g = new T.BufferGeometry();
    for (const [key, arr, dim] of [
      ["position", this.positions, 3],
      ["normal", this.normals, 3],
      ["color", this.colors, 3],
      ["uv", this.uvs, 2],
    ] as const)
      g.setAttribute(key, new T.Float32BufferAttribute(arr, dim));
    g.setIndex(this.indices);
    return new T.Mesh(g, material);
  }
}

const tints = new WeakMap<T.Material, T.Material>();
function tinted(source: T.Material) {
  let m = tints.get(source);
  if (!m) {
    m = source.clone();
    m.vertexColors = true;
    m.onBeforeCompile = source.onBeforeCompile;
    m.customProgramCacheKey = source.customProgramCacheKey;
    tints.set(source, m);
  }
  return m;
}

const linen = new T.MeshStandardMaterial({ roughness: 0.96, vertexColors: true, side: T.DoubleSide });
let tartan: T.MeshStandardMaterial | undefined;
function wool() {
  if (tartan) return tartan;
  const n = 256,
    data = new Uint8Array(n * n * 4);
  function stripe(t: number) {
    const a = Math.abs(t - 128);
    return a < 3 || (a > 32 && a < 36)
      ? 0xf0cd91
      : a < 19
        ? 0xa9452f
        : a < 25 || a > 115
          ? 0x203438
          : a > 70 && a < 90
            ? 0x668782
            : 0x325254;
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = stripe(i),
        v = stripe(j);
      const thread = Math.sin(i * 129 + j * 79) * 0.035 + Math.cos((i + j) * 1.57) * 0.064;
      const amount = 0.5 + ((i - j) & 2 ? 0.16 : -0.16);
      const k = (j * n + i) * 4;
      for (let l = 0; l < 3; l++) {
        const shift = 16 - 8 * l;
        data[k + l] = Math.min(255, (((u >> shift) & 255) * amount + ((v >> shift) & 255) * (1 - amount)) * (1 + thread));
      }
      data[k + 3] = 255;
    }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.colorSpace = T.SRGBColorSpace;
  map.needsUpdate = true;
  tartan = new T.MeshStandardMaterial({ map, roughness: 0.97, vertexColors: true, side: T.DoubleSide });
  return tartan;
}

function fabric(nx: number, nz: number, point: (u: number, v: number) => [number, number, number]) {
  const geo = new T.PlaneGeometry(1, 1, nx, nz);
  const p = geo.getAttribute("position"),
    uv = geo.getAttribute("uv");
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i);
    p.setXYZ(i, ...point(u, v));
    uv.setXY(i, u * 3.1, v * 2.7);
  }
  geo.computeVertexNormals();
  return geo;
}

export const BED_TOP = 0.71;
export function makeBed(m: Pick<BuildMaterials, "planks">) {
  const frame = new Batch(),
    cloth = new Batch(),
    cover = new Batch();
  // Recessed rails, raised headboard, pegged uprights, footboard and caps.
  for (const x of [-0.815, 0.815]) {
    frame.block(0.105, 0.205, 2.52, x, 0.365, 0, 1.15);
    frame.block(0.134, 0.04, 2.52, x, 0.466, 0, 1.42);
    for (const z of [-1.25, 1.25]) {
      const h = z < 0 ? 1.12 : 0.59;
      frame.block(0.128, h, 0.14, x, h / 2, z, 1.13);
      frame.block(0.154, 0.05, 0.16, x, h + 0.012, z, 1.55);
      frame.block(0.07, 0.12, 0.02, x, 0.36, z + Math.sign(z) * 0.072, 0.48);
      for (const y of [0.33, 0.39]) frame.add(new T.SphereGeometry(0.014, 8, 5), x, y, z + Math.sign(z) * 0.083, 0.9, 0xc58b45);
    }
  }
  for (let i = 0; i < 8; i++) frame.block(0.182, 0.6, 0.078, (i - 3.5) * 0.188, 0.74, -1.265, 1.16 + 0.13 * Math.cos(i * 13.9));
  for (const z of [-1.25, 1.25]) frame.block(1.53, 0.245, 0.097, 0, 0.4, z, 1.08);
  frame.block(1.62, 0.08, 0.14, 0, 1.047, -1.26, 1.44);
  frame.block(1.55, 0.058, 0.116, 0, 0.541, 1.25, 1.44);
  frame.block(1.56, 0.066, 2.41, 0, 0.427, 0, 0.88);
  cloth.block(1.59, 0.23, 2.41, 0, 0.561, 0, 1, 0.079, 0xe2caa5);
  cloth.block(1.596, 0.017, 2.418, 0, 0.565, 0, 1, 0.006, 0xb19879);
  // A pair of linen panels sewn at the perimeter with pinched corners and a
  // slight depression in the stuffing. Piping follows the actual sewn edge.
  const cushion = (u: number, v: number, side: number): [number, number, number] => {
    const a = u * 2 - 1,
      b = v * 2 - 1;
    const body = Math.pow(Math.max(0, (1 - a * a) * (1 - b * b)), 0.52);
    const fold = 0.013 * Math.sin(23 * a + 3 * b) * b ** 6 + 0.009 * Math.sin(19 * b - 4 * a) * a ** 6;
    const x = 0.602 * a * (1 - 0.067 * b ** 6) + 0.026 * Math.cos(b * 2.1);
    const z = 0.257 * b * (1 - 0.098 * a ** 6) + a * 0.027;
    const height = side > 0 ? 0.164 * body - 0.052 * Math.exp(-a * a * 11 - b * b * 5) : -0.076 * body;
    return [x, 0.766 + height + fold - 0.066 * z, z - 0.899];
  };
  for (const sign of [-1, 1])
    cloth.add(
      fabric(28, 16, (a, b) => cushion(a, b, sign)),
      0,
      0,
      0,
      1,
      0xfff0d7,
    );
  const rim: T.Vector3[] = [];
  for (let i = 0; i < 80; i++) {
    const t = (i % 20) / 20;
    rim.push(
      new T.Vector3(...cushion(i < 20 ? t : i < 40 ? 1 : i < 60 ? 1 - t : 0, i < 20 ? 0 : i < 40 ? t : i < 60 ? 1 : 1 - t, 1)),
    );
  }
  cloth.add(new T.TubeGeometry(new T.CatmullRomCurve3(rim, true), 84, 0.007, 5, true), 0, 0, 0, 1, 0xc59d6d);
  // A woollen cover falling over the rails, folded back at the head end.
  function blanket(u: number, v: number): [number, number, number] {
    const a = u * 2 - 1,
      edge = Math.max(0, (Math.abs(a) - 0.76) / 0.24);
    const drop = Math.pow(edge, 1.52);
    const folds = Math.sin(v * 17 + a) * 0.014 + Math.sin(v * 31 + u * 7) * 0.006;
    const x = a * 0.986 - Math.sign(a) * 0.093 * drop + folds * drop;
    const z = -0.522 + 1.691 * v + 0.02 * Math.sin(a * 5 + v);
    return [x, BED_TOP + 0.018 * Math.cos(8 * a + v * 3) + folds - 0.365 * drop - 0.093 * v ** 14, z];
  }
  cover.add(fabric(40, 24, blanket), 0, 0, 0);
  cloth.add(
    fabric(40, 8, (u, v) => {
      const [x, y, z] = blanket(u, v * 0.102);
      return [x * 1.013, y + 0.016 + 0.033 * Math.sin(v * Math.PI), z - 0.021];
    }),
    0,
    0,
    0,
    1,
    0xf6e3bc,
  );
  const bedding = new T.Group();
  const blanketMesh = cover.mesh(wool());
  blanketMesh.name = "Woven blanket";
  bedding.add(cloth.mesh(linen), blanketMesh);
  return { frame: frame.mesh(tinted(m.planks)), bedding };
}

// Furniture in the farmhouse has a horizontal parent scale. Keep the same
// mattress height and pillow position as the bed built in the valley.
export function roomBed(planks: T.Material, roomScale: number) {
  const bed = new T.Group();
  const { frame, bedding } = makeBed({ planks });
  bed.add(frame, bedding);
  bed.scale.set(.87 / roomScale, 1, 1 / roomScale);
  bed.traverse(o => {
    if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return bed;
}

export const CABIN_FLOOR = 0.48;
export const STEP_RUN = 0.365;
export const STEP_COUNT = 3;
export const STEP_RISE = CABIN_FLOOR / STEP_COUNT;
export const TOP_EDGE = 4.56;

// Lip distances are measured from wall centre lines. The landing belongs
// to an existing build stage, like the plinth under it.
export const CABIN_HOME = {
  w: 6.75, d: 8.1, lipX: .23, lipZ: .206, depth: 2.05,
  floor: CABIN_FLOOR, edge: TOP_EDGE, landing: .30, minSteps: STEP_COUNT, floorStage: 6, stairStage: 2,
};
export const STONE_HOME = {
  w: 9.45, d: 10.8, lipX: .65, lipZ: .4, depth: 2.4,
  floor: .17, edge: 6.3, landing: .96, minSteps: 1, floorStage: 5, stairStage: 5,
};
export type HomePlan = typeof CABIN_HOME;

export function homeGround(home: HomePlan, x: number, z: number, rot: number, height: (x: number, z: number) => number) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const at = (u: number, v: number) => height(x + c*u + s*v, z - s*u + c*v);
  let high = -Infinity, low = Infinity;
  function sample(u: number, v: number) {
    const h = at(u, v);
    high = Math.max(high, h);
    low = Math.min(low, h);
  }
  // Keep the original floor datum, including on old saves with furniture.
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) sample(i*home.w/4, j*home.d/4);
  const y = high + .02;
  // Trace both pairs of outer edges at intervals of at most half a metre.
  // A diagonal embankment can pass between all four cardinal probes.
  const a = home.w/2 + home.lipX, b = home.d/2 + home.lipZ;
  const nx = Math.ceil(4*a), nz = Math.ceil(4*b);
  for (let i = 0; i <= nx; i++) {
    const u = a*(2*i/nx-1);
    sample(u, -b);
    sample(u, b);
  }
  for (let j = 1; j < nz; j++) {
    const v = b*(2*j/nz-1);
    sample(-a, v);
    sample(a, v);
  }
  return { y, slope: high - low, drop: y - low };
}

export function supportedHome(home: HomePlan, ground: ReturnType<typeof homeGround>) {
  // Leave some buried stone even between samples on the downhill side.
  return Math.max(ground.slope, ground.drop) <= home.depth - .1;
}

// A saved building may predate the slope check. Keep its elevation, paid
// stages, stairs and floor. Only extend the plain masonry below the sill.
export function underpinHome(group: T.Group, home: HomePlan, drop: number) {
  const extra = Math.max(0, drop + .1 - home.depth);
  if (!extra && !group.userData.underpinned) return;
  group.userData.underpinned = extra > 0;
  group.traverse(mesh => {
    if (!(mesh instanceof T.Mesh) || mesh.name !== "Buried footing") return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    const scale = 1 + extra / (max.y - min.y);
    mesh.position.y += (mesh.scale.y - scale) * max.y;
    mesh.scale.y = scale;
  });
}

// Limit the flight to 5.11 m beyond the landing, even on steep sites in
// existing saves. Beyond fifteen steps shorten the going, not the rise.
const FULL_RUN_TREADS = 15;
const MAX_TREADS = 20;
const going = (count: number) => STEP_RUN * (FULL_RUN_TREADS - 1) / Math.max(FULL_RUN_TREADS - 1, count - 1);
const stairGeometries = new Map<HomePlan, Map<number, T.BufferGeometry>>();

export const stairEnd = (count: number, home = CABIN_HOME) => home.edge + Math.min(FULL_RUN_TREADS - 1, count - 1) * STEP_RUN;

// A saved home may already have a long stair flight. Never cache its
// length as the width of the whole buildable apron on both sides.
export function cabinHalf(group: T.Group): [number, number] {
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  const bounds = new T.Box3(), box = new T.Box3(), local = new T.Matrix4();
  group.traverse(mesh => {
    if (!(mesh instanceof T.Mesh) || mesh.name === "Entrance treads") return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    local.multiplyMatrices(inverse,mesh.matrixWorld);
    bounds.union(box.copy(mesh.geometry.boundingBox).applyMatrix4(local));
  });
  return [Math.max(-bounds.min.x,bounds.max.x), Math.max(-bounds.min.z,bounds.max.z)];
}

// The preview, construction and regrowth checks use the same rotated box.
export function stairArea(x: number, z: number, rot: number, count: number, home = CABIN_HOME): Clearing {
  const start = home.edge - home.landing - .06;
  const centre = (start + stairEnd(count, home)) / 2;
  return [x + centre * Math.sin(rot), z + centre * Math.cos(rot), rot, 1.53, centre - start + .1];
}
const halfTread = (i: number) => 1.2675 + Math.min(i, 2) * .0675 + i * .002;
const treadIndex = (v: number, count: number, home: HomePlan) => Math.max(0, Math.ceil((v - home.edge) / going(count) - 1e-8));

export function treadHeight(u: number, v: number, count: number, home = CABIN_HOME) {
  if (v < home.edge - home.landing - .02 || v > stairEnd(count, home)) return null;
  const i = treadIndex(v, count, home);
  if (Math.abs(u) > halfTread(i)) return null;
  return home.floor - i * STEP_RISE;
}

// Only the narrow edges of the flight and plinth are obstacles. Walking
// across a single riser is fine, taking a 1.5 m step from the side is not.
export function homeContact(
  home: HomePlan, built: number, count: number,
  site: { x: number; z: number; rot: number }, base: number,
  prev: { x: number; z: number; y: number }, x: number, z: number, radius: number,
): [number, number] | null {
  const reachable = prev.y - base + .28;
  if (built < home.stairStage || reachable >= home.floor) return null;
  const c = Math.cos(site.rot), s = Math.sin(site.rot);
  const a = (prev.x - site.x)*c - (prev.z - site.z)*s;
  const b = (prev.x - site.x)*s + (prev.z - site.z)*c;
  const u = (x - site.x)*c - (z - site.z)*s;
  const v = (x - site.x)*s + (z - site.z)*c;
  const step = treadHeight(0, v, count, home);
  // Slide along the side without trapping anyone already on the steps.
  if (step !== null && step > reachable) {
    const side = Math.sign(a), outside = Math.abs(a);
    const edge = halfTread(treadIndex(v, count, home));
    const push = Math.min(outside, edge + radius) - side*u;
    if (outside >= edge && push > 0) return [x + side*push*c, z - side*push*s];
  }
  if (built < home.floorStage) return null;
  const w = home.w/2 + home.lipZ, d = home.d/2 + home.lipZ;
  if (Math.abs(u) >= w+radius || Math.abs(v) >= d+radius) return null;
  // Leave the doorway clear across the full width of the top tread.
  if (b >= d && Math.abs(u) <= halfTread(0) && step !== null) return null;
  if (Math.abs(b) >= d && b*(v-b) < 0) {
    const shift = Math.sign(b)*Math.min(Math.abs(b), d+radius) - v;
    return [x + s*shift, z + c*shift];
  }
  if (Math.abs(a) >= w && a*(u-a) < 0) {
    const shift = Math.sign(a)*Math.min(Math.abs(a), w+radius) - u;
    return [x + c*shift, z - s*shift];
  }
  return null;
}

function stairs(count: number, m: T.Material, home: HomePlan) {
  let cache = stairGeometries.get(home);
  if (!cache) stairGeometries.set(home, cache = new Map());
  let g = cache.get(count);
  if (!g) {
    const stone = new Batch();
    for (let i = 0; i < count; i++) {
      const top = home.floor - i * STEP_RISE;
      // The treads overlap at the nosing. A buried base supports the open side
      // on a cross slope. Only the exposed stone faces are visible.
      const run = going(count), depth = i === 0 ? home.landing : run + .034;
      const bottom = Math.min(-2.6, top - .8);
      stone.block(2 * halfTread(i), top - bottom, depth, 0,
        (top + bottom) / 2, home.edge + i * run - depth / 2, 1.23 - (i%3)*0.043, 0.024);
    }
    g = stone.mesh(m).geometry;
    cache.set(count, g);
  }
  return g;
}

export function entranceSteps(m: T.Material, home: HomePlan) {
  const steps = new T.Mesh(stairs(home.minSteps, m, home), m);
  steps.name = "Entrance treads";
  steps.userData.sharedGeometry = true;
  return steps;
}

// Sample across the entrance on its own axis. A fixed three-step staircase
// can leave a ledge when the back of the house is uphill.
export function entranceProfile(x: number, y: number, z: number, rot: number, height: (x: number, z: number) => number, home = CABIN_HOME) {
  const c = Math.cos(rot), s = Math.sin(rot);
  let count = home.minSteps;
  for (;; count++) {
    const v = stairEnd(count, home) + 0.025;
    const px = x + s * v, pz = z + c * v;
    const soil = Math.min(height(px,pz), height(px-c*0.86,pz+s*0.86), height(px+c*0.86,pz-s*0.86));
    // After the full run is reached, extra treads occupy the same space.
    const gap = y + home.floor - (count-1)*STEP_RISE - soil;
    if (gap <= .205 || count === FULL_RUN_TREADS) {
      const extra = Math.max(0, Math.ceil((gap - .205) / STEP_RISE));
      return { treads: Math.min(count + extra, MAX_TREADS), entryGap: count + extra > MAX_TREADS };
    }
  }
}

export function fitEntrance(group: T.Group, height: (x: number, z: number) => number, home = CABIN_HOME) {
  const { x, y, z } = group.position;
  const { treads: count, entryGap } = entranceProfile(x, y, z, group.rotation.y, height, home);
  group.userData.entryGap = entryGap;
  if (count !== (group.userData.treads ?? home.minSteps)) {
    const mesh = group.getObjectByName("Entrance treads") as T.Mesh<T.BufferGeometry,T.Material>;
    mesh.geometry = stairs(count, mesh.material, home);
  }
  group.userData.treads = count;
  return count;
}

// Six original stone stages, including the last two that close the ring and
// support the floor. No extra cost or changes to the saved construction index.
export function cabinBase(m: BuildMaterials, w: number, d: number) {
  const foundations: T.Group[] = [];
  let seed = 2177;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 6; i++) {
    const piece = new T.Group(),
      stone = new Batch(),
      mortar = new Batch(),
      wood = new Batch();
    const side = i >= 2,
      along = side ? d / 2 - CABIN_HOME.lipX : w + 2 * CABIN_HOME.lipX;
    const px = side ? ((i < 4 ? -1 : 1) * w) / 2 : 0;
    const pz = side ? ((i % 2 ? 1 : -1) * along) / 2 : ((i ? 1 : -1) * d) / 2;
    const lay = (len: number, h: number, depth: number, offset: number, y: number, brightness: number, r: number) => {
      stone.block(
        side ? depth : len,
        h,
        side ? len : depth,
        px + (side ? 0 : offset),
        y,
        pz + (side ? offset : 0),
        brightness,
        r,
        0xfff3e5,
        rand(),
      );
    };
    // Continue the mortar behind the dressed corner stones. Ending at the
    // stone faces left daylight through the last 24 mm of every side wall.
    const thick = 2 * CABIN_HOME.lipZ, core = CABIN_HOME.depth + .35;
    const inset = side ? CABIN_HOME.lipX - CABIN_HOME.lipZ + .015 : 0;
    mortar.block(side ? thick : along, core, side ? along + inset : thick,
      px, .35 - core/2, pz + Math.sign(pz)*inset/2, .77);
    for (let j = 0; j < 4; j++) {
      const cap = j === 3;
      let pos = 0;
      while (pos < along - 0.001) {
        let span = (cap ? 0.74 : 0.39) + rand() * 0.4;
        if (!pos && j % 2) span *= 0.58;
        if (along - pos - span < 0.24) span = along - pos;
        lay(
          span - 0.008,
          cap ? 0.1 : 0.177 + rand() * 0.011,
          cap ? 0.523 : 0.454 + rand() * 0.043,
          pos + span / 2 - along / 2,
          cap ? 0.382 : 0.232 - (2 - j) * 0.187,
          0.75 + rand() * 0.44,
          cap ? 0.013 : 0.037,
        );
        pos += span;
      }
    }
    // A dressed sill levels the half-log offset between adjoining walls.
    wood.block(side ? 0.324 : along, side ? 0.218 : 0.065, side ? along : 0.324, px, side ? 0.534 : 0.45, pz, 1.12);
    if (i === 1) piece.add(entranceSteps(tinted(m.rock), CABIN_HOME));
    if (i === 5) {
      // Floorboards run the length of the room and rest on cross joists.
      for (let j = 0; j < 10; j++) wood.block(w - 0.21, 0.19, 0.16, 0, 0.316, ((j - 4.5) * (d - 0.46)) / 9, 0.78);
      const width = (w - 0.28) / 23;
      for (let j = 0; j < 23; j++) {
        const split = ((j % 3) - 1) * 1.88 + rand() * 0.7;
        for (const [a, b] of [
          [-d / 2 + 0.12, split],
          [split, d / 2 - 0.12],
        ] as const) {
          wood.block(
            width - 0.004,
            0.078,
            b - a - 0.005,
            (j - 11) * width,
            CABIN_FLOOR - 0.039,
            (a + b) / 2,
            1.28 + rand() * 0.44,
            0.005,
            0xffe6c6,
            rand(),
          );
        }
      }
    }
    const footing = mortar.mesh(tinted(m.masonry));
    footing.name = "Buried footing";
    piece.add(footing, stone.mesh(tinted(m.rock)), wood.mesh(tinted(m.planks)));
    foundations.push(piece);
  }
  return foundations;
}

export function windowFrame(m: BuildMaterials, x: number, y: number, z: number, side = false) {
  const b = new Batch();
  for (const s of [-1, 1]) {
    b.block(0.127, 1.14, 0.36, 0.723 * s, 0, 0, 1.26);
    b.block(1.7, 0.105, 0.48, 0, 0.51 * s, 0, 1.51);
    // Outer shutters, open and folded against the wall.
    for (let j = 0; j < 4; j++) b.block(0.153, 0.92, 0.061, (0.887 + j * 0.16) * s, 0, 0.21, 0.94, 0.008, 0x88aa91);
    for (const h of [-0.29, 0.29]) b.block(0.63, 0.071, 0.036, 1.12 * s, h, 0.25, 0.58);
  }
  b.block(0.061, 0.94, 0.086, 0, 0, 0, 1.22);
  b.block(1.4, 0.065, 0.09, 0, 0.04, 0, 1.22);
  const win = b.mesh(tinted(m.planks));
  win.position.set(x, y, z);
  win.rotation.y = side ? (Math.sign(x) * Math.PI) / 2 : Math.PI;
  return win;
}
export function doorFrame(m: BuildMaterials, z: number, y: number) {
  const b = new Batch();
  for (const s of [-1, 1]) {
    b.block(0.17, 2.06, 0.39, 1.195 * s, 1.03, 0, 1.46);
    b.block(0.245, 0.225, 0.445, 1.195 * s, 0.116, 0, 0.82);
    b.block(0.255, 0.146, 0.436, 1.195 * s, 1.96, 0, 1.23);
  }
  b.block(2.82, 0.156, 0.386, 0, 2.076, 0, 1.52);
  const frame = b.mesh(tinted(m.planks));
  frame.position.set(0, y, z);
  return frame;
}

// A roof is still eight independently buildable panels. Batch the rafters,
// fascia and overlapping shakes to avoid a draw per board or per rafter.
export function roofPanel(
  m: BuildMaterials,
  side: number,
  ridgeY: number,
  slope: number,
  ang: number,
  z: number,
  len: number,
  clay: boolean,
) {
  const panel = new T.Group(),
    beams = new Batch();
  for (let k = 0; k < 4; k++) beams.block(slope + 0.22, 0.15, 0.117, (side * slope) / 2, -0.083, ((k - 1.5) * len) / 4, 1.05);
  beams.block(0.115, 0.224, len, side * (slope + 0.084), -0.006, 0, 1.42);
  if (Math.abs(z) > len)
    beams.block(slope + 0.32, 0.227, 0.128, (side * slope) / 2, 0.016, Math.sign(z) * (len / 2 - 0.022), 1.5);
  if (clay && m.roof) {
    const tiles = new Batch();
    tiles.block(slope + 0.38, 0.136, len, (side * slope) / 2, 0.075, 0, 1, 0.022);
    // Curved terminal tiles along the ridge and rolled ends along the eaves.
    const rolls = Math.ceil(len / 0.24);
    for (let i = 0; i < rolls; i++) {
      const end = new T.CylinderGeometry(0.065, 0.086, 0.36, 9, 1, true, 0, Math.PI);
      end.rotateZ(Math.PI / 2);
      tiles.add(end, side * slope, 0.129, ((i + 0.5) * len) / rolls - len / 2, 0.9 + 0.14 * Math.sin(i + z));
    }
    if (side === 1) tiles.add(new T.CylinderGeometry(0.182, 0.182, len, 16).rotateX(Math.PI / 2).rotateZ(ang), 0, 0.136, 0, 1.04);
    panel.add(tiles.mesh(tinted(m.roof)));
  } else {
    beams.block(slope + 0.2, 0.078, len, (side * slope) / 2, 0.02, 0, 0.79);
    const rows = Math.ceil(slope / 0.36),
      run = (slope + 0.095) / rows;
    for (let row = 0; row < rows; row++) {
      const columns = 8 + (row % 2);
      for (let j = 0; j < columns; j++) {
        const seed = Math.sin(9.37 * j + row * 19.7 + z * 13 + side);
        const length = run + 0.17 + 0.034 * seed;
        const board = new T.BoxGeometry(length, 0.057, len / columns - 0.004);
        const uv = board.getAttribute("uv");
        for (let v = 0; v < uv.count; v++) uv.setXY(v, uv.getX(v) * 0.52 + seed, uv.getY(v) * 0.32 + row * 0.12);
        board.rotateZ(side * 0.097);
        const shade = 1.09 + 0.22 * seed - 0.13 * (row / rows);
        beams.add(board, side * (row + 0.5) * run, 0.113, ((j + 0.5) * len) / columns - len / 2, shade, 0xd7d1bd);
      }
    }
    if (side === 1) beams.block(0.27, 0.125, len, 0.026, 0.186, 0, 1.42, 0.022);
  }
  panel.add(beams.mesh(tinted(m.planks)));
  panel.position.set(0, ridgeY, z);
  panel.rotation.z = -side * ang;
  const strip = new T.Group();
  strip.add(panel);
  strip.userData.roof = true;
  return strip;
}

export function countryFurniture(m: BuildMaterials, kind: "table" | "shelf" | "bench") {
  const b = new Batch(true);
  function peg(x: number, y: number, z: number) {
    b.add(new T.CylinderGeometry(0.021, 0.021, 0.014, 9).rotateX(Math.PI / 2), x, y, z, 1.25, 0xe5b270);
  }
  if (kind === "shelf") {
    for (let i = 0; i < 7; i++) b.block(0.205, 1.48, 0.038, (i - 3) * 0.209, 0.806, -0.191, 0.85 + 0.089 * Math.cos(i));
    for (const side of [-1, 1]) {
      b.block(0.081, 1.59, 0.407, side * 0.742, 0.795, 0, 1.31);
      b.block(0.069, 1.56, 0.055, side * 0.74, 0.805, 0.196, 1.12);
      for (const y of [0.12, 0.565, 1.013, 1.48]) peg(side * 0.74, y, 0.225);
    }
    for (const y of [0.12, 0.565, 1.013, 1.48]) b.block(1.425, 0.064, 0.412, 0, y, 0.014, 1.34);
    b.block(1.54, 0.094, 0.44, 0, 0.125, 0, 1.09);
    b.block(1.61, 0.062, 0.47, 0, 1.589, 0, 1.53);
    b.block(1.58, 0.055, 0.432, 0, 1.532, 0, 1.13);
  } else {
    const table = kind === "table";
    const w = table ? 2.15 : 1.9,
      d = table ? 1.2 : 0.446,
      h = table ? 0.694 : 0.459;
    const nx = w / 2 - 0.19,
      nz = d / 2 - (table ? 0.153 : 0.086);
    // Lighter oiled tops with end caps and recessed oak pegs. The grain
    // must read across the floorboards even in the overhead room editor.
    const cap = table ? .124 : .089;
    const boards = table ? 5 : 2;
    for (let i = 0; i < boards; i++)
      b.block(
        w - 2*cap - .006,
        0.085,
        d / boards - 0.006,
        0,
        h - 0.0425,
        ((i - (boards - 1) / 2) * d) / boards,
        (table ? 2.45 : 3.32) + .28 * Math.sin(17 * i),
        0.014,
        table ? 0xffe3b2 : 0xffd697,
        .331 + i*.233,
      );
    for (const sx of [-1, 1]) {
      const x = sx*(w-cap)/2;
      b.block(cap,.085,d-.006,x,h-.0425,0,1.92,.012,0xfed2a4);
      for (const sz of [-1, 1]) {
        b.add(new T.CylinderGeometry(.019,.019,.009,8),x,h-.003,sz*(d/2-.078),.68,0x905637);
      }
      for (const sz of [-1, 1]) {
        b.block(0.111, h - 0.08, 0.103, sx * nx, (h - 0.08) / 2, sz * nz, 1.1);
        b.block(0.129, 0.057, 0.12, sx * nx, 0.081, sz * nz, 1.37);
        b.block(0.131, 0.066, 0.123, sx * nx, h - 0.14, sz * nz, 1.47);
      }
      b.block(0.087, 0.071, 2 * nz, sx * nx, 0.167, 0, 1.26);
      b.block(0.112, 0.13, 2 * nz, sx * nx, h - 0.16, 0, 1.18);
      b.block(2 * nx, 0.103, 0.071, 0, h - 0.158, sx * nz, 1.16);
      peg(sx * nx, h - 0.14, nz + 0.063);
      peg(sx * nx, h - 0.14, -nz - 0.063);
    }
    b.block(nx * 2 + 0.21, 0.083, 0.073, 0, 0.166, 0, 1.15);
  }
  const frame = b.mesh(tinted(m.joinery || m.planks));
  if (kind === "table") {
    // A linen runner crosses the tabletop, curves around both edges and
    // hangs loose at the ends. Stripes share the cloth's normals and draw.
    const cloth = new Batch();
    const rows = [0,.027,.039,.051,.088,.912,.949,.961,.973,1];
    const colors = [0xc8ab82,0x933f29,0xf4deaf,0x9a3e27,0xdac7a1,0x9a3e27,0xf4deaf,0x933f29,0xc8ab82];
    for (let i=0;i<colors.length;i++) {
      const a = rows[i]!, b = rows[i+1]!;
      const surface = fabric(i===4 ? 14 : 1, 32, (u,v) => {
        const f = a+u*(b-a), drape = v*2-1;
        const t = Math.max(0, Math.abs(drape)-.625)/.375;
        const ripple = Math.sin(f*19+.23)*.008 + .004*Math.cos(f*34+v*5);
        const y = .706 + ripple*.36 - t*(.215 + .025*t + .012*Math.sin(10*f));
        const z = .584*Math.min(1, Math.abs(drape)/.625) + .045*Math.min(1,6*t) + t*(.012+ripple);
        return [(f-.5)*.57, y, Math.sign(drape)*z];
      });
      cloth.add(surface,0,0,0,1,colors[i]);
    }
    const runner = cloth.mesh(linen);
    runner.name = "Linen runner";
    frame.add(runner);
  }
  return frame;
}

// Keepsakes use the same stitch charts as the scarves. The owner shares one
// texture between beds. Friends' beds and the construction catalogue keep
// their original plaid, without needing a change to the multiplayer protocol.
export function travelCover() {
  let signature = "",
    material: T.MeshStandardMaterial | undefined;
  const n = 384;
  let bytes: Uint8Array;
  return (charts: readonly Textile[]) => {
    if (!charts.length) return wool();
    const key = charts.map((t) => t.id).join(",");
    if (material && signature === key) return material;
    signature = key;
    if (!material) {
      bytes = new Uint8Array(n * n * 4);
      const texture = new T.DataTexture(bytes, n, n);
      texture.generateMipmaps = true;
      texture.magFilter = T.LinearFilter;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.colorSpace = T.SRGBColorSpace;
      texture.repeat.set(1 / 3.1, 1 / 2.7);
      material = wool().clone();
      material.map = texture;
    }
    const base = (wool().map!.image as { data: Uint8Array }).data;
    const patterns = charts.map((t) => ({ rows: t.rows, inks: t.palette.map((s) => parseInt(s.slice(1), 16)) }));
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const index = (j * n + i) * 4;
        const src = ((Math.floor((j * 2.7 * 256) / n) % 256) * 256 + (Math.floor((i * 3.1 * 256) / n) % 256)) * 4;
        bytes[index] = base[src]!;
        bytes[index + 1] = base[src + 1]!;
        bytes[index + 2] = base[src + 2]!;
        bytes[index + 3] = 255;
        // Four pairs of half-width bands at the foot of the blanket.
        const row = Math.floor((j - 186) / 40);
        if (row < 0 || row >= 4) continue;
        const pattern = patterns[row * 2 + Math.floor(i / 192)];
        if (!pattern) continue;
        const v = Math.floor((((j - 186) % 40) * 12) / 40),
          u = Math.floor(i / 4) % 24;
        const ink = pattern.inks[Number(pattern.rows[v]![u])]!;
        const stitch = 1 + (i % 4 === 0 ? -0.18 : 0.018) * (j % 3 === 0 ? 0.45 : 1);
        for (let l = 0; l < 3; l++) bytes[index + l] = Math.min(255, ((ink >> (16 - 8 * l)) & 255) * stitch);
      }
    material.map!.needsUpdate = true;
    return material;
  };
}

// The collection is already saved in discovery order. Bind older issues in
// groups only as space runs out. Keep the latest find individually visible.
export function shelfVolumes(colors: readonly string[]) {
  const capacity = 36;
  const perBinding = Math.max(8, Math.ceil((colors.length - 1) / (capacity - 1)));
  const bound = Math.max(0, Math.ceil((colors.length - capacity) / (perBinding - 1)));
  const volumes: { start: number; count: number; color: string }[] = [];
  for (let i = 0; i < colors.length;) {
    const count = volumes.length < bound ? Math.min(perBinding, colors.length - i - 1) : 1;
    volumes.push({ start: i, count, color: colors[i]! });
    i += count;
  }
  return volumes;
}

// One mesh for all rows, shared between the player's shelves. The boards
// start at .152, .597 and 1.045 m. The fascia on the lowest one is higher.
export function libraryBooks(colors: readonly string[]) {
  const b = new Batch();
  const levels = [.172, .597, 1.045];
  const gilt = 0xe7bd70;
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, tint: number) =>
    b.add(new T.BoxGeometry(w, h, d), x, y, z, 1, tint);
  shelfVolumes(colors).forEach(({start, count, color}, i) => {
    const row = Math.floor(i / 12);
    const x = (i % 12 - 5.5) * .112, y = levels[row]!;
    const bound = count > 1, seed = start * 7.41 + 1;
    const h = bound ? .338 : .287 + .044 * Math.sin(seed);
    const w = bound ? .105 : .091 + .009 * Math.cos(seed);
    const front = .157 + .018 * Math.sin(seed * 1.74), depth = .256;
    const hue = new T.Color(color);
    const cover = hue.clone().multiplyScalar(.38 + .135 * Math.cos(seed * 1.31)).getHex();
    // Ivory page block recessed from both boards. The curved leather
    // spine and raised brass bands face the room, along local +Z.
    box(w - .019, h - .018, depth - .025, x, y + h / 2, front - depth / 2, 0xdbc89f);
    for (const sign of [-1, 1])
      box(.009, h, depth, x + sign * (w - .009) / 2, y + h / 2, front - depth / 2, cover);
    const arc = new T.CylinderGeometry(w / 2, w / 2, h, 8, 1, false, -Math.PI / 2, Math.PI);
    b.add(arc.scale(1,1,.43), x,y + h / 2,front,1,cover);
    const bands = bound ? [.08,.15,.68,.85,.92] : [.1,.74,.89];
    for (const t of bands) {
      const rim = new T.CylinderGeometry(w / 2 + .002, w / 2 + .002, .006, 8, 1, false, -Math.PI / 2, Math.PI);
      b.add(rim.scale(1,1,.46),x,y + h * t,front,1,gilt);
    }
    const emblem = new T.BoxGeometry(.024, .024, .004).rotateZ(Math.PI / 4);
    b.add(emblem,x,y + h * .54,front + .215*w,1,bound ? gilt : hue.getHex());
    if (i === 0 || start === colors.length - 1 || start % 5 === 3) {
      const ribbon = start === colors.length - 1 ? 0xf3b24d : 0x9c3830;
      box(.016, .004, .105, x, y + h - .003, front - .022, ribbon);
      box(.016, .066, .003, x, y + h - .034, front + .029, ribbon);
    }
  });
  const mesh = b.mesh(linen);
  mesh.name = "Collected volumes";
  mesh.userData.real = mesh.material;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
