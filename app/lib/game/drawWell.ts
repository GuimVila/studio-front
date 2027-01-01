import * as T from "three";
import type { BuildMaterials, Piece, Segment } from "./building";
import { mergeStatic } from "./performance";

const ropeMat = new T.MeshStandardMaterial({ color: 0xb08756, roughness: 0.92 });
const terracotta = new T.MeshStandardMaterial({ color: 0x923928, roughness: 0.88, side: T.DoubleSide });
const kiln = terracotta.clone();
kiln.vertexColors = true;
const tau = Math.PI * 2;
const axle = 1.89,
  drum = 0.12,
  rest = 0.71,
  bail = 0.405;

// A radial stone has a wider outer face. Bevel the two beds, and offset
// the joints by half a stone in alternate courses.
function stone(course: number, i: number) {
  const cap = course === 3,
    n = cap ? 12 : 14;
  const h = cap ? 0.105 : 0.262;
  const outer = (cap ? 0.971 : 0.9) + Math.sin(i * 37 + course * 54) * (cap ? 0.006 : 0.017);
  const inner = cap ? 0.558 : 0.605;
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 1);
  const p = g.attributes.position!,
    uv = g.attributes.uv!;
  const a = (tau * (i + (course % 2) * 0.5)) / n;
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k),
      v = p.getY(k),
      w = p.getZ(k);
    const edge = Math.abs(v) > 0.49;
    const inset = edge ? 0.012 : 0;
    const r = w > 0 ? outer - inset : inner + inset;
    const angle = a + u * (tau / n - (0.006 + inset * 2) / r);
    const y = Math.sign(v) * (h / 2 - (edge ? 0 : 0.016));
    p.setXYZ(k, Math.sin(angle) * r, y + h / 2, Math.cos(angle) * r);
    uv.setXY(k, uv.getX(k) * 0.47 + i * 0.37 - 0.02, uv.getY(k) * 0.34 + course * 0.18);
  }
  g.computeVertexNormals();
  return g;
}

export function drawWell(
  m: BuildMaterials,
  iron: T.Material,
  water: T.Material,
  add: (obj: T.Object3D, needs: Piece["needs"], qty: number, solid?: Segment[]) => void,
) {
  const at = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const beam = (w: number, h: number, d: number, x: number, y: number, z: number, mat = m.planks) =>
    at(new T.BoxGeometry(w, h, d), mat, x, y, z);
  const spool = (r: number, l: number, mat: T.Material, x: number, y: number, z: number) => {
    const o = at(new T.CylinderGeometry(r, r, l, 12), mat, x, y, z);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  for (let j = 0; j < 3; j++) {
    const ring = new T.Group();
    for (let i = 0; i < 14; i++) ring.add(at(stone(j, i), m.ashlar ?? m.rock, 0, j * 0.258, 0));
    if (j === 0) {
      const lining = at(new T.CylinderGeometry(0.87, 0.9, 0.16, 28), m.ashlar ?? m.rock, 0, -0.071, 0);
      lining.name = "wellFoundation";
      const pool = at(new T.CircleGeometry(0.636, 24), water, 0, 0.248, 0);
      pool.rotation.x = -Math.PI / 2;
      mergeStatic(ring, Infinity);
      ring.add(lining, pool);
    } else {
      if (j === 2) for (let i = 0; i < 12; i++) ring.add(at(stone(3, i), m.ashlar ?? m.rock, 0, 0.773, 0));
      mergeStatic(ring, Infinity);
    }
    const rim =
      j === 0
        ? Array.from({ length: 10 }, (_, i): Segment => {
            const a = (i * tau) / 10,
              b = ((i + 1) * tau) / 10;
            return [0.74 * Math.cos(a), 0.74 * Math.sin(a), 0.74 * Math.cos(b), 0.74 * Math.sin(b)];
          })
        : undefined;
    add(ring, "stone", 6, rim);
  }
  const frame = new T.Group(),
    windlass = new T.Group(),
    bucket = new T.Group();
  for (const s of [-1, 1]) {
    frame.add(beam(0.164, 1.56, 0.166, 0, 1.627, 0.781 * s));
    frame.add(beam(0.26, 0.11, 0.26, 0, 0.92, 0.78 * s), beam(0.21, 0.055, 0.2, 0, 0.991, 0.78 * s, iron));
    frame.add(beam(1.59, 0.096, 0.124, 0, 2.127, s * 0.78));
    for (const sign of [-1, 1]) {
      const brace = beam(0.088, 0.755, 0.096, sign * 0.328, 1.874, s * 0.78);
      brace.rotation.z = -sign * 0.94;
      frame.add(brace);
    }
    frame.add(spool(0.131, 0.048, iron, 0, axle, 0.882 * s));
  }
  mergeStatic(frame, Infinity);
  windlass.name = "wellWindlass";
  windlass.position.y = axle;
  windlass.add(spool(0.081, 2.07, m.planks, 0, 0, 0));
  for (let i = -6; i <= 6; i++) {
    const coil = at(new T.TorusGeometry(0.105, 0.015, 5, 16), ropeMat, 0, 0, i * 0.029);
    windlass.add(coil);
  }
  windlass.add(beam(0.054, 0.35, 0.042, 0, -0.15, 1.031, iron), spool(0.037, 0.266, m.planks, 0, -0.293, 1.157));
  mergeStatic(windlass, Infinity);

  const rope = at(new T.CylinderGeometry(0.012, 0.012, 1, 6), ropeMat, drum, 0, 0);
  rope.name = "wellLine";
  bucket.name = "wellBucket";
  for (let k = 0; k < 12; k++) {
    const plank = beam(
      0.079,
      0.236,
      0.023,
      Math.sin((tau * k) / 12) * 0.146,
      0.118,
      Math.cos((tau * k) / 12) * 0.146,
    );
    plank.rotation.set(-0.084, (tau * k) / 12, 0, "YXZ");
    bucket.add(plank);
  }
  bucket.add(at(new T.CylinderGeometry(0.14, 0.14, 0.02, 12), m.planks, 0, 0.01, 0));
  for (const y of [0.044, 0.192]) {
    const band = at(
      new T.CylinderGeometry(0.158 + 0.084 * y, 0.156 + 0.084 * y, 0.026, 12, 1, true),
      iron,
      0,
      y,
      0,
    );
    bucket.add(band);
  }
  const handle = at(new T.TorusGeometry(0.17, 0.01, 5, 16, Math.PI), iron, 0, bail - 0.17, 0);
  bucket.add(handle);
  mergeStatic(bucket, Infinity);
  frame.add(windlass, rope, bucket);
  seatBucket(windlass, rope, bucket, 0);
  add(frame, "log", 3);

  const roof = new T.Group();
  for (const s of [-1, 1]) {
    const side = new T.Group();
    side.rotation.z = -s * 0.48;
    side.position.y = 2.57;
    side.add(beam(1.152, 0.073, 2.14, s * 0.571, 0, 0));
    for (const z of [-0.985, -0.78, 0.78, 0.985]) side.add(beam(1.206, 0.125, 0.095, s * 0.575, -0.088, z));
    // Courses of overlapping curved clay tiles, with a round ridge cap.
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 14; k++) {
        const channel = new T.CylinderGeometry(0.09, 0.078, 0.321, 7, 1, true, -Math.PI / 2, Math.PI);
        channel.rotateX(-Math.PI / 2);
        channel.rotateY((-s * Math.PI) / 2);
        const tile = at(
          channel,
          terracotta,
          s * (0.168 + 0.282 * row),
          0.041 + (3 - row) * 0.009,
          k * 0.156 - 1.014,
        );
        tile.rotation.z = s * 0.07;
        side.add(tile);
      }
    roof.add(side);
  }
  roof.add(spool(0.118, 2.238, terracotta, 0, 2.652, 0));
  for (const batch of mergeStatic(roof, Infinity)) {
    if (batch.material !== terracotta) continue;
    // Bake colour and contact shade along the grooves into the tiled mesh.
    const positions = batch.geometry.getAttribute("position");
    const normals = batch.geometry.getAttribute("normal");
    const rgb = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const course = Math.round(Math.abs(positions.getX(i)) * 4);
      const channel = Math.round((positions.getZ(i) + 1.014) / 0.156);
      const variation = Math.sin(course * 23.9 + channel * 18.15);
      const gain = (0.77 + 0.22 * variation) * (0.45 + 0.55 * Math.abs(normals.getY(i)));
      rgb.set([gain, gain * (1 + 0.18 * variation), gain * (1 + 0.11 * variation)], 3 * i);
    }
    batch.geometry.setAttribute("color", new T.BufferAttribute(rgb, 3));
    batch.material = kiln;
  }
  add(roof, "log", 2);
}

function seatBucket(windlass: T.Object3D, rope: T.Object3D, bucket: T.Object3D, dy: number) {
  windlass.rotation.z = dy / drum;
  bucket.position.set(drum, rest + dy, 0);
  const length = axle - (bucket.position.y + bail);
  rope.position.y = axle - length / 2;
  rope.scale.y = length;
}

export function turnWell(root: T.Group, progress: number) {
  // Lower into water, haul over the rim, then settle. Absolute poses
  // also let cancelling a move or leaving the area reset the handle.
  const ease = (a: number, b: number) => T.MathUtils.smoothstep(progress, a, b);
  const dy = -0.56 * ease(0, 0.27) + 1.08 * ease(0.27, 0.75) - 0.52 * ease(0.81, 1);
  seatBucket(
    root.getObjectByName("wellWindlass")!,
    root.getObjectByName("wellLine")!,
    root.getObjectByName("wellBucket")!,
    dy,
  );
}

export function seatWell(
  root: T.Group,
  x: number,
  z: number,
  rot: number,
  height: (x: number, z: number) => number,
) {
  if (root.userData.seated && root.position.x === x && root.position.z === z && root.rotation.y === rot) return;
  let min = height(x, z),
    max = min;
  for (let i = 0; i < 12; i++) {
    const h = height(x + 0.91 * Math.cos((i * tau) / 12), z + 0.91 * Math.sin((i * tau) / 12));
    min = Math.min(min, h);
    max = Math.max(max, h);
  }
  const foot = root.getObjectByName("wellFoundation")!;
  foot.scale.y = (max - min + 0.16) / 0.16;
  foot.position.y = 0.009 - 0.08 * foot.scale.y;
  root.position.set(x, max - 0.026, z);
  root.rotation.set(0, rot, 0, "YXZ");
  root.userData.seated = true;
}
