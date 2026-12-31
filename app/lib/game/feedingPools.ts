import * as T from "three";
import type { Catch } from "./challenges";
import { riverFish } from "./fishModel";

// Surveyed reaches with a dry bank and clear water both upstream and
// downstream. The same centres govern casting and the visible rises.
export const pools = [
  [-195.55, 187.1, "Truita"],
  [139, 262.8, "Barb"],
  [584.22, 85, "Bagra"],
  [201.66, -250.56, "Truita"],
  [305.42, 43.66, "Bagra"],
  [25.62, 674.33, "Barb"],
  [-497.76, 811.16, "Bagra"],
  [-899.21, -542.79, "Truita"],
  [-768.8, 106.29, "Barb"],
  [-455.27, -606.12, "Truita"],
  [291.89, -899.44, "Barb"],
  [644.52, -531.84, "Bagra"],
  [-1236.87, -219.05, "Truita"],
  [-432.65, 316.7, "Barb"],
  [1049.9, -289.74, "Bagra"],
] as const;

export function feedingSpecies(x: number, z: number): Catch | undefined {
  return pools.find(([cx, cz]) => (cx - x) ** 2 + (cz - z) ** 2 <= 4.5 ** 2)?.[2];
}

// Only the closest pool can be in range. Share a school and one set of
// expanding ripples between all the reaches. No terrain queries per frame.
export function feedingPools(
  water: (x: number, z: number) => number | null,
  channel: (x: number, z: number, reach: number) => { fx: number; fz: number } | null,
) {
  const group = new T.Group();
  group.name = "Feeding pools";
  group.visible = false;
  const sites = pools.flatMap(([x, z, kind]) => {
    const dir = channel(x, z, 3);
    if (!dir) return [];
    const { fx, fz } = dir;
    const start = water(x + fx, z + fz),
      end = water(x - fx, z - fz);
    if (start === null || end === null) return [];
    return [{ x, z, kind, start, end, yaw: Math.atan2(fx, fz) }];
  });
  // The three swimmers share two draws (flanks and fins). Only the
  // latest impact generates a wave, centred on that fish's landing.
  const batches: T.InstancedMesh[] = [];
  const fish = new T.Object3D();
  const wake = new T.Mesh(
    new T.RingGeometry(0.95, 1, 44, 1, 0.18, Math.PI * 1.82).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xd9f4ed, transparent: true, depthWrite: false }),
  );
  group.add(wake);
  function clearFish() {
    for (const batch of batches) {
      batch.removeFromParent();
      batch.dispose(); // geometry and materials belong to the shared fish templates
    }
    batches.length = 0;
  }
  function dispose() {
    clearFish();
    wake.material.dispose();
    wake.geometry.dispose();
    group.removeFromParent();
  }
  let current: (typeof sites)[number] | undefined;
  let age = 0;
  function update(dt: number, px: number, pz: number, still: boolean, hidden: boolean) {
    group.visible = false;
    if (hidden) return;
    let site;
    for (const pool of sites) {
      if ((pool.x - px) ** 2 + (pool.z - pz) ** 2 < 45 ** 2) {
        site = pool;
        break;
      }
    }
    if (!site) return;
    if (current !== site) {
      group.position.set(site.x, site.start, site.z);
      group.rotation.y = site.yaw;
      if (current?.kind !== site.kind) {
        clearFish();
        for (const part of riverFish(site.kind).children) {
          if (!(part instanceof T.Mesh)) continue;
          const batch = new T.InstancedMesh(part.geometry, part.material, 3);
          batch.name = site.kind;
          batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
          // Local bounds include the full leap and the downstream return.
          batch.boundingSphere = new T.Sphere(new T.Vector3(), 2.6);
          batches.push(batch);
          group.add(batch);
        }
      }
      current = site;
      age = 0;
    }
    group.visible = true;
    age = (age + dt) % 6;
    const fade = 1 - T.MathUtils.smoothstep(Math.hypot(site.x - px, site.z - pz), 32, 45);
    for (let i = 0; i < 3; i++) {
      fish.scale.setScalar(i === 0 ? 1.26 : 0.85);
      const t = still ? i * 2 : (age + 6 - i * 2) % 6;
      const jump = t < 0.74 && !still;
      const swim = ((t - 0.74) * Math.PI) / 5.26;
      const u = jump ? t / 0.74 : 0.5 + 0.5 * Math.cos(swim);
      const x = (i - 1) * 0.52 + (jump ? 0 : 0.32 * Math.sin(2 * swim));
      const rise = (i === 0 ? 3.35 : 2.13) * fade;
      const offset = (i - 1) * 0.62;
      const depth = (site.end - site.start) * u;
      fish.position.set(x, depth + (jump ? rise * u * (1 - u) - 0.09 : -0.11), 1 - 2 * u + offset);
      fish.rotation.set(
        jump ? Math.atan2(rise * (1 - 2 * u), 2) : 0,
        jump ? 0 : Math.atan2(-0.64 * Math.cos(2 * swim), -Math.sin(swim)),
        0,
        "YXZ",
      );
      fish.updateMatrix();
      for (const batch of batches) batch.setMatrixAt(i, fish.matrix);
    }
    for (const batch of batches) batch.instanceMatrix.needsUpdate = true;
    const sinceImpact = still ? 0.62 : (age + 6 - 0.74) % 6;
    const landed = Math.floor(sinceImpact / 2);
    const phase = (sinceImpact % 2) / 2;
    const size = 0.13 + phase * (landed === 0 ? 1.42 : 1.04);
    wake.position.set((landed - 1) * 0.52, site.end - site.start + 0.035, -1 + (landed - 1) * 0.62);
    wake.rotation.y = landed * 2.39;
    wake.scale.set(size, 1, size * 0.83);
    wake.material.opacity = 0.79 * (1 - phase) ** 2 * fade;
  }
  return { group, update, dispose };
}
