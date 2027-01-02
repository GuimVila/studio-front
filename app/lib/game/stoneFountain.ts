import * as T from "three";
import type { BuildMaterials } from "./building";
import { mergeStatic } from "./performance";
import { maxSkips } from "./shore";

// These are dry, gently sloping shelves beside long stretches of open water.
// x,z mark the throw. The cairn stands on the left, out of the throwing lane.
export const skippingBanks = [
  { x: -189.4, z: 186.85, az: 2.6721 },
  { x: -81.51, z: 298.7, az: -0.5788 },
  { x: 194.88, z: 211.44, az: 0.2644 },
  { x: 491.41, z: 119.37, az: 0.4841 },
  { x: 194.02, z: -265.67, az: 1.8725 },
];
export function practiceBank(
  p: { x: number; y: number; z: number },
  height: (x: number, z: number) => number,
) {
  return skippingBanks.some(
    (b) => (b.x - p.x) ** 2 + (b.z - p.z) ** 2 <= 2.6 ** 2 && Math.abs(p.y - height(b.x, b.z)) < 1.2,
  );
}

const cobble = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 });
const bronze = new T.MeshStandardMaterial({ color: 0xb1743d, metalness: 0.52, roughness: 0.43 });
const hues = [0x49545b, 0xbd8660, 0x697772, 0x394751, 0xe4c89d, 0x757880, 0xe5a344];
const crown = "Record de saltirons";
const steps = 14,
  bands = 6,
  indicesPerStone = steps * bands * 6;

// Each stone is a closed, slightly asymmetric river pebble. A single
// contiguous index range lets a new record uncover just the next stone.
export function balancedStones(scale: number, seed = 0) {
  const pos: number[] = [],
    colors: number[] = [],
    idx: number[] = [];
  let floor = 0;
  const tint = new T.Color(),
    vein = new T.Color(0xede1cb);
  for (let n = 0; n < maxSkips; n++) {
    const r = scale * (0.245 - 0.022 * n),
      h = r * (0.33 + 0.045 * Math.sin(n * 4 + seed));
    const dx = 0.09 * r * Math.sin(3 * n + seed),
      dz = 0.08 * r * Math.sin(5 * n + seed);
    const offset = pos.length / 3,
      twist = n * 2.39 + seed;
    for (let j = 0; j <= bands; j++) {
      const lat = Math.PI * (j / bands - 0.5);
      const width = Math.pow(Math.cos(lat), 0.66),
        y = Math.sin(lat);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const radius = r * width * (1 + 0.085 * Math.sin(3 * a + twist) + 0.055 * Math.cos(2 * a - twist));
        const u = Math.cos(a) * radius,
          v = Math.sin(a) * radius * 0.76;
        pos.push(
          dx + u * Math.cos(twist) - v * Math.sin(twist),
          floor + h * (1 + y + 0.09 * Math.sin(a) * width),
          dz + u * Math.sin(twist) + v * Math.cos(twist),
        );
        tint
          .setHex(hues[n]!)
          .lerp(vein, j === 3 && n % 3 === 0 ? 0.34 : 0.045 * (1 + Math.cos(3 * a + n)))
          .multiplyScalar(0.82 + 0.18 * y);
        colors.push(tint.r, tint.g, tint.b);
        if (j > 0) {
          const m = offset + j * steps + i,
            b = offset + j * steps + ((i + 1) % steps);
          idx.push(m - steps, m, b, b, b - steps, m - steps);
        }
      }
    }
    floor += 1.96 * h;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new T.Mesh(geo, cobble);
  mesh.name = crown;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
export function displayRecord(root: T.Object3D, best: number) {
  const stack = root.getObjectByName(crown);
  if (stack instanceof T.Mesh) {
    const count = T.MathUtils.clamp(Math.floor(best) || 0, 0, maxSkips);
    stack.visible = count > 0;
    stack.geometry.setDrawRange(0, indicesPerStone * count);
  }
}
export function bankMarkers(height: (x: number, z: number) => number) {
  return skippingBanks.map(({ x, z, az }, i) => {
    const stack = balancedStones(1.47 + 0.12 * (i % 3), i * 1.77);
    const cx = x - 1.6 * Math.cos(az),
      cz = z + 1.6 * Math.sin(az);
    stack.position.set(cx, height(cx, cz) - 0.085, cz);
    return stack;
  });
}

// Keep the two paid stages independent. The basin holds the water, the
// rear wall carries a segmental arch, a cast rosette and a hollow spout.
export function stoneFountain(m: BuildMaterials, water: T.Material) {
  const basin = new T.Group(),
    back = new T.Group();
  function place(root: T.Group, geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
    const part = new T.Mesh(geo, mat);
    part.position.set(x, y, z);
    root.add(part);
    return part;
  }
  function slab(
    root: T.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat = m.rock,
  ) {
    const b = Math.min(0.016, h * 0.16, d * 0.15);
    const u = w / 2 - b,
      v = h / 2 - b;
    const rect = new T.Shape();
    rect.moveTo(-u, -v);
    rect.lineTo(u, -v);
    rect.lineTo(u, v);
    rect.lineTo(-u, v);
    rect.closePath();
    const stone = new T.ExtrudeGeometry(rect, {
      depth: d - b * 2,
      bevelSegments: 1,
      bevelThickness: b,
      bevelSize: b,
    });
    return place(root, stone, mat, x, y, z - d / 2 + b);
  }
  slab(basin, 1.22, 0.19, 0.85, 0, 0.048, 0.329);
  for (const z of [-0.012, 0.675]) {
    slab(basin, 1.15, 0.34, 0.134, 0, 0.303, z, m.masonry);
    slab(basin, 1.21, 0.096, 0.18, 0, 0.485, z);
  }
  for (const side of [-1, 1]) {
    slab(basin, 0.145, 0.34, 0.55, side * 0.503, 0.303, 0.332, m.masonry);
    slab(basin, 0.18, 0.096, 0.506, side * 0.515, 0.485, 0.332);
  }
  place(back, new T.PlaneGeometry(0.88, 0.546).rotateX(-Math.PI / 2), water, 0, 0.424, 0.33);
  slab(back, 0.92, 0.16, 0.41, 0, 0.044, -0.234);
  slab(back, 0.69, 1.035, 0.314, 0, 0.638, -0.218, m.masonry);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) slab(back, 0.144, 0.251, 0.354, 0.377 * side, 0.249 + i * 0.255, -0.205);
    slab(back, 0.205, 0.083, 0.423, side * 0.371, 1.17, -0.207);
  }
  const disk = new T.Shape();
  disk.absarc(0, 0, 0.34, 0, Math.PI, false);
  disk.closePath();
  place(
    back,
    new T.ExtrudeGeometry(disk, { depth: 0.3, bevelEnabled: false, curveSegments: 12 }),
    m.masonry,
    0,
    1.148,
    -0.365,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI) / 9 + 0.01,
      b = ((i + 1) * Math.PI) / 9 - 0.01;
    const key = i === 4,
      inner = key ? 0.255 : 0.296,
      outer = key ? 0.492 : 0.453;
    const arch = new T.Shape();
    arch.absarc(0, 0, outer, a, b, false);
    arch.absarc(0, 0, inner, b, a, true);
    arch.closePath();
    place(
      back,
      new T.ExtrudeGeometry(arch, {
        depth: key ? 0.414 : 0.367,
        bevelSegments: 1,
        bevelThickness: 0.006,
        bevelSize: 0.003,
        curveSegments: 2,
      }),
      m.rock,
      0,
      1.202,
      -0.394,
    );
  }
  slab(back, 0.292, 0.061, 0.455, 0, 1.713, -0.202);
  const ring = (r: number, s: number, y: number, z: number) =>
    place(back, new T.TorusGeometry(r, s, 6, 24), bronze, 0, y, z);
  ring(0.161, 0.014, 1.013, -0.042);
  ring(0.074, 0.022, 1.013, -0.021);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    place(
      back,
      new T.SphereGeometry(0.02, 7, 5).scale(1, 2.25, 1),
      bronze,
      0.112 * Math.sin(a),
      1.013 + 0.112 * Math.cos(a),
      -0.036,
    ).rotation.z = -a;
  }
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(0, 1.013, -0.06),
    new T.Vector3(0, 1.013, 0.16),
    new T.Vector3(0, 0.977, 0.235),
    new T.Vector3(0, 0.906, 0.255),
  ]);
  place(back, new T.TubeGeometry(curve, 10, 0.041, 12, false), bronze, 0, 0, 0);
  ring(0.043, 0.011, 0.907, 0.255).rotation.x = Math.PI * 0.5;
  const stream = new T.QuadraticBezierCurve3(
    new T.Vector3(0, 0.92, 0.255),
    new T.Vector3(0, 0.793, 0.302),
    new T.Vector3(0, 0.416, 0.33),
  );
  place(back, new T.TubeGeometry(stream, 7, 0.017, 7, false), water, 0, 0, 0);
  for (const r of [0.06, 0.132, 0.204])
    place(back, new T.TorusGeometry(r, 0.004, 4, 22).rotateX(-Math.PI / 2), water, 0, 0.428, 0.33);
  mergeStatic(back, Infinity);
  mergeStatic(basin, Infinity);
  // The foundation stretches only downwards. Neither course of the
  // masonry, the rim nor the water plane follows the incline.
  const foot = place(basin, new T.BoxGeometry(1.16, 0.11, 1.15), m.masonry, 0, -0.045, 0.158);
  foot.name = "Fountain base";
  const stack = balancedStones(0.54);
  stack.position.set(0, 1.736, -0.2);
  back.add(stack);
  displayRecord(back, 0);
  return { basin, back };
}

export function seatFountain(
  root: T.Group,
  x: number,
  z: number,
  rot: number,
  height: (x: number, z: number) => number,
) {
  if (root.userData.seated && root.position.x === x && root.position.z === z && root.rotation.y === rot)
    return;
  const c = Math.cos(rot),
    s = Math.sin(rot);
  let min = Infinity,
    max = -Infinity;
  for (const u of [-0.61, 0, 0.61])
    for (const v of [-0.44, 0, 0.33, 0.766]) {
      const y = height(x + c * u + s * v, z - s * u + c * v);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  const foot = root.getObjectByName("Fountain base")!;
  const depth = max - min + 0.11;
  foot.scale.y = depth / 0.11;
  foot.position.y = 0.01 - depth * 0.5;
  root.position.set(x, max - 0.014, z);
  root.rotation.set(0, rot, 0, "YXZ");
  root.userData.seated = true;
}
