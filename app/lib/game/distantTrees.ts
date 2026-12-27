import * as THREE from "three";

// Each far tree has an immutable source ID within its species and variant.
// The spatial index visits IDs once, but its traversal order changes as the
// player crosses cells. Keep surviving cards in their existing GPU slots.
export function distantTrees(mesh: THREE.InstancedMesh, transforms: THREE.Matrix4[], colors: THREE.Color[]) {
  const capacity = transforms.length;
  const idAt = new Uint32Array(capacity), incoming = new Uint32Array(capacity);
  // 0 absent, 1 in the previous draw, 2 requested in this draw.
  const status = new Uint8Array(capacity), moved = new Uint8Array(capacity);
  let count = 0, additions = 0;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  if (capacity) {
    mesh.setColorAt(0, colors[0]!);
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
  }
  const matrices = mesh.instanceMatrix, tints = mesh.instanceColor;
  for (const attr of [matrices, tints]) attr?.onUpload(() => attr.clearUpdateRanges());

  function include(id: number) {
    if (!status[id]) incoming[additions++] = id;
    status[id] = 2;
    count++;
  }

  function finish() {
    const previous = mesh.count;
    // When the radius shrinks, retained cards past the new end also
    // need a slot. Relocate them just like newly admitted trees.
    for (let i = count; i < previous; i++) {
      const id = idAt[i]!;
      if (status[id] === 2) incoming[additions++] = id;
      else status[id] = 0;
    }
    let next = 0, start = -1, end = 0;
    const submit = () => {
      matrices.addUpdateRange(start * 16, (end - start) * 16);
      tints!.addUpdateRange(start * 3, (end - start) * 3);
    };
    for (let i = 0; i < count; i++) {
      let id = idAt[i]!;
      if (i < previous && status[id] === 2) {
        status[id] = 1;
        if (!moved[id]) continue;
      } else {
        if (i < previous) status[id] = 0;
        id = idAt[i] = incoming[next++]!;
        status[id] = 1;
      }
      moved[id] = 0;
      mesh.setMatrixAt(i, transforms[id]!);
      mesh.setColorAt(i, colors[id]!);
      // Bridge short spans. Bound WebGL calls when a large number of
      // cards change at once, e.g. after a train ride or a fog transition.
      if (start < 0) start = i;
      else if (i - end > 16 && matrices.updateRanges.length < 7) {
        submit();
        start = i;
      }
      end = i + 1;
    }
    if (start >= 0) {
      submit();
      if (matrices.updateRanges.length > 8) {
        // A hidden group may be updated several times before a draw.
        matrices.clearUpdateRanges();
        tints!.clearUpdateRanges();
        matrices.addUpdateRange(0, count * 16);
        tints!.addUpdateRange(0, count * 3);
      }
      matrices.needsUpdate = true;
      tints!.needsUpdate = true;
    }
    mesh.count = count;
    count = additions = 0;
  }

  return { include, finish, invalidate(id: number) { moved[id] = 1; } };
}
