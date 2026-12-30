import * as T from "three";
import type { BuildMaterials } from "./building";

// Keep one drawable per material and building stage. All the joinery, individual
// stones and boards of a stage can then share its animation and ghost material.
class Batch {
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
export function makeBed(m: BuildMaterials) {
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
  bedding.add(cloth.mesh(linen), cover.mesh(wool()));
  return { frame: frame.mesh(tinted(m.planks)), bedding };
}

export const CABIN_FLOOR = 0.48;
export const STEP_RUN = 0.365;
export const STEP_COUNT = 3;
export const STEP_RISE = CABIN_FLOOR / STEP_COUNT;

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
      along = side ? d / 2 - 0.23 : w + 0.46;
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
    mortar.block(side ? 0.412 : along, 2.4, side ? along : 0.412, px, -0.85, pz, 0.77);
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
    if (i === 1) {
      for (let j = 1; j <= STEP_COUNT; j++) {
        const depth = 0.27 + STEP_RUN * (STEP_COUNT - j);
        stone.block(
          2.94 - j * 0.135,
          j * STEP_RISE + 0.6,
          depth,
          0,
          (j * STEP_RISE - 0.6) / 2,
          d / 2 + 0.24 + depth / 2,
          1.23,
          0.024,
        );
      }
    }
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
    piece.add(mortar.mesh(tinted(m.masonry)), stone.mesh(tinted(m.rock)), wood.mesh(tinted(m.planks)));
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
