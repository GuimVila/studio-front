import * as T from "three";
import { sunflowerStand } from "./sunflower";
import { releaseField } from "./fieldBatch";
import { readField, rowCost, type Field, type Crop } from "./field";
import type { CropStage } from "./strawberries";

// One square metre of each variety, repeated along a furrow. Each stage
// reuses the same rooted stems so germination never changes the layout.
export function shoots(crop: Crop, stage: CropStage) {
  if (crop === "sunflower") return sunflowerStand(stage);
  const pos: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  let seed = 127;
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const c = new T.Color();
  function point(x: number, y: number, z: number, light: number) {
    pos.push(x, y, z);
    rgb.push(c.r * light, c.g * light, c.b * light);
  }
  // Fold a ribbon down the vein. Tapered ribbons also form the husks.
  function blade(
    x: number,
    y: number,
    z: number,
    a: number,
    length: number,
    rise: number,
    w: number,
    bend: number,
    color: number,
  ) {
    const k = pos.length / 3,
      u = Math.cos(a),
      v = Math.sin(a);
    c.setHex(color);
    const hx = x + length * 0.46 * u,
      hz = z + length * 0.46 * v,
      hy = y + rise * 0.54 + bend;
    point(x, y, z, 0.49);
    point(hx - v * w, hy, hz + u * w, 0.94);
    point(hx, hy + w * 0.44, hz, 1.21);
    point(hx + v * w, hy, hz - u * w, 0.8);
    point(x + length * u, y + rise, z + length * v, 1.04);
    indices.push(
      k,
      k + 1,
      k + 2,
      k,
      k + 2,
      k + 3,
      k + 1,
      k + 4,
      k + 2,
      k + 2,
      k + 4,
      k + 3,
    );
  }
  const ripe = stage === "ripe",
    first = stage === "flower";
  const height = first ? 0.35 : ripe ? 1 : 0.76;
  const n = crop === "carrot" ? 8 : crop === "flax" ? 18 : 32;
  for (let i = 0; i < n; i++) {
    const x = ((i % (n / 2)) + 0.28 + rand() * 0.45) / (n / 2) - 0.5,
      z = (i < n / 2 ? -0.15 : 0.15) + rand() * 0.14 - 0.07;
    const a = rand() * 6.28,
      h = (0.65 + rand() * 0.27) * height;
    if (crop === "carrot") {
      const top = ripe ? 0.113 : 0.034;
      if (ripe) {
        c.setHex(0xe77322);
        const k = pos.length / 3;
        for (let l = 0; l <= 7; l++) {
          const u = Math.cos((l * Math.PI * 2) / 7),
            v = Math.sin((l * Math.PI * 2) / 7);
          point(x + 0.06 * u, -0.065, z + 0.06 * v, 0.52);
          point(x + 0.071 * u, 0.068, z + 0.071 * v, 0.9);
          point(x + 0.039 * u, top, z + 0.039 * v, 1.16);
          if (l)
            for (const m of [k + l * 3, k + l * 3 + 1])
              indices.push(m - 3, m - 2, m, m, m - 2, m + 1);
        }
      }
      for (let j = 0; j < 7; j++) {
        const angle = a + j * 2.4,
          l = 0.12 + (j % 3) * 0.035,
          up = h * (0.26 + 0.09 * (j % 3));
        blade(x, top - 0.047, z, angle, l, up, 0.021, 0.036, 0x679332);
        for (const s of [-1, 1])
          blade(
            x + l * 0.5 * Math.cos(angle),
            top + up * 0.48,
            z + l * 0.5 * Math.sin(angle),
            angle + s * 0.68,
            l * 0.51,
            up * 0.31,
            0.023,
            0.013,
            0x81a747,
          );
      }
    } else {
      const gold = crop === "wheat" && ripe;
      const sx = x + 0.048 * Math.cos(a),
        sz = z + 0.048 * Math.sin(a);
      for (const d of [0, 1.57]) {
        const k = pos.length / 3,
          u = Math.cos(a + d) * 0.006,
          v = Math.sin(a + d) * 0.006;
        c.setHex(gold ? 0xb99549 : 0x708840);
        point(x - u, -0.06, z - v, 0.44);
        point(x + u, -0.06, z + v, 0.62);
        point(sx - u, h, sz - v, 1.2);
        point(sx + u, h, sz + v, 0.98);
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
      for (let j = 0; j < 5; j++)
        blade(
          x,
          h * j * 0.13,
          z,
          a + j * 2.4,
          0.15,
          h * 0.23,
          0.017,
          0.07,
          gold ? 0xc2a052 : 0x7d9940,
        );
      if (!first && crop === "wheat") {
        for (let j = 0; j < 8; j++)
          blade(
            sx,
            h - 0.04 + j * 0.018,
            sz,
            a + j * 2.4,
            0.033,
            0.078,
            0.018,
            0.004,
            gold ? (j % 2 ? 0xf9ca60 : 0xd9a343) : 0xa9b954,
          );
        for (let j = 0; j < 3; j++)
          blade(
            sx,
            h + 0.07,
            sz,
            a + j * 2,
            0.047,
            0.18,
            0.004,
            0,
            gold ? 0xffdc83 : 0xbdcd74,
          );
      } else if (!first) {
        for (let j = 0; j < 5; j++)
          blade(
            sx,
            h,
            sz,
            a + j * 1.257,
            0.082,
            0.038,
            0.046,
            0.006,
            ripe ? 0x799ffe : 0x7495e3,
          );
        blade(sx, h, sz, a, 0.016, 0.06, 0.025, 0, 0xffdb63);
      }
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geom.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

const models = new Map<string, T.BufferGeometry>();
export function standOf(crop: Crop, stage: CropStage) {
  const key = crop + stage;
  if (!models.has(key)) models.set(key, shoots(crop, stage));
  return models.get(key)!;
}
export const fieldLeaves = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
export function drawField(
  root: T.Group,
  input: Field | undefined,
  earth: T.Material,
  add: (row: T.Group, needs: "branch", count: number) => void,
) {
  const field = readField(input);
  root.userData.field = field;
  const width = field.width;
  for (let i = 0; i < field.rows.length; i++) {
    const row = new T.Group();
    const soil = new T.PlaneGeometry(width, 1, width * 4, 8).rotateX(
      -Math.PI / 2,
    );
    const uv = soil.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * width);
    const bed = new T.Mesh(soil, earth);
    const plants = new T.InstancedMesh(
      standOf(field.rows[i]!, "ripe"),
      fieldLeaves,
      width,
    );
    plants.userData.sharedGeometry = true;
    row.add(bed, plants);
    add(row, "branch", rowCost(width));
  }
  seatField(root, 0, 0, 0, () => 0);
  root.userData.placed = false;
}

export function paintField(
  root: T.Group,
  field: Field,
  stage: CropStage,
  wet: boolean,
) {
  root.userData.field = field;
  for (let i = 0; i < field.rows.length; i++) {
    const row = root.children[i]!;
    const soil = row.children[0] as T.Mesh,
      plants = row.children[1] as T.InstancedMesh;
    const m = wet ? root.userData.wet : root.userData.dry;
    if (soil.material === soil.userData.real) soil.material = m;
    soil.userData.real = m;
    plants.geometry = standOf(field.rows[i]!, stage);
    plants.computeBoundingSphere();
    plants.computeBoundingBox();
  }
}

const matrix = new T.Matrix4();
export function seatField(
  root: T.Group,
  x: number,
  z: number,
  rot: number,
  height: (x: number, z: number) => number,
) {
  if (
    root.userData.placed &&
    x === root.position.x &&
    z === root.position.z &&
    rot === root.rotation.y
  )
    return;
  releaseField(root);
  const field: Field = root.userData.field;
  const y = height(x, z),
    c = Math.cos(rot),
    s = Math.sin(rot);
  const rise = (u: number, v: number) =>
    height(x + u * c + v * s, z - u * s + v * c) - y;
  root.position.set(x, y, z);
  root.rotation.set(0, rot, 0, "YXZ");
  for (const [i, row] of root.children.entries()) {
    const v = i - (field.rows.length - 1) / 2;
    row.position.z = v;
    const soil = (row.children[0] as T.Mesh).geometry,
      attr = soil.attributes.position!;
    const plants = row.children[1] as T.InstancedMesh;
    for (let k = 0; k < attr.count; k++) {
      const tx = attr.getX(k),
        tz = attr.getZ(k);
      const margin = Math.min(
        0.14,
        field.width / 2 - Math.abs(tx),
        0.5 - Math.abs(tz + v) + (field.rows.length - 1) / 2,
      );
      const furrow =
        0.072 + 0.064 * Math.cos(tz * 6.28) + 0.016 * Math.sin(tx * 8 + v * 5);
      attr.setY(k, rise(tx, tz + v) + (margin < 0.001 ? -0.06 : furrow));
    }
    attr.needsUpdate = true;
    soil.computeVertexNormals();
    soil.computeBoundingSphere();
    soil.computeBoundingBox();
    for (let k = 0; k < field.width; k++) {
      const u = k - (field.width - 1) / 2;
      // Each clump follows its own square on a slope. Keep the stalks
      // upright by lifting just their base in proportion to local height.
      const sign = (i + k) % 2 ? -1 : 1;
      const dx = rise(u + 0.5, v) - rise(u - 0.5, v),
        dz = rise(u, v + 0.5) - rise(u, v - 0.5);
      matrix.set(
        sign,
        0,
        0,
        u,
        sign * dx,
        1,
        sign * dz,
        rise(u, v) + 0.098,
        0,
        0,
        sign,
        0,
        0,
        0,
        0,
        1,
      );
      plants.setMatrixAt(k, matrix);
    }
    plants.instanceMatrix.needsUpdate = true;
    plants.computeBoundingSphere();
    plants.computeBoundingBox();
  }
  root.userData.placed = true;
}

// A flour-dusted loaf with slashes cut into its upper crust.
export function loaf() {
  const geo = new T.SphereGeometry(0.18, 64, 40),
    pos = geo.attributes.position!;
  const rgb = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const c = new T.Color(),
    crumb = new T.Color(0xffdb94);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const distance = Math.min(
      ...[-0.083, 0, 0.083].map((n) => Math.abs(x - 0.42 * z - n)),
    );
    const slash =
      (1 - T.MathUtils.smoothstep(distance, 0.005, 0.019)) *
      T.MathUtils.smoothstep(y, 0.07, 0.155);
    const flour = Math.sin(x * 735 + z * 941) * Math.cos(z * 625 - x * 517);
    pos.setXYZ(
      i,
      x * 1.35,
      Math.max(-0.065, y * 0.72 - 0.02 * slash + flour * 0.001),
      z * 0.89,
    );
    c.setHex(0xb0591c).lerp(crumb, 0.14 + 0.14 * flour + slash * 0.67);
    rgb.setXYZ(i, c.r, c.g, c.b);
  }
  geo.setAttribute("color", rgb);
  geo.computeVertexNormals();
  return new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }),
  );
}
