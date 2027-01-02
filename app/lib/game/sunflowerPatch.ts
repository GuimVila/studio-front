import * as T from "three";
import { fieldLeaves, standOf } from "./fieldModel";
import { cleared, type Clearing } from "./plantPatches";

// At the sunny gable, stagger the lines to leave an open path to the door.
// Use the same plant as the crop. No camera-distance swap or sprouting.
export function sunflowerPatch(
  origin: readonly number[],
  height: (x: number, z: number) => number,
) {
  const clumps: { x: number; y: number; z: number; matrix: T.Matrix4 }[] = [];
  const pose = new T.Object3D();
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 7; i++) {
      if ((j === 0 && i === 6) || (j === 2 && i === 0)) continue;
      const k = j * 7 + i;
      const x = origin[0]! + 7.58 + i * 0.88 + 0.16 * Math.cos(k * 4.54);
      const z = origin[1]! + 5.68 - j * 0.85 + 0.22 * Math.sin(k * 2.7);
      const y = height(x, z);
      const scale = 0.94 + j * 0.1 + 0.13 * Math.cos(k * 2.41);
      pose.position.set(x, y - 0.065, z);
      pose.rotation.y = -0.31 + 0.46 * Math.sin(k * 4.39);
      pose.scale.set(0.93, scale, 0.93);
      pose.updateMatrix();
      pose.matrix.elements[1] =
        (0.93 * (height(x + 0.4, z) - height(x - 0.4, z))) / 0.8;
      clumps.push({ x, y, z, matrix: pose.matrix.clone() });
    }
  const mesh = new T.InstancedMesh(
    standOf("sunflower", "ripe"),
    fieldLeaves,
    clumps.length,
  );
  mesh.name = "Gira-sols de la masia";
  mesh.castShadow = mesh.receiveShadow = true;
  const visible: typeof clumps = [];
  let last: Clearing[] | undefined;
  function update(plots: Clearing[]) {
    if (plots === last) return;
    last = plots;
    visible.length = 0;
    for (const p of clumps) {
      if (cleared(p.x, p.z, plots, 0.65)) continue;
      mesh.setMatrixAt(visible.length, p.matrix);
      visible.push(p);
    }
    mesh.count = visible.length;
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  function seedAt(x: number, y: number, z: number) {
    if (
      Math.abs(x - origin[0]! - 10) > 5.5 ||
      Math.abs(z - origin[1]! - 5) > 3.6
    )
      return false;
    return visible.some(
      (p) =>
        Math.abs(p.y - y) < 1 && (p.x - x) ** 2 + (p.z - z) ** 2 < 1.8 ** 2,
    );
  }
  return {
    mesh,
    update,
    seedAt,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
    },
  };
}
