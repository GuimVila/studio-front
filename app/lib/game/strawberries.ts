import * as THREE from "three";

// Real elapsed time, independent of the sky clock, sleep and frame rate.
// A ripe crop can wait indefinitely. It cannot bank several harvests.
export const RIPEN_MS = 180_000;
export const YIELD = 2;
export type CropStage = "flower" | "green" | "ripe";
export function cropStage(ripeAt: number, now: number): CropStage {
  if (now >= ripeAt) return "ripe";
  return ripeAt - now > (RIPEN_MS * 2) / 3 ? "flower" : "green";
}

export function ripeningTime(value: unknown, now: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.min(value, now + RIPEN_MS)
    : now + RIPEN_MS;
}

const V = THREE.Vector3;
function surface() {
  const pos: number[] = [],
    rgb: number[] = [],
    idx: number[] = [];
  const color = new THREE.Color();
  function vertex(p: THREE.Vector3, hex: number, gain = 1) {
    color.setHex(hex);
    pos.push(p.x, p.y, p.z);
    rgb.push(color.r * gain, color.g * gain, color.b * gain);
    return pos.length / 3 - 1;
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  return { vertex, idx, geometry };
}

// One canopy and one crop per bed. The plants are built once and shared
// by plans, completed sites and the catalogue, never redrawn leaf by leaf.
function nursery() {
  const leaves = surface(),
    fruit = surface(),
    skin: number[] = [];
  const palette = [0x385d1b, 0x628631, 0x214325, 0x416932, 0x355324];
  function blade(base: THREE.Vector3, a: number, length: number, tilt: number, tint: number, petal = false) {
    const along = new V(Math.cos(a), 0, Math.sin(a)),
      across = new V(-along.z, 0, along.x);
    const steps = petal ? 2 : 7;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = base.clone().addScaledVector(along, length * t);
      p.y += length * t * (tilt + (petal ? 0.35 * t : 0.78 * (1 - t)));
      const width = length * (0.02 + Math.sin(Math.PI * t) ** 0.62 * (petal ? 0.49 : i % 2 ? 0.4 : 0.31));
      const b = leaves.vertex(p.clone().addScaledVector(across, -width), tint, 0.72 + t * 0.36);
      leaves.vertex(p.clone().addScaledVector(up, -width * 0.28), tint, 1.3);
      leaves.vertex(p.clone().addScaledVector(across, width), tint, 0.86 + t * 0.29);
      if (i) leaves.idx.push(b - 3, b - 2, b, b, b - 2, b + 1, b - 2, b - 1, b + 1, b + 1, b - 1, b + 2);
    }
  }
  const up = new V(0, 1, 0);
  function stem(start: THREE.Vector3, end: THREE.Vector3) {
    const d = end.clone().sub(start).cross(up).normalize().multiplyScalar(0.004);
    const b = leaves.vertex(start.clone().sub(d), 0x445125, 0.51);
    leaves.vertex(start.clone().add(d), 0x445125);
    leaves.vertex(end.clone().sub(d), 0x779443);
    leaves.vertex(end.clone().add(d), 0x779443);
    leaves.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  function berry(tip: THREE.Vector3, size: number, phase: number) {
    // The stalk touches the crown. The shoulders swell just below the
    // calyx and narrow to a tip, with staggered achenes on the skin.
    const point = (t: number, a: number, offset = 0) => {
      const r = size * (0.46 * Math.sin(t * Math.PI) ** 0.62 * (1.22 - 0.66 * t) + offset);
      return tip.clone().add(new V(Math.sin(a) * r, -size * t, Math.cos(a) * r));
    };
    for (let j = 0; j <= 6; j++)
      for (let i = 0; i < 9; i++) {
        const b = fruit.vertex(
          point(j / 6, (i * Math.PI * 2) / 9),
          0xef2721,
          0.82 + 0.17 * Math.sin(phase) + 0.03 * j,
        );
        skin.push(b);
        const next = i === 8 ? b - 8 : b + 1;
        if (j) fruit.idx.push(b - 9, b, next, b - 9, next, next - 9);
      }
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + j * 0.48,
          t = 0.19 + j * 0.18;
        const b = fruit.vertex(point(t - 0.04, a, 0.033), 0xffec94);
        fruit.vertex(point(t + 0.038, a - 0.061, 0.036), 0xffdd94);
        fruit.vertex(point(t + 0.038, a + 0.061, 0.036), 0xffdd94);
        fruit.idx.push(b, b + 1, b + 2);
      }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + phase;
      const b = fruit.vertex(tip.clone().addScaledVector(up, 0.004), 0x6a8a32);
      for (const delta of [-0.47, 0.47]) fruit.vertex(point(0.16, a + delta, 0.024), 0x4c7320);
      fruit.vertex(point(0.32, a, 0.077), 0x67873c);
      fruit.idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
  }
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 6; i++) {
      const n = row * 6 + i,
        phase = n * 2.39996;
      const base = new V(
        -1.04 + i * 0.407 + Math.sin(phase) * 0.045,
        0.247,
        (row - 1) * 0.405 + Math.cos(phase) * 0.036,
      );
      for (let k = 0; k < 5; k++) {
        const a = phase + k * 2.4,
          r = 0.112 + 0.059 * Math.sin(k * 7 + phase);
        const p = base.clone().add(new V(Math.cos(a) * r, 0.296 - r + (row === 1 ? 0.108 : 0), Math.sin(a) * r));
        stem(base, p);
        for (let l = -1; l <= 1; l++)
          blade(p, a + l * 0.97, l === 0 ? 0.18 : 0.141, 0.12 + 0.5 * Math.cos(k + phase), palette[(k + n) % 5]!);
      }
      const a = phase + 0.78;
      const flower = base
        .clone()
        .add(new V(0.105 * Math.cos(a), 0.25 + 0.045 * Math.sin(n * 7), 0.12 * Math.sin(a)));
      stem(base, flower);
      for (let k = 0; k < 5; k++) blade(flower, k * 1.257 + a, 0.038, 0.08, 0xe9e6d9, true);
      for (let k = 0; k < 4; k++) blade(flower, k * 1.571, 0.016, 0.69, 0xf5ab1b, true);
      for (let k = 0; k < 2; k++) {
        const p = base
          .clone()
          .add(
            new V(
              (k === 0 ? -0.098 : 0.09) + 0.035 * Math.sin(a),
              0.186 + 0.052 * Math.cos(a + k * 2.3),
              row === 0 ? -0.173 : row === 2 ? 0.178 : 0.1 * Math.sin(a + k),
            ),
          );
        stem(base, p);
        berry(p, 0.095 + 0.017 * Math.sin(n + k), a);
      }
    }
  const ripe = fruit.geometry(),
    green = ripe.clone();
  const colors = green.getAttribute("color"),
    lime = new THREE.Color(0xd0d869);
  for (const i of skin) colors.setXYZ(i, lime.r, lime.g, lime.b);
  return { leaves: leaves.geometry(), ripe, green };
}
const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.84 });
const ripeMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.48 });
let template: ReturnType<typeof nursery> | undefined;
export function strawberryRows() {
  const g = new THREE.Group();
  const model = (template ??= nursery());
  const canopy = new THREE.Mesh(model.leaves, leafMat),
    berries = new THREE.Mesh(model.ripe, ripeMat);
  canopy.userData.sharedGeometry = berries.userData.sharedGeometry = true;
  berries.name = "strawberries";
  g.add(canopy, berries);
  return g;
}
export function displayCrop(root: THREE.Group, stage: CropStage) {
  const fruit = root.getObjectByName("strawberries") as THREE.Mesh;
  fruit.visible = stage !== "flower";
  fruit.geometry = stage === "green" ? template!.green : template!.ripe;
}

// A level frame with a skirt down to the deepest part of the footprint.
// The preview reuses its geometry while the player turns or slides it.
export function seatGarden(
  root: THREE.Group,
  x: number,
  z: number,
  rot: number,
  height: (x: number, z: number) => number,
) {
  if (root.userData.seated && root.position.x === x && root.position.z === z && root.rotation.y === rot) return;
  const c = Math.cos(rot),
    s = Math.sin(rot);
  let min = Infinity,
    max = -Infinity;
  for (const u of [-1.32, -0.66, 0, 0.66, 1.32])
    for (const v of [-0.71, 0, 0.71]) {
      const y = height(x + u * c + v * s, z - u * s + v * c);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  root.position.set(x, max - 0.028, z);
  root.rotation.set(0, rot, 0, "YXZ");
  const sill = root.getObjectByName("bedSill")!;
  const depth = max - min + 0.075;
  sill.position.y = 0.003 - depth / 2;
  sill.scale.y = depth / 0.075;
  root.userData.seated = true;
}
