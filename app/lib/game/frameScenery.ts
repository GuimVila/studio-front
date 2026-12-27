import * as THREE from "three";

// Compact visible instances at the front of each buffer. Only the player's
// view draws the first prefix. Sun shadows also include off-camera casters,
// while mirrors and door captures still have the whole grove available.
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

type View = { camera: THREE.Camera; visible: number; total: number; shadowCount: number; sun?: THREE.Camera };
const views = new WeakMap<THREE.InstancedMesh, View>();
function compact(mesh: THREE.InstancedMesh, camera: THREE.Camera, shadow?: THREE.DirectionalLightShadow) {
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  let batch = views.get(mesh);
  if (!batch) {
    const state: View = { camera, visible: 0, total: 0, shadowCount: 0 };
    batch = state;
    views.set(mesh, state);
    mesh.onBeforeRender = (_renderer, _scene, eye) => {
      state.total = mesh.count;
      if (eye === state.camera) mesh.count = Math.min(state.visible, state.total);
    };
    mesh.onBeforeShadow = (_renderer, _object, _camera, eye) => {
      state.total = mesh.count;
      if (eye === state.sun) mesh.count = Math.min(state.shadowCount, state.total);
    };
    mesh.onAfterShadow = () => {
      mesh.count = state.total;
    };
    mesh.onAfterRender = () => {
      mesh.count = state.total;
    };
  }
  batch.camera = camera;
  let packed = 0,
    changed = false;
  const take = (i: number) => {
    if (i !== packed) {
      swap(mesh.instanceMatrix, i, packed);
      if (mesh.instanceColor) swap(mesh.instanceColor, i, packed);
      changed = true;
    }
    packed++;
  };
  const inView = (i: number, view: THREE.Frustum) => {
    mesh.getMatrixAt(i, matrix);
    bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
    bounds.radius += 0.42; // wind, fronds and decorative tips
    return view.intersectsSphere(bounds);
  };
  for (let i = 0; i < mesh.count; i++) if (inView(i, frustum)) take(i);
  batch.visible = packed;
  batch.sun = shadow?.camera;
  if (shadow && mesh.castShadow) {
    const lightView = shadow.getFrustum();
    for (let i = packed; i < mesh.count; i++) if (inView(i, lightView)) take(i);
  }
  batch.shadowCount = packed;
  if (changed) {
    upload(mesh.instanceMatrix, mesh.count);
    if (mesh.instanceColor) upload(mesh.instanceColor, mesh.count);
  }
}

// These three groups store world transforms directly, without a parent offset.
export function frameScenery(
  camera: THREE.Camera,
  sun: THREE.DirectionalLight | undefined,
  ...groups: (THREE.Group | undefined)[]
) {
  if (sun) {
    sun.updateWorldMatrix(true, false);
    sun.target.updateWorldMatrix(true, false);
    sun.shadow.updateMatrices(sun);
  }
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projection);
  for (const g of groups) {
    if (!g?.visible) continue;
    for (const child of g.children) {
      const mesh = child as THREE.InstancedMesh;
      if (mesh.isInstancedMesh && mesh.geometry.index && mesh.geometry.index.count >= 900)
        compact(mesh, camera, sun?.shadow);
    }
  }
}
