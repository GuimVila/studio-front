import * as THREE from "three";

type Bush = {
  x: number;
  z: number;
  kind: string;
  picked?: boolean;
  flies?: number;
  m: THREE.Object3D;
};

// Forewing and hindwing share one hinge. The ink border follows the
// scalloped silhouette, so there is no alpha quad in front of the leaves.
function copperWing() {
  const pos: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const color = new THREE.Color();
  function point(x: number, z: number, hex: number) {
    pos.push(x * 0.01, 0, z * 0.01);
    color.setHex(hex);
    colors.push(color.r, color.g, color.b);
    return pos.length / 3 - 1;
  }
  function lobe(x: number, z: number, edge: number[][]) {
    const center = point(x, z, 0xffbb33);
    edge.forEach(([u, v], i) => {
      const inner = point(x + (u! - x) * 0.74, z + (v! - z) * 0.74, i === 3 || i === 5 ? 0xfff2ab : 0xff7718);
      const rim = point(u!, v!, 0x301c21);
      const next = i === edge.length - 1 ? center + 1 : inner + 2;
      index.push(center, inner, next, inner, rim, next, rim, next + 1, next);
    });
  }
  lobe(4, 3, [
    [0, 0],
    [6, -0.6],
    [8, 2],
    [8.4, 4],
    [7, 4.7],
    [6.3, 6],
    [3.4, 6.8],
    [0.4, 4],
  ]);
  lobe(5, -2, [
    [0, 1],
    [0.3, -2],
    [6, -7.3],
    [9.3, -8],
    [11, -6.8],
    [10.4, -3],
    [10.7, -2],
    [9, 0.4],
    [4, 2],
  ]);
  const body = point(0, -3.3, 0x231913);
  point(0.53, -1, 0x3e2720);
  point(0, 4.4, 0x271815);
  index.push(body, body + 1, body + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  return geo;
}

const LIMIT = 3;
function available(b: Bush) {
  return (
    !b.picked &&
    !b.flies &&
    b.m.visible &&
    !!b.m.parent &&
    (b.kind === "strawberryTree" || b.kind === "strawberry" || b.kind === "blackberry")
  );
}

export function berryWings() {
  const mesh = new THREE.InstancedMesh(
    copperWing(),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true }),
    LIMIT * 4,
  );
  mesh.name = "berryWings";
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const pose = new THREE.Object3D();
  const near: Bush[] = [],
    distances: number[] = [];
  let nextScan = 0;
  // Stable phase per plant, even when two sites swap distance order.
  function update(
    time: number,
    player: { x: number; z: number },
    items: readonly Bush[],
    sunny: boolean,
    still: boolean,
  ) {
    mesh.visible = false;
    mesh.count = 0;
    if (!sunny) {
      nextScan = 0;
      near.length = 0;
      return;
    }
    if (time >= nextScan) {
      near.length = distances.length = 0;
      nextScan = time + 0.4;
      for (const b of items) {
        if (!available(b)) continue;
        const d = (b.x - player.x) ** 2 + (b.z - player.z) ** 2;
        if (d >= 34 * 34) continue;
        let i = near.length;
        while (i && d < distances[i - 1]!) i--;
        if (i === LIMIT) continue;
        for (let j = Math.min(near.length, LIMIT - 1); j > i; j--) {
          near[j] = near[j - 1]!;
          distances[j] = distances[j - 1]!;
        }
        near[i] = b;
        distances[i] = d;
      }
    }
    const t = still ? 0 : time;
    for (const b of near) {
      if (!available(b)) continue;
      const top = b.m.position.y + (b.kind === "strawberryTree" ? 1.13 : b.kind === "blackberry" ? 0.78 : 0.3);
      for (let k = 0; k < 2; k++) {
        const seed = b.x * 0.71 + b.z * 1.41 + k * 3.1;
        const a = t * (1.46 + k * 0.21) + seed;
        const radius = 0.37 + 0.13 * Math.cos(t * 2.7 + seed);
        pose.position.set(
          b.x + radius * Math.cos(a),
          top + 0.23 + 0.15 * Math.sin(2 * a + seed) + 0.035 * Math.cos(8 * t + seed),
          b.z + radius * Math.sin(a),
        );
        const flap = still ? 0.85 : 0.43 + 0.82 * Math.sin(t * (31 + 3 * k) + seed);
        pose.scale.setScalar(1.02 - 0.19 * k);
        for (let side = 0; side < 2; side++) {
          pose.rotation.set(0.22, -a + Math.PI, side ? Math.PI - flap : flap, "YXZ");
          pose.updateMatrix();
          mesh.setMatrixAt(mesh.count++, pose.matrix);
        }
      }
    }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    mesh.removeFromParent();
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  return { mesh, update, dispose };
}
