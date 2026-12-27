import * as THREE from "three";

// Compact visible instances at the front of each buffer. Only the player's
// view draws the prefix. Mirrors, shadow cameras and the doorway capture
// still have the whole grove, including trees standing behind the camera.
const projection = new THREE.Matrix4(),
  matrix = new THREE.Matrix4();
const frustum = new THREE.Frustum(),
  bounds = new THREE.Sphere();
const spare = new Float32Array(16);
function swap(attribute: THREE.InstancedBufferAttribute, i: number, j: number) {
  const a = attribute.array,
    n = attribute.itemSize,
    src = i * n,
    dst = j * n;
  for (let k = 0; k < n; k++) spare[k] = a[src + k]!;
  a.copyWithin(src, dst, dst + n);
  for (let k = 0; k < n; k++) a[dst + k] = spare[k]!;
}
function upload(a: THREE.InstancedBufferAttribute, count: number) {
  a.clearUpdateRanges();
  a.addUpdateRange(0, count * a.itemSize);
  a.needsUpdate = true;
}

type View = { camera: THREE.Camera; visible: number; total: number };
const views = new WeakMap<THREE.InstancedMesh, View>();
function compact(mesh: THREE.InstancedMesh, camera: THREE.Camera) {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  let batch = views.get(mesh);
  if (!batch) {
    const state = { camera, visible: 0, total: 0 };
    batch = state;
    views.set(mesh, state);
    mesh.onBeforeRender = (_renderer, _scene, eye) => {
      state.total = mesh.count;
      if (eye === state.camera) mesh.count = Math.min(state.visible, state.total);
    };
    mesh.onAfterRender = () => {
      mesh.count = state.total;
    };
  }
  batch.camera = camera;
  let packed = 0,
    changed = false;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
    bounds.radius += 0.42; // wind, fronds and decorative tips
    if (!frustum.intersectsSphere(bounds)) continue;
    if (i !== packed) {
      swap(mesh.instanceMatrix, i, packed);
      if (mesh.instanceColor) swap(mesh.instanceColor, i, packed);
      changed = true;
    }
    packed++;
  }
  if (changed) {
    upload(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count);
  }
  batch.visible = packed;
}

// These three groups store world transforms directly, without a parent offset.
export function frameScenery(camera: THREE.Camera, ...groups: (THREE.Group | undefined)[]) {
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projection);
  for (const g of groups) {
    if (!g?.visible) continue;
    for (const child of g.children) {
      const mesh = child as THREE.InstancedMesh;
      if (mesh.isInstancedMesh && mesh.geometry.index && mesh.geometry.index.count >= 900) compact(mesh, camera);
    }
  }
}
