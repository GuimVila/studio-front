import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BuildMaterials, Piece } from "./building";
import { mergeGeometries, mergeStatic } from "./performance";

const tau = 2 * Math.PI;
const patina = new T.MeshStandardMaterial({
  color: 0x42665f,
  roughness: 0.65,
  metalness: 0.26,
});
const brass = new T.MeshStandardMaterial({
  color: 0xcb9144,
  metalness: 0.47,
  roughness: 0.42,
});
const iron = new T.MeshStandardMaterial({ color: 0x302722, roughness: 0.76 });
const colour = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  side: T.DoubleSide,
});
const wax = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.61,
  side: T.DoubleSide,
  emissive: 0x3e1a02,
});
const syrup = new T.MeshStandardMaterial({
  color: 0xe28315,
  roughness: 0.24,
  metalness: 0.1,
  emissive: 0x4a1400,
});
const cloth = new T.MeshStandardMaterial({
  color: 0xf3d597,
  roughness: 1,
  side: T.DoubleSide,
});

// Bake the little metal fittings, the comb, and the insects into coloured
// geometry once. No material groups or separate render pass per cell.
function parts() {
  const items: { geo: T.BufferGeometry; matrix: T.Matrix4 }[] = [];
  const rgb: number[] = [];
  const c = new T.Color(),
    pose = new T.Object3D();
  return {
    add(
      g: T.BufferGeometry,
      hex: number,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0,
    ) {
      pose.position.set(x, y, z);
      pose.rotation.set(rx, ry, rz);
      pose.updateMatrix();
      items.push({ geo: g, matrix: pose.matrix.clone() });
      c.setHex(hex);
      for (let i = 0; i < g.attributes.position!.count; i++)
        rgb.push(c.r, c.g, c.b);
    },
    finish() {
      const g = mergeGeometries(items);
      g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
      for (const part of items) part.geo.dispose();
      return g;
    },
  };
}

// A vertical, scalloped tongue of comb. The recessed mouths alternate
// dark open cells, amber stores and cream-coloured wax caps.
function comb(r: number, n: number, h: number) {
  const batch = parts();
  for (let j = 0; j < h; j++)
    for (let i = -n; i <= n; i++) {
      const u = i + 0.5 * (j % 2);
      if ((u / (n + 0.35)) ** 2 + (j / h) ** 2 > 1.03) continue;
      const seed = Math.sin(i * 37 + j * 18 + 0.2);
      const x = u * r * Math.sqrt(3),
        y = -j * r * 1.5,
        z = r * 0.31 * Math.sin(j + i);
      batch.add(
        new T.CylinderGeometry(r * 0.96, r, 1.56 * r, 6),
        seed > 0.4 ? 0xf9bd52 : 0xde8528,
        x,
        y,
        z,
        Math.PI * 0.5,
      );
      batch.add(
        new T.CircleGeometry(r * (seed > 0.32 ? 0.86 : 0.72), 6, Math.PI / 2),
        seed > 0.32 ? 0xffde90 : seed < -0.5 ? 0x854015 : 0xca6811,
        x,
        y,
        z + 0.8 * r,
      );
    }
  return batch.finish();
}
export function wildComb() {
  const mesh = new T.Mesh(comb(0.059, 5, 12), wax);
  mesh.position.set(0.66, 3.54, 2.035);
  mesh.rotation.set(0.035, 0.38, -0.16);
  mesh.name = "Chestnut comb";
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function block(
  parent: T.Group,
  material: T.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  bevel = 0,
) {
  const obj = new T.Mesh(
    bevel
      ? new RoundedBoxGeometry(w, h, d, 1, bevel)
      : new T.BoxGeometry(w, h, d),
    material,
  );
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}

// Three separate building strokes. Broad feet sink below the slope;
// the boxes sit on cross rails, with a landing board facing local +Z.
export function drawHive(
  m: BuildMaterials,
  add: (
    obj: T.Object3D,
    needs: Piece["needs"],
    qty: number,
    solid?: Piece["solid"],
  ) => void,
) {
  const base = new T.Group(),
    body = new T.Group(),
    lid = new T.Group();
  for (const x of [-0.39, 0.39]) {
    for (const z of [-0.29, 0.29])
      block(base, m.masonry, 0.24, 0.71, 0.24, x, -0.083, z, 0.023);
    block(base, m.wood, 0.15, 0.117, 1.04, x, 0.3, 0, 0.009);
  }
  block(base, m.planks, 1.17, 0.085, 1.08, 0, 0.398, 0, 0.009);
  block(body, iron, 1.005, 0.732, 0.886, 0, 0.817, 0);
  for (let i = 0; i < 4; i++) {
    const h = 0.55 + i * 0.185;
    block(body, m.planks, 1.062, 0.178, 0.948, 0, h, 0, 0.009);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        block(
          body,
          m.wood,
          0.115,
          0.083,
          0.061,
          side * 0.475,
          h + 0.042,
          end * 0.458,
          0.005,
        );
        block(
          body,
          m.wood,
          0.061,
          0.084,
          0.103,
          side * 0.52,
          h - 0.043,
          end * 0.422,
          0.005,
        );
      }
    }
  }
  block(body, iron, 0.65, 0.056, 0.06, 0, 0.491, 0.478);
  block(body, m.wood, 0.85, 0.042, 0.237, 0, 0.453, 0.581, 0.009).rotation.x =
    0.075;
  for (const side of [-1, 1]) {
    block(body, patina, 1.112, 0.052, 0.99, 0, 0.836 + side * 0.342, 0, 0.005);
    block(body, m.wood, 0.06, 0.062, 0.36, side * 0.55, 0.953, 0, 0.008);
    for (const y of [0.686, 1.052]) {
      block(body, iron, 0.356, 0.049, 0.008, 0, y, 0.477, 0.004);
      block(body, brass, 0.411, 0.036, 0.054, 0, y + 0.024, 0.492, 0.007);
    }
    for (const y of [0.5, 1.17]) {
      const pin = new T.Mesh(new T.SphereGeometry(0.021, 8, 6), brass);
      pin.position.set(side * 0.446, y, 0.5);
      body.add(pin);
    }
  }
  // A copper bee with outstretched wings over the landing slot.
  const emblem = parts();
  for (const side of [-1, 1])
    emblem.add(
      new T.SphereGeometry(1, 12, 8).scale(0.077, 0.032, 0.011),
      0xf0cd88,
      side * 0.091,
      0.02,
      0,
      0,
      0,
      side * 0.4,
    );
  emblem.add(
    new T.SphereGeometry(1, 12, 8).scale(0.044, 0.075, 0.022),
    0xe6a43b,
    0,
    -0.006,
    0.002,
  );
  for (const y of [-0.031, 0.003])
    emblem.add(
      new T.CylinderGeometry(0.046, 0.044, 0.014, 12).scale(1, 1, 0.54),
      0x433425,
      0,
      y,
      0.002,
    );
  const bee = new T.Mesh(emblem.finish(), colour);
  bee.position.set(0, 0.852, 0.49);
  for (const side of [-1, 1]) {
    const tilt = -side * 0.395;
    block(lid, m.wood, 0.728, 0.106, 1.236, side * 0.336, 1.326, 0).rotation.z =
      tilt;
    block(
      lid,
      patina,
      0.774,
      0.057,
      1.294,
      side * 0.348,
      1.404,
      0,
      0.009,
    ).rotation.z = tilt;
    for (let j = -2; j <= 2; j++)
      block(
        lid,
        patina,
        0.781,
        0.025,
        0.023,
        side * 0.357,
        1.442,
        j * 0.29,
        0.005,
      ).rotation.z = tilt;
    const tri = new T.Shape();
    tri.moveTo(-0.576, 0);
    tri.lineTo(0.576, 0);
    tri.lineTo(0, 0.24);
    tri.closePath();
    const gable = new T.Mesh(
      new T.ExtrudeGeometry(tri, { depth: 0.052, bevelEnabled: false }),
      m.wood,
    );
    gable.position.set(0, 1.192, side * 0.457 - 0.026);
    lid.add(gable);
  }
  block(lid, brass, 0.077, 0.068, 1.32, 0, 1.553, 0, 0.015);
  for (const p of [base, body, lid]) mergeStatic(p, Infinity);
  body.add(bee);
  // A full jar appears on the landing board only when honey is ready.
  const jar = honeyJar();
  jar.name = "Honey ready";
  jar.scale.setScalar(0.66);
  jar.position.set(0.281, 0.573, 0.632);
  jar.visible = false;
  // The opposite side of the landing board shows the extra yield.
  // Both share the same glass, cloth and twine buffers.
  const second=jar.clone();
  second.name="Sunflower honey";
  second.position.x=-jar.position.x;
  body.add(jar,second);
  add(base, "stone", 2, [[-0.38, 0, 0.38, 0]]);
  add(body, "log", 1);
  add(lid, "branch", 3);
}
export function honeyJar() {
  const root = new T.Group();
  const profile = [
    [0, -0.158],
    [0.102, -0.158],
    [0.131, -0.139],
    [0.134, -0.116],
    [0.134, 0.063],
    [0.128, 0.088],
    [0.093, 0.118],
    [0.095, 0.135],
    [0, 0.135],
  ];
  const bottle = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      36,
    ),
    syrup,
  );
  root.add(bottle);
  const cap = new T.CylinderGeometry(0.107, 0.143, 0.087, 48, 3);
  const attr = cap.attributes.position!;
  for (let i = 0; i < attr.count; i++) {
    const a = Math.atan2(attr.getX(i), attr.getZ(i)),
      f = 1 + 0.06 * Math.sin(13 * a);
    attr.setXYZ(
      i,
      attr.getX(i) * f,
      attr.getY(i) + 0.009 * Math.sin(a * 7),
      attr.getZ(i) * f,
    );
  }
  cap.computeVertexNormals();
  const veil = new T.Mesh(cap, cloth);
  veil.position.y = 0.117;
  const string = new T.Mesh(new T.TorusGeometry(0.117, 0.009, 6, 40), iron);
  string.rotation.x = Math.PI / 2;
  string.position.y = 0.132;
  root.add(veil, string);
  return root;
}

function insect() {
  const batch = parts();
  const body = new T.SphereGeometry(1, 10, 7).scale(0.038, 0.037, 0.074);
  batch.add(body, 0xe6a434, 0, 0, 0);
  for (const z of [-0.04, -0.006, 0.032])
    batch.add(
      new T.CylinderGeometry(0.038, 0.038, 0.015, 10),
      0x392215,
      0,
      0,
      z,
      Math.PI / 2,
    );
  batch.add(new T.SphereGeometry(0.03, 9, 7), 0x36211c, 0, 0.01, 0.067);
  for (const k of [-1, 1])
    batch.add(
      new T.SphereGeometry(1, 8, 5).scale(0.059, 0.006, 0.026),
      0xffedb5,
      k * 0.05,
      0.046,
      -0.005,
      0,
      k * 0.3,
      k * 0.55,
    );
  return batch.finish();
}

// One shared draw, with a hard upper bound even in a dense settlement.
// A round trip touches the hive and the flowers. No invisible night work.
export function foragers() {
  const mesh = new T.InstancedMesh(insect(), colour, 32);
  mesh.name = "Foragers";
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.visible = false;
  mesh.frustumCulled = false;
  const pose = new T.Object3D();
  let count = 0;
  function flight(
    t: number,
    x: number,
    y: number,
    z: number,
    tx: number,
    ty: number,
    tz: number,
    scale: number,
    n: number,
  ) {
    const angle = Math.atan2(tx - x, tz - z);
    for (let i = 0; i < n && count < 32; i++) {
      const a = t * (1.17 + 0.13 * (i % 3)) + (i * tau) / n;
      const u = 0.5 - 0.5 * Math.cos(a);
      const lift = Math.sin(u * Math.PI);
      pose.position.set(
        x + (tx - x) * u + Math.sin(a * 3.1 + i) * (0.09 + lift * 0.48),
        y +
          (ty - y) * u +
          lift * (0.41 + 0.38 * Math.cos(a * 2.7)) +
          0.13 * Math.sin(a * 5),
        z + (tz - z) * u + Math.cos(a * 2.5) * (0.08 + lift * 0.44),
      );
      pose.rotation.set(
        Math.sin(3 * a) * 0.42,
        angle + (Math.sin(a) > 0 ? 0 : Math.PI) + Math.sin(a * 4) * 0.47,
        0.36 * Math.sin(a * 8),
      );
      pose.scale.setScalar(scale * (0.81 + 0.14 * (i % 3)));
      pose.updateMatrix();
      mesh.setMatrixAt(count++, pose.matrix);
    }
  }
  return {
    mesh,
    flight,
    begin() {
      count = 0;
    },
    end() {
      mesh.count = count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    },
  };
}
