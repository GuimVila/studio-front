import * as T from "three";

export type Plot = { x: number; z: number; owner?: number; ripeAt?: number; watered?: boolean };

export function needsWater(plot: Plot, now: number) {
  return !plot.owner && !plot.watered && plot.ripeAt !== undefined && plot.ripeAt > now;
}

// One bucket per cluster. Water helps once per harvest, even after moving
// a bed or leaving the game. A dry plot still ripens at the usual rate.
export function irrigate<P extends Plot>(focus: P, plots: Iterable<P>, now: number) {
  const watered: P[] = [];
  if (!needsWater(focus, now)) return watered;
  for (const p of plots) {
    if (!needsWater(p, now) || (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 > 4 ** 2) continue;
    p.ripeAt = now + Math.ceil((p.ripeAt! - now) / 2);
    p.watered = true;
    watered.push(p);
  }
  return watered;
}

export function shadeSoil(root: T.Group, wet: boolean) {
  const soil = root.getObjectByName("bedSoil")!;
  const mat = wet ? soil.userData.wet : soil.userData.dry;
  soil.traverse((o) => {
    if (o instanceof T.Mesh) o.material = o.userData.real = mat;
  });
}

// One short fan of water across the selected bed, reused at each pour.
export function wateringArc() {
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.021, 0),
    new T.MeshBasicMaterial({ color: 0xb5e6f4 }),
    56,
  );
  mesh.name = "Watering";
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const from = new T.Vector3(),
    pose = new T.Object3D();
  let elapsed = 2;
  function pour(player: { x: number; y: number; z: number }, root: T.Group) {
    mesh.position.copy(root.position);
    mesh.rotation.copy(root.rotation);
    from
      .set(player.x, player.y + 0.85, player.z)
      .sub(root.position)
      .applyAxisAngle(T.Object3D.DEFAULT_UP, -root.rotation.y);
    from.x *= 0.73;
    from.z *= 0.73;
    elapsed = 0;
  }
  function update(dt: number) {
    if (elapsed >= 1.13) return;
    elapsed += dt;
    mesh.count = 0;
    for (let i = 0; i < 56; i++) {
      const t = (elapsed - i * 0.012) / 0.46;
      if (t < 0 || t >= 1) continue;
      const x = -1.05 + (2.1 * i) / 55,
        z = Math.sin(i * 31.12) * 0.5;
      pose.position.set(
        from.x + (x - from.x) * t,
        from.y + (0.26 - from.y) * t + 1.52 * t * (1 - t),
        from.z + (z - from.z) * t,
      );
      pose.scale.set(0.74, 1.35, 0.74);
      pose.updateMatrix();
      mesh.setMatrixAt(mesh.count++, pose.matrix);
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
  return { mesh, pour, update, dispose };
}
