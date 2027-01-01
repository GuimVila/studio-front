import * as T from "three";
import { cleared, type Clearing } from "./plantPatches";
import { fieldLeaves, standOf } from "./fieldModel";
import positions from "./irisBanks.json";

function flowers() {
  const pos: number[] = [],
    colors: number[] = [],
    idx: number[] = [];
  const rgb = new T.Color();
  // Folded blades and two whorls of three petals per flower.
  function blade(
    x: number,
    y: number,
    z: number,
    a: number,
    length: number,
    reach: number,
    width: number,
    arch: number,
    start: number,
    end: number,
  ) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const base = pos.length / 3;
    for (let j = 0; j <= 4; j++) {
      const u = j / 4,
        w = width * (0.12 + Math.sin(u * Math.PI) * 0.88),
        r = reach * u * u;
      rgb.setHex(start).lerp(new T.Color(end), u);
      for (const k of [-1, 1]) {
        pos.push(
          x + r * dx + k * w * dz,
          y + length * u + arch * Math.sin(u * Math.PI),
          z + r * dz - k * w * dx,
        );
        colors.push(rgb.r, rgb.g, rgb.b);
      }
      if (j) {
        const n = base + j * 2;
        idx.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4,
      h = 0.69 + 0.13 * Math.cos(i * 13.9);
    const x = Math.cos(a) * 0.24,
      z = Math.sin(a) * 0.24;
    for (let k = 0; k < 8; k++)
      blade(
        x,
        -0.13,
        z,
        a + k * 2.37,
        h * (0.78 + 0.21 * Math.cos(k + i)),
        0.14 + 0.09 * Math.sin(i + k),
        0.031,
        0.066,
        0x354321,
        0x94b44a,
      );
    for (const dir of [0, Math.PI / 2])
      blade(x, -0.08, z, dir, h + 0.09, 0, 0.013, 0, 0x436234, 0x72933b);
    for (let k = 0; k < 3; k++) {
      const angle = a + (k * Math.PI * 2) / 3;
      blade(x, h, z, angle, -0.049, 0.109, 0.045, 0.086, 0xc47510, 0xffdd38);
      blade(
        x,
        h,
        z,
        angle + 1.04,
        0.094,
        0.036,
        0.027,
        0.014,
        0xf39312,
        0xffeb68,
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function riverIris() {
  const sites = positions.map(([x, y, z]) => ({ x: x!, y: y!, z: z! })),
    pose = new T.Object3D();
  const mesh = new T.InstancedMesh(
    flowers(),
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    sites.length,
  );
  const flax = new T.InstancedMesh(
    standOf("flax", "ripe"),
    fieldLeaves,
    sites.length,
  );
  flax.name = "Wild flax";
  flax.count = 0;
  flax.visible = false;
  const nearby: typeof sites = [];
  function seedAt(x: number, y: number, z: number) {
    return nearby.some(
      (p) =>
        Math.abs(p.y - y) < 1 && (x - p.x) ** 2 + (z - p.z) ** 2 <= 2.1 ** 2,
    );
  }
  mesh.name = "River irises";
  mesh.count = 0;
  mesh.visible = false;
  mesh.receiveShadow = true;
  let lastX = Infinity,
    lastZ = Infinity,
    lastPlots: Clearing[] | undefined;
  function update(x: number, z: number, plots: Clearing[]) {
    if (lastPlots === plots && (lastX - x) ** 2 + (lastZ - z) ** 2 < 64) return;
    lastX = x;
    lastZ = z;
    lastPlots = plots;
    mesh.count = flax.count = nearby.length = 0;
    for (const [i, p] of sites.entries()) {
      if (
        (x - p.x) ** 2 + (z - p.z) ** 2 > 105 ** 2 ||
        cleared(p.x, p.z, plots, 0.64)
      )
        continue;
      pose.position.set(p.x, p.y, p.z);
      pose.rotation.y = p.z;
      pose.scale.setScalar(1 + 0.15 * Math.sin(p.x * 3.1));
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++, pose.matrix);
      if (i % 3 === 0) {
        nearby.push(p);
        pose.scale.set(1.37, 1.18, 1.15);
        pose.updateMatrix();
        flax.setMatrixAt(flax.count++, pose.matrix);
      }
    }
    flax.visible = flax.count > 0;
    if (flax.visible) {
      flax.instanceMatrix.needsUpdate = true;
      flax.computeBoundingSphere();
    }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  function dispose() {
    flax.removeFromParent();
    flax.dispose();
    mesh.removeFromParent();
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  return { mesh, flax, seedAt, update, dispose };
}
